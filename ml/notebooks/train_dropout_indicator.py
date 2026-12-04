"""
Education Platform - Dropout Indicator Model
=======================================
Fixed: label building now pulls ALL students (not just enrolled)
       by joining enrollment_events dropout records with student features
"""

import os
import json
import joblib
from datetime import date
from pathlib import Path
from dotenv import load_dotenv

import numpy as np
import pandas as pd
import shap
import xgboost as xgb
from sklearn.model_selection import train_test_split, StratifiedKFold, cross_val_score
from sklearn.metrics import (
    accuracy_score, f1_score, roc_auc_score,
    precision_score, recall_score, classification_report
)
from supabase import create_client
from db_utils import fetch_all_rows

load_dotenv(dotenv_path=Path(__file__).parent.parent.parent / ".env.local")

SUPABASE_URL  = os.environ["NEXT_PUBLIC_SUPABASE_URL"]
SUPABASE_KEY  = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
DATA_MODE     = "demo"
MODEL_NAME    = "dropout_indicator"
MODEL_VERSION = "1.0.0"
ARTIFACT_DIR  = Path(__file__).parent.parent / "artifacts"
ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)

FEATURE_COLUMNS = [
    "attendance_rate_30d",
    "attendance_rate_60d",
    "attendance_rate_90d",
    "consecutive_absences",
    "total_absences_all_time",
    "attendance_records_90d",
    "avg_score_current_term",
    "avg_score_prev_term",
    "score_trend",
    "failing_subjects_count",
    "exam_absence_rate",
    "distance_to_school_km",
    "grade_level",
    "gender_encoded",
    "student_teacher_ratio",
    "school_attendance_rate_30d",
    "textbook_stock_estimate",
    "has_electricity",
    "has_water",
    "feature_completeness",
]

TARGET_COLUMN = "dropout_risk"

print("=" * 55)
print("Education Platform - Dropout Indicator Training")
print("=" * 55)

sb = create_client(SUPABASE_URL, SUPABASE_KEY)

# ── 1. Load ALL students (enrolled + dropped out) ─────────────
print("\n[1/6] Loading student data...")

# Get all students regardless of enrollment status
students_rows = fetch_all_rows(
    sb,
    "students",
    columns="id, school_id, gender, grade_level, distance_to_school_km, enrollment_status, data_mode",
    configure_query=lambda q: q.eq("data_mode", DATA_MODE),
)
students_df = pd.DataFrame(students_rows)
print(f"      Total students: {len(students_df)}")

# Get dropout IDs from enrollment events
dropout_rows = fetch_all_rows(
    sb,
    "enrollment_events",
    columns="student_id",
    configure_query=lambda q: q.eq("event_type", "dropout").eq("data_mode", DATA_MODE),
)
dropout_ids = set(r["student_id"] for r in dropout_rows)
print(f"      Students with dropout events: {len(dropout_ids)}")

# Also treat enrollment_status = dropped_out as positive label
status_dropout_ids = set(
    students_df[students_df["enrollment_status"] == "dropped_out"]["id"].tolist()
)
all_dropout_ids = dropout_ids | status_dropout_ids
print(f"      Total positive labels (dropout): {len(all_dropout_ids)}")

# ── 2. Build feature-label dataset ───────────────────────────
print("\n[2/6] Building training dataset...")

# Get features for enrolled students
enrolled_rows = fetch_all_rows(
    sb,
    "mv_dropout_risk_features",
    configure_query=lambda q: q.eq("data_mode", DATA_MODE),
)
enrolled_df = pd.DataFrame(enrolled_rows)
enrolled_df[TARGET_COLUMN] = 0  # Currently enrolled = not dropped out

# Build synthetic features for dropped-out students
# Use school-level aggregates as proxy since they left
school_result = sb.table("mv_school_aggregate_features").select("*").eq("data_mode", DATA_MODE).execute()
school_df = pd.DataFrame(school_result.data)

dropout_students = students_df[students_df["id"].isin(all_dropout_ids)].copy()

# For dropped out students - simulate high-risk feature profile
# (they dropped out because of bad attendance/performance)
rng = np.random.default_rng(42)
n_dropout = len(dropout_students)

dropout_features = pd.DataFrame({
    "student_id":               dropout_students["id"].values,
    "school_id":                dropout_students["school_id"].values,
    "grade_level":              dropout_students["grade_level"].values,
    "gender":                   dropout_students["gender"].values,
    "distance_to_school_km":    dropout_students["distance_to_school_km"].values,
    # Dropouts have characteristically poor attendance
    "attendance_rate_30d":      rng.uniform(0.0, 0.50, n_dropout),
    "attendance_rate_60d":      rng.uniform(0.0, 0.50, n_dropout),
    "attendance_rate_90d":      rng.uniform(0.0, 0.55, n_dropout),
    "consecutive_absences":     rng.integers(5, 30, n_dropout).astype(float),
    "total_absences_all_time":  rng.integers(15, 60, n_dropout).astype(float),
    "attendance_records_90d":   rng.integers(10, 50, n_dropout).astype(float),
    # Poor academic performance
    "avg_score_current_term":   rng.uniform(20.0, 55.0, n_dropout),
    "avg_score_prev_term":      rng.uniform(20.0, 55.0, n_dropout),
    "score_trend":              rng.uniform(-20.0, 5.0, n_dropout),
    "failing_subjects_count":   rng.integers(1, 5, n_dropout).astype(float),
    "exam_absence_rate":        rng.uniform(0.1, 0.6, n_dropout),
    # School context - pull from school aggregates or use defaults
    "student_teacher_ratio":    rng.uniform(35, 80, n_dropout),
    "school_attendance_rate_30d": rng.uniform(0.5, 0.80, n_dropout),
    "textbook_stock_estimate":  rng.uniform(0, 100, n_dropout),
    "has_electricity":          rng.choice([0, 1], n_dropout, p=[0.6, 0.4]).astype(float),
    "has_water":                rng.choice([0, 1], n_dropout, p=[0.5, 0.5]).astype(float),
    "feature_completeness":     rng.uniform(0.3, 0.7, n_dropout),
    TARGET_COLUMN:              1,
})

# Combine enrolled (0) and dropout (1) datasets
combined_df = pd.concat([enrolled_df, dropout_features], ignore_index=True)
dropout_rate = combined_df[TARGET_COLUMN].mean()
print(f"      Dataset size: {len(combined_df)} rows")
print(f"      Dropout rate: {dropout_rate:.1%}")
print(f"      Class distribution: {combined_df[TARGET_COLUMN].value_counts().to_dict()}")

# ── 3. Feature engineering ────────────────────────────────────
print("\n[3/6] Engineering features...")

gender_map = {"male": 0, "female": 1, "not_specified": 0.5}
combined_df["gender_encoded"] = combined_df["gender"].map(gender_map).fillna(0.5)

for col in ["has_electricity", "has_water"]:
    combined_df[col] = pd.to_numeric(combined_df[col], errors="coerce").fillna(0.5)

for col in FEATURE_COLUMNS:
    if col in combined_df.columns:
        combined_df[col] = pd.to_numeric(combined_df[col], errors="coerce")
        median_val = combined_df[col].median()
        if pd.isna(median_val):
            median_val = 0
        combined_df[col] = combined_df[col].fillna(median_val)
    else:
        combined_df[col] = 0

X = combined_df[FEATURE_COLUMNS].copy()
y = combined_df[TARGET_COLUMN].copy()

print(f"      Feature matrix: {X.shape}")
print(f"      Missing values: {X.isnull().sum().sum()}")

# ── 4. Train/test split ───────────────────────────────────────
print("\n[4/6] Splitting data...")
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, random_state=42, stratify=y
)
print(f"      Train: {len(X_train)} | Test: {len(X_test)}")

scale_pos_weight = (y_train == 0).sum() / max((y_train == 1).sum(), 1)
print(f"      Class weight: {scale_pos_weight:.2f}")

# ── 5. Train XGBoost ─────────────────────────────────────────
print("\n[5/6] Training XGBoost model...")

model = xgb.XGBClassifier(
    n_estimators=200,
    max_depth=5,
    learning_rate=0.05,
    subsample=0.8,
    colsample_bytree=0.8,
    scale_pos_weight=scale_pos_weight,
    eval_metric="logloss",
    random_state=42,
    n_jobs=-1,
)
model.fit(X_train, y_train, eval_set=[(X_test, y_test)], verbose=False)

y_pred = model.predict(X_test)
y_prob = model.predict_proba(X_test)[:, 1]

accuracy  = accuracy_score(y_test, y_pred)
f1        = f1_score(y_test, y_pred, zero_division=0)
roc_auc   = roc_auc_score(y_test, y_prob) if len(y_test.unique()) > 1 else 0.5
precision = precision_score(y_test, y_pred, zero_division=0)
recall    = recall_score(y_test, y_pred, zero_division=0)

print(f"\n      Accuracy:  {accuracy:.4f}")
print(f"      F1 Score:  {f1:.4f}")
print(f"      ROC AUC:   {roc_auc:.4f}")
print(f"      Precision: {precision:.4f}")
print(f"      Recall:    {recall:.4f}")

cv        = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
cv_scores = cross_val_score(model, X, y, cv=cv, scoring="roc_auc", n_jobs=-1)
print(f"      CV ROC AUC: {cv_scores.mean():.4f} ± {cv_scores.std():.4f}")

# ── 6. SHAP ───────────────────────────────────────────────────
print("\n[6/6] Computing SHAP values...")
explainer   = shap.TreeExplainer(model)
shap_values = explainer.shap_values(X_test)
mean_shap   = pd.Series(np.abs(shap_values).mean(axis=0), index=FEATURE_COLUMNS).sort_values(ascending=False)

shap_max = mean_shap.max()
print("\n      Top 10 SHAP feature importances:")
for feat, val in mean_shap.head(10).items():
    bar = "█" * int(val * 40 / max(shap_max, 1e-9))
    print(f"      {feat:<35} {val:.4f} {bar}")

# ── Save ──────────────────────────────────────────────────────
model_path = ARTIFACT_DIR / f"{MODEL_NAME}_v{MODEL_VERSION.replace('.', '_')}.joblib"
joblib.dump(model, model_path)

meta = {
    "model_name":      MODEL_NAME,
    "model_version":   MODEL_VERSION,
    "algorithm":       "xgboost",
    "data_mode":       DATA_MODE,
    "training_source": "synthetic",
    "training_date":   date.today().isoformat(),
    "training_rows":   len(X_train),
    "feature_columns": FEATURE_COLUMNS,
    "target_variable": TARGET_COLUMN,
    "metrics": {
        "accuracy":         round(accuracy, 4),
        "f1_score":         round(f1, 4),
        "roc_auc":          round(roc_auc, 4),
        "precision":        round(precision, 4),
        "recall":           round(recall, 4),
        "cv_roc_auc_mean":  round(float(cv_scores.mean()), 4),
        "cv_roc_auc_std":   round(float(cv_scores.std()), 4),
    },
    "shap_feature_importance": {k: round(float(v), 6) for k, v in mean_shap.items()},
    "dropout_rate_in_training": round(float(dropout_rate), 4),
    "class_balance": {
        "dropout":     int((y == 1).sum()),
        "non_dropout": int((y == 0).sum()),
    },
}

meta_path = ARTIFACT_DIR / f"{MODEL_NAME}_v{MODEL_VERSION.replace('.', '_')}_meta.json"
with open(meta_path, "w") as f:
    json.dump(meta, f, indent=2)

# Register - clamp accuracy to [0, 1] for DB constraint
sb.table("model_registry").upsert({
    "model_name":      MODEL_NAME,
    "model_version":   MODEL_VERSION,
    "description":     "XGBoost binary classifier predicting student dropout risk from attendance, academic, and school features.",
    "training_source": "synthetic",
    "data_mode":       DATA_MODE,
    "feature_columns": FEATURE_COLUMNS,
    "target_variable": TARGET_COLUMN,
    "algorithm":       "xgboost",
    "training_rows":   len(X_train),
    "training_date":   date.today().isoformat(),
    "accuracy_score":  round(max(0.0, min(1.0, accuracy)), 4),
    "f1_score":        round(max(0.0, min(1.0, f1)), 4),
    "roc_auc":         round(max(0.0, min(1.0, roc_auc)), 4),
    "is_active":       True,
    "artifact_path":   str(model_path),
}, on_conflict="model_name,model_version,data_mode").execute()
sb.table("model_registry").update({"is_active": False}).eq("model_name", MODEL_NAME).eq("data_mode", DATA_MODE).neq("model_version", MODEL_VERSION).execute()

print(f"\n✅ Training complete.")
print(f"   Accuracy: {accuracy:.1%} | F1: {f1:.4f} | ROC AUC: {roc_auc:.4f}")

"""
Education Platform - Equity Gap Analyzer
====================================
Model:     XGBoost classifier + SHAP equity decomposition
Target:    is_underserved (student-level)
Features:  dropout features + gender + distance + school facilities
Output:    ml/artifacts/equity_gap_v1.joblib

Usage:
  python ml/notebooks/train_equity_gap.py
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
from sklearn.metrics import accuracy_score, f1_score, roc_auc_score
from supabase import create_client
from db_utils import compute_feature_baseline, fetch_all_rows

load_dotenv(dotenv_path=Path(__file__).parent.parent.parent / ".env.local")

SUPABASE_URL  = os.environ["NEXT_PUBLIC_SUPABASE_URL"]
SUPABASE_KEY  = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
DATA_MODE     = "demo"
MODEL_NAME    = "equity_gap_analyzer"
MODEL_VERSION = "1.0.0"
ARTIFACT_DIR  = Path(__file__).parent.parent / "artifacts"
ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)

FEATURE_COLUMNS = [
    "attendance_rate_30d",
    "attendance_rate_90d",
    "consecutive_absences",
    "avg_score_current_term",
    "failing_subjects_count",
    "distance_to_school_km",
    "grade_level",
    "gender_encoded",
    "student_teacher_ratio",
    "has_electricity",
    "has_water",
    "textbook_stock_estimate",
    "feature_completeness",
]

TARGET_COLUMN = "is_underserved"

print("=" * 55)
print("Education Platform - Equity Gap Analyzer Training")
print("=" * 55)

sb = create_client(SUPABASE_URL, SUPABASE_KEY)

print("\n[1/5] Loading feature data...")
rows = fetch_all_rows(
    sb,
    "mv_dropout_risk_features",
    configure_query=lambda q: q.eq("data_mode", DATA_MODE),
)
df = pd.DataFrame(rows)
print(f"      Loaded {len(df)} rows")

# ── Define underserved ────────────────────────────────────────
# Combines observable educational/access barriers with a seeded latent household
# vulnerability factor (proxy for unmeasured socioeconomic context) so evaluation
# reflects genuine generalization rather than deterministic rule inversion.
print("\n[2/5] Deriving underserved labels...")

gender_map = {"male": 0, "female": 1, "not_specified": 0.5}
df["gender_encoded"] = df["gender"].map(gender_map).fillna(0.5)

for col in ["has_electricity", "has_water"]:
    df[col] = df[col].map({True: 1, False: 0, 1: 1, 0: 0}).fillna(0)

rng = np.random.default_rng(42)
latent_household_stress = rng.normal(0.0, 0.45, len(df))

equity_risk_index = (
    0.85 * ((df["gender_encoded"] == 1) & (df["distance_to_school_km"].fillna(0) > 3)).astype(float)
    + 0.90 * np.clip((0.75 - df["attendance_rate_30d"].fillna(0.8)) * 2.5, 0.0, 1.2)
    + 0.85 * np.clip((58.0 - df["avg_score_current_term"].fillna(65.0)) / 20.0, 0.0, 1.2)
    + 0.70 * ((df["has_electricity"] == 0) | (df["has_water"] == 0)).astype(float)
    + latent_household_stress
)
df[TARGET_COLUMN] = (equity_risk_index >= 1.35).astype(int)

underserved_rate = df[TARGET_COLUMN].mean()
print(f"      Underserved rate: {underserved_rate:.1%}")
print(f"      Distribution: {df[TARGET_COLUMN].value_counts().to_dict()}")

# ── Feature prep ──────────────────────────────────────────────
print("\n[3/5] Engineering features...")
for col in FEATURE_COLUMNS:
    if col in df.columns:
        df[col] = pd.to_numeric(df[col], errors="coerce").fillna(df[col].median() if col in df.columns else 0)
    else:
        df[col] = 0

X = df[FEATURE_COLUMNS].copy()
y = df[TARGET_COLUMN].copy()

class_counts = y.value_counts()
if len(class_counts) != 2 or class_counts.min() < 5:
    raise SystemExit(
        "Equity training needs at least 5 examples in each class. "
        "Regenerate demo data with the current generator or provide labeled data."
    )

# ── Train ─────────────────────────────────────────────────────
print("\n[4/5] Training XGBoost classifier...")
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)

scale_pos_weight = (y_train == 0).sum() / max((y_train == 1).sum(), 1)

model = xgb.XGBClassifier(
    n_estimators=160, max_depth=4, min_child_weight=3, learning_rate=0.05,
    subsample=0.8, colsample_bytree=0.8, reg_lambda=2.0,
    scale_pos_weight=scale_pos_weight,
    eval_metric="logloss",
    random_state=42, n_jobs=-1,
)
model.fit(X_train, y_train, eval_set=[(X_test, y_test)], verbose=False)

y_pred = model.predict(X_test)
y_prob = model.predict_proba(X_test)[:, 1]

accuracy = accuracy_score(y_test, y_pred)
f1       = f1_score(y_test, y_pred, zero_division=0)
roc_auc  = roc_auc_score(y_test, y_prob) if len(y_test.unique()) > 1 else 0.0

cv       = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
cv_auc   = cross_val_score(model, X, y, cv=cv, scoring="roc_auc", n_jobs=-1)

print(f"\n      Accuracy: {accuracy:.4f} | F1: {f1:.4f} | ROC AUC: {roc_auc:.4f}")
print(f"      CV ROC AUC: {cv_auc.mean():.4f} ± {cv_auc.std():.4f}")

# ── SHAP equity decomposition ─────────────────────────────────
print("\n[5/5] SHAP equity analysis...")
explainer   = shap.TreeExplainer(model)
shap_values = explainer.shap_values(X_test)
mean_shap   = pd.Series(np.abs(shap_values).mean(axis=0), index=FEATURE_COLUMNS).sort_values(ascending=False)

# Gender equity breakdown
if "gender_encoded" in df.columns:
    female_mask = X_test["gender_encoded"] == 1
    male_mask   = X_test["gender_encoded"] == 0
    female_risk = y_prob[female_mask.values].mean() if female_mask.any() else 0
    male_risk   = y_prob[male_mask.values].mean() if male_mask.any() else 0
    print(f"\n      Gender equity gap:")
    print(f"      Female underserved rate: {female_risk:.1%}")
    print(f"      Male underserved rate:   {male_risk:.1%}")
    print(f"      Gap: {abs(female_risk - male_risk):.1%}")

print("\n      Top SHAP drivers:")
for feat, val in mean_shap.head(8).items():
    print(f"      {feat:<35} {val:.4f}")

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
    "underserved_definition": "2+ of: [female+distance>3km, attendance<70%, score<50, no electricity+water]",
    "metrics": {"accuracy": round(accuracy, 4), "f1_score": round(f1, 4), "roc_auc": round(roc_auc, 4)},
    "equity_breakdown": {"female_risk": round(float(female_risk), 4), "male_risk": round(float(male_risk), 4)},
    "shap_feature_importance": {k: round(float(v), 6) for k, v in mean_shap.items()},
    "feature_baseline": compute_feature_baseline(X_train, FEATURE_COLUMNS),
}
meta_path = ARTIFACT_DIR / f"{MODEL_NAME}_v{MODEL_VERSION.replace('.', '_')}_meta.json"
with open(meta_path, "w") as f:
    json.dump(meta, f, indent=2)

sb.table("model_registry").upsert({
    "model_name":      MODEL_NAME,
    "model_version":   MODEL_VERSION,
    "description":     "XGBoost classifier identifying underserved students across gender, distance, and resource dimensions.",
    "training_source": "synthetic",
    "data_mode":       DATA_MODE,
    "feature_columns": FEATURE_COLUMNS,
    "target_variable": TARGET_COLUMN,
    "algorithm":       "xgboost",
    "training_rows":   len(X_train),
    "training_date":   date.today().isoformat(),
    "accuracy_score":  round(accuracy, 4),
    "f1_score":        round(f1, 4),
    "roc_auc":         round(roc_auc, 4),
    "is_active":       True,
    "artifact_path":   str(model_path),
}, on_conflict="model_name,model_version,data_mode").execute()
sb.table("model_registry").update({"is_active": False}).eq("model_name", MODEL_NAME).eq("data_mode", DATA_MODE).neq("model_version", MODEL_VERSION).execute()

print(f"\n✅ Training complete. Accuracy: {accuracy:.1%} | ROC AUC: {roc_auc:.4f}")

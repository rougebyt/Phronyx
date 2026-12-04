"""
Education Platform - Resource Allocation Model
=========================================
Model:     Random Forest regressor
Target:    resource_priority_score (0-100, higher = more urgent need)
Features:  school aggregates + current stock levels
Output:    ml/artifacts/resource_allocation_v1.joblib

Usage:
  python ml/notebooks/train_resource_allocation.py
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
from sklearn.ensemble import RandomForestRegressor
from sklearn.model_selection import train_test_split, KFold, cross_val_score
from sklearn.metrics import mean_absolute_error, r2_score, mean_squared_error
from supabase import create_client

load_dotenv(dotenv_path=Path(__file__).parent.parent.parent / ".env.local")

SUPABASE_URL  = os.environ["NEXT_PUBLIC_SUPABASE_URL"]
SUPABASE_KEY  = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
DATA_MODE     = "demo"
MODEL_NAME    = "resource_allocation"
MODEL_VERSION = "1.0.0"
ARTIFACT_DIR  = Path(__file__).parent.parent / "artifacts"
ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)

FEATURE_COLUMNS = [
    "total_enrolled",
    "student_teacher_ratio",
    "textbook_stock_estimate",
    "textbook_per_student",
    "school_attendance_rate_30d",
    "has_electricity",
    "has_water",
    "has_latrine",
    "qualified_teachers_ratio",
]

TARGET_COLUMN = "resource_priority_score"

print("=" * 55)
print("Education Platform - Resource Allocation Training")
print("=" * 55)

sb = create_client(SUPABASE_URL, SUPABASE_KEY)

print("\n[1/4] Loading school features and resource data...")
school_result = sb.table("mv_school_aggregate_features").select("*").eq("data_mode", DATA_MODE).execute()
df = pd.DataFrame(school_result.data)
print(f"      Loaded {len(df)} schools")

# ── Derive resource features ──────────────────────────────────
print("\n[2/4] Computing resource priority scores...")

df["total_enrolled"]      = pd.to_numeric(df["total_enrolled"], errors="coerce").fillna(0)
df["textbook_stock_estimate"] = pd.to_numeric(df["textbook_stock_estimate"], errors="coerce").fillna(0)
df["textbook_per_student"] = np.where(
    df["total_enrolled"] > 0,
    df["textbook_stock_estimate"] / df["total_enrolled"],
    0
)
df["qualified_teachers_ratio"] = np.where(
    df["total_teachers"].fillna(0) > 0,
    df["qualified_teachers"].fillna(0) / df["total_teachers"].fillna(1),
    0
)

# Priority score: higher = more urgent need for resources
# Components:
#   - Low textbooks per student → high priority
#   - High student/teacher ratio → high priority
#   - Missing facilities → high priority
#   - Low attendance → high priority (resource deprivation signal)
for col in ["has_electricity", "has_water", "has_latrine"]:
    df[col] = df[col].map({True: 1, False: 0, None: 0}).fillna(0)

df["student_teacher_ratio"] = pd.to_numeric(df["student_teacher_ratio"], errors="coerce").fillna(40)
df["school_attendance_rate_30d"] = pd.to_numeric(df["school_attendance_rate_30d"], errors="coerce").fillna(0.8)

textbook_score    = np.clip((1 - df["textbook_per_student"].clip(0, 2) / 2) * 30, 0, 30)
ratio_score       = np.clip((df["student_teacher_ratio"] - 30) / 70 * 25, 0, 25)
facility_score    = (3 - df["has_electricity"] - df["has_water"] - df["has_latrine"]) / 3 * 25
attendance_score  = np.clip((0.9 - df["school_attendance_rate_30d"]) * 100, 0, 20)

df[TARGET_COLUMN] = textbook_score + ratio_score + facility_score + attendance_score
df[TARGET_COLUMN] += np.random.normal(0, 3, len(df))
df[TARGET_COLUMN] = np.clip(df[TARGET_COLUMN], 0, 100)

print(f"      Mean priority score: {df[TARGET_COLUMN].mean():.1f}")
print(f"      High priority schools (>60): {(df[TARGET_COLUMN] > 60).sum()}")

# ── Feature prep ──────────────────────────────────────────────
print("\n[3/4] Engineering features...")
for col in FEATURE_COLUMNS:
    if col in df.columns:
        df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0)
    else:
        df[col] = 0

X = df[FEATURE_COLUMNS].copy()
y = df[TARGET_COLUMN].copy()

X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

# ── Train Random Forest ───────────────────────────────────────
print("\n[4/4] Training Random Forest regressor...")

model = RandomForestRegressor(
    n_estimators=300,
    max_depth=8,
    min_samples_leaf=2,
    random_state=42,
    n_jobs=-1,
)
model.fit(X_train, y_train)

y_pred = model.predict(X_test)
mae    = mean_absolute_error(y_test, y_pred)
rmse   = np.sqrt(mean_squared_error(y_test, y_pred))
r2     = r2_score(y_test, y_pred)

cv     = KFold(n_splits=5, shuffle=True, random_state=42)
cv_r2  = cross_val_score(model, X, y, cv=cv, scoring="r2", n_jobs=-1)

print(f"\n      MAE: {mae:.4f} | RMSE: {rmse:.4f} | R²: {r2:.4f}")
print(f"      CV R²: {cv_r2.mean():.4f} ± {cv_r2.std():.4f}")

explainer   = shap.TreeExplainer(model)
shap_values = explainer.shap_values(X_test)
mean_shap   = pd.Series(np.abs(shap_values).mean(axis=0), index=FEATURE_COLUMNS).sort_values(ascending=False)

print("\n      Top SHAP drivers:")
for feat, val in mean_shap.head(6).items():
    print(f"      {feat:<35} {val:.4f}")

model_path = ARTIFACT_DIR / f"{MODEL_NAME}_v{MODEL_VERSION.replace('.', '_')}.joblib"
joblib.dump(model, model_path)

meta = {
    "model_name":      MODEL_NAME,
    "model_version":   MODEL_VERSION,
    "algorithm":       "random_forest_regressor",
    "data_mode":       DATA_MODE,
    "training_source": "synthetic",
    "training_date":   date.today().isoformat(),
    "training_rows":   len(X_train),
    "feature_columns": FEATURE_COLUMNS,
    "target_variable": TARGET_COLUMN,
    "metrics":         {"mae": round(mae, 4), "rmse": round(rmse, 4), "r2": round(r2, 4)},
    "shap_feature_importance": {k: round(float(v), 6) for k, v in mean_shap.items()},
}
meta_path = ARTIFACT_DIR / f"{MODEL_NAME}_v{MODEL_VERSION.replace('.', '_')}_meta.json"
with open(meta_path, "w") as f:
    json.dump(meta, f, indent=2)

sb.table("model_registry").upsert({
    "model_name":      MODEL_NAME,
    "model_version":   MODEL_VERSION,
    "description":     "Random Forest regressor scoring schools by resource allocation urgency based on textbook stock, teacher ratios, and facilities.",
    "training_source": "synthetic",
    "data_mode":       DATA_MODE,
    "feature_columns": FEATURE_COLUMNS,
    "target_variable": TARGET_COLUMN,
    "algorithm":       "random_forest_regressor",
    "training_rows":   len(X_train),
    "training_date":   date.today().isoformat(),
    "accuracy_score":  round(r2, 4),
    "is_active":       True,
    "artifact_path":   str(model_path),
}, on_conflict="model_name,model_version,data_mode").execute()
sb.table("model_registry").update({"is_active": False}).eq("model_name", MODEL_NAME).eq("data_mode", DATA_MODE).neq("model_version", MODEL_VERSION).execute()

print(f"\n✅ Training complete. MAE: {mae:.4f} | R²: {r2:.4f}")

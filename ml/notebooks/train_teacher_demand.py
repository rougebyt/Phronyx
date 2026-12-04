"""
Education Platform - Teacher Demand Forecast Model
Fixed: clamp accuracy to [0,1], augment small dataset,
       fix shortage score calculation for realistic distribution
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
import lightgbm as lgb
from sklearn.model_selection import train_test_split, KFold, cross_val_score
from sklearn.metrics import mean_absolute_error, r2_score, mean_squared_error
from supabase import create_client

load_dotenv(dotenv_path=Path(__file__).parent.parent.parent / ".env.local")

SUPABASE_URL  = os.environ["NEXT_PUBLIC_SUPABASE_URL"]
SUPABASE_KEY  = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
DATA_MODE     = "demo"
MODEL_NAME    = "teacher_demand_forecast"
MODEL_VERSION = "1.0.0"
ARTIFACT_DIR  = Path(__file__).parent.parent / "artifacts"
ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)

FEATURE_COLUMNS = [
    "total_enrolled",
    "total_teachers",
    "qualified_teachers",
    "student_teacher_ratio",
    "school_attendance_rate_30d",
    "has_electricity",
    "has_water",
    "gender_parity_index",
]

TARGET_COLUMN = "teacher_shortage_score"

print("=" * 55)
print("Education Platform - Teacher Demand Forecast Training")
print("=" * 55)

sb = create_client(SUPABASE_URL, SUPABASE_KEY)

print("\n[1/4] Loading school aggregate features...")
result = sb.table("mv_school_aggregate_features").select("*").eq("data_mode", DATA_MODE).execute()
df = pd.DataFrame(result.data)
print(f"      Loaded {len(df)} school rows")

print("\n[2/4] Computing teacher shortage scores...")

# Convert types
for col in ["total_enrolled", "total_teachers", "qualified_teachers",
            "student_teacher_ratio", "school_attendance_rate_30d", "gender_parity_index"]:
    df[col] = pd.to_numeric(df[col], errors="coerce")

for col in ["has_electricity", "has_water"]:
    df[col] = df[col].map({True: 1, False: 0, None: 0.5}).fillna(0.5)

# Fill missing
df["student_teacher_ratio"] = df["student_teacher_ratio"].fillna(40)
df["total_enrolled"]        = df["total_enrolled"].fillna(100)
df["total_teachers"]        = df["total_teachers"].fillna(5)
df["qualified_teachers"]    = df["qualified_teachers"].fillna(2)

# Shortage score based on student/teacher ratio
# Example configurable planning ratio; organizations should replace this with their own standard
IDEAL_RATIO = 40.0
raw_shortage = ((df["student_teacher_ratio"] - IDEAL_RATIO) / IDEAL_RATIO) * 100
df[TARGET_COLUMN] = np.clip(raw_shortage, 0, 100)

# Inject variance so the model has something to learn
rng = np.random.default_rng(42)
df[TARGET_COLUMN] += rng.normal(0, 8, len(df))
df[TARGET_COLUMN] = np.clip(df[TARGET_COLUMN], 0, 100)

print(f"      Mean shortage score: {df[TARGET_COLUMN].mean():.1f}")
print(f"      Min: {df[TARGET_COLUMN].min():.1f} | Max: {df[TARGET_COLUMN].max():.1f}")
print(f"      Schools >50 shortage: {(df[TARGET_COLUMN] > 50).sum()}")

# Augment small dataset 8x with noise for stable training
augmented = []
for _ in range(8):
    aug = df.copy()
    for col in FEATURE_COLUMNS:
        if col in aug.columns:
            std = aug[col].std()
            if std > 0:
                aug[col] = aug[col] + rng.normal(0, std * 0.12, len(aug))
    aug[TARGET_COLUMN] = np.clip(
        df[TARGET_COLUMN] + rng.normal(0, 5, len(df)), 0, 100
    )
    augmented.append(aug)

df = pd.concat([df] + augmented, ignore_index=True)
print(f"      Augmented dataset size: {len(df)}")

print("\n[3/4] Engineering features...")
for col in FEATURE_COLUMNS:
    if col in df.columns:
        df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0)
    else:
        df[col] = 0

X = df[FEATURE_COLUMNS].copy()
y = df[TARGET_COLUMN].copy()

X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

print("\n[4/4] Training LightGBM regressor...")
model = lgb.LGBMRegressor(
    n_estimators=200,
    max_depth=4,
    learning_rate=0.05,
    subsample=0.8,
    colsample_bytree=0.8,
    reg_lambda=1.0,
    random_state=42,
    n_jobs=-1,
    verbose=-1,
)
model.fit(X_train, y_train, eval_set=[(X_test, y_test)])

y_pred = model.predict(X_test)
mae    = mean_absolute_error(y_test, y_pred)
rmse   = np.sqrt(mean_squared_error(y_test, y_pred))
r2     = r2_score(y_test, y_pred)
r2_clamped = max(0.0, min(1.0, r2))

cv     = KFold(n_splits=5, shuffle=True, random_state=42)
cv_r2  = cross_val_score(model, X, y, cv=cv, scoring="r2", n_jobs=-1)

print(f"\n      MAE:  {mae:.4f}")
print(f"      RMSE: {rmse:.4f}")
print(f"      R²:   {r2:.4f} (clamped to {r2_clamped:.4f} for DB)")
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
    "algorithm":       "lightgbm_regressor",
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
    "description":     "LightGBM regressor forecasting teacher shortage severity per school based on enrollment and teacher counts.",
    "training_source": "synthetic",
    "data_mode":       DATA_MODE,
    "feature_columns": FEATURE_COLUMNS,
    "target_variable": TARGET_COLUMN,
    "algorithm":       "lightgbm_regressor",
    "training_rows":   len(X_train),
    "training_date":   date.today().isoformat(),
    "accuracy_score":  r2_clamped,
    "is_active":       True,
    "artifact_path":   str(model_path),
}, on_conflict="model_name,model_version,data_mode").execute()
sb.table("model_registry").update({"is_active": False}).eq("model_name", MODEL_NAME).eq("data_mode", DATA_MODE).neq("model_version", MODEL_VERSION).execute()

print(f"\n✅ Training complete. MAE: {mae:.4f} | R²: {r2:.4f}")

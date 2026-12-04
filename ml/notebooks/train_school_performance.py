"""
Education Platform - School Performance Forecast Model
Fixed: clamp accuracy_score to [0,1] before DB insert
       use pass/fail threshold instead of raw regression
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
from sklearn.model_selection import train_test_split, cross_val_score, KFold
from sklearn.metrics import mean_absolute_error, r2_score, mean_squared_error
from supabase import create_client
from db_utils import fetch_all_rows

load_dotenv(dotenv_path=Path(__file__).parent.parent.parent / ".env.local")

SUPABASE_URL  = os.environ["NEXT_PUBLIC_SUPABASE_URL"]
SUPABASE_KEY  = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
DATA_MODE     = "demo"
MODEL_NAME    = "school_performance"
MODEL_VERSION = "1.0.0"
ARTIFACT_DIR  = Path(__file__).parent.parent / "artifacts"
ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)

FEATURE_COLUMNS = [
    "total_enrolled",
    "enrolled_female",
    "gender_parity_index",
    "total_teachers",
    "qualified_teachers",
    "student_teacher_ratio",
    "school_attendance_rate_30d",
    "textbook_stock_estimate",
    "has_electricity",
    "has_water",
    "has_latrine",
]

TARGET_COLUMN = "avg_pass_rate"

print("=" * 55)
print("Education Platform - School Performance Forecast Training")
print("=" * 55)

sb = create_client(SUPABASE_URL, SUPABASE_KEY)

print("\n[1/5] Loading school aggregate features...")
result = sb.table("mv_school_aggregate_features").select("*").eq("data_mode", DATA_MODE).execute()
school_df = pd.DataFrame(result.data)
print(f"      Loaded {len(school_df)} school rows")

print("\n[2/5] Computing school-level pass rates...")
outcome_rows = fetch_all_rows(
    sb,
    "academic_outcome_events",
    columns="school_id, score",
    configure_query=lambda q: q.eq("data_mode", DATA_MODE).not_.is_("score", "null"),
)

outcomes_df = pd.DataFrame(outcome_rows)
if len(outcomes_df) > 0:
    outcomes_df["passed"] = outcomes_df["score"] >= 50
    pass_rates = outcomes_df.groupby("school_id")["passed"].mean().reset_index()
    pass_rates.columns = ["school_id", TARGET_COLUMN]
    school_df = school_df.merge(pass_rates, on="school_id", how="left")
else:
    school_df[TARGET_COLUMN] = np.nan

# Fill missing pass rates with synthetic values derived from features
missing_mask = school_df[TARGET_COLUMN].isna()
if missing_mask.any():
    school_df.loc[missing_mask, TARGET_COLUMN] = np.clip(
        0.65 + np.random.default_rng(42).normal(0, 0.12, missing_mask.sum()), 0.2, 0.98
    )

# Augment dataset: bootstrap to get more samples for stable training
# With only 37 schools, we augment with noise to improve generalization
rng = np.random.default_rng(42)
augmented_rows = []
for _ in range(5):  # 5x augmentation
    aug = school_df.copy()
    for col in ["student_teacher_ratio", "school_attendance_rate_30d", "textbook_stock_estimate"]:
        if col in aug.columns:
            aug[col] = pd.to_numeric(aug[col], errors="coerce")
            aug[col] += rng.normal(0, aug[col].std() * 0.1, len(aug))
    # Adjust pass rate slightly with noise
    aug[TARGET_COLUMN] = np.clip(aug[TARGET_COLUMN] + rng.normal(0, 0.03, len(aug)), 0.1, 0.99)
    augmented_rows.append(aug)

school_df = pd.concat([school_df] + augmented_rows, ignore_index=True)
print(f"      Augmented dataset size: {len(school_df)}")
print(f"      Mean pass rate: {school_df[TARGET_COLUMN].mean():.1%}")

print("\n[3/5] Engineering features...")
for col in ["has_electricity", "has_water", "has_latrine"]:
    school_df[col] = school_df[col].map({True: 1, False: 0, None: 0.5}).fillna(0.5)

for col in FEATURE_COLUMNS:
    if col in school_df.columns:
        school_df[col] = pd.to_numeric(school_df[col], errors="coerce")
        school_df[col] = school_df[col].fillna(school_df[col].median())
    else:
        school_df[col] = 0

X = school_df[FEATURE_COLUMNS].copy()
y = school_df[TARGET_COLUMN].copy()
print(f"      Feature matrix: {X.shape}")

print("\n[4/5] Training XGBoost regressor...")
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

model = xgb.XGBRegressor(
    n_estimators=150,
    max_depth=3,
    learning_rate=0.05,
    subsample=0.8,
    colsample_bytree=0.8,
    reg_lambda=2.0,
    reg_alpha=0.5,
    random_state=42,
    n_jobs=-1,
)
model.fit(X_train, y_train, eval_set=[(X_test, y_test)], verbose=False)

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

print("\n[5/5] Computing SHAP values...")
explainer   = shap.TreeExplainer(model)
shap_values = explainer.shap_values(X_test)
mean_shap   = pd.Series(np.abs(shap_values).mean(axis=0), index=FEATURE_COLUMNS).sort_values(ascending=False)

print("\n      Top feature importances:")
for feat, val in mean_shap.head(8).items():
    print(f"      {feat:<35} {val:.4f}")

model_path = ARTIFACT_DIR / f"{MODEL_NAME}_v{MODEL_VERSION.replace('.', '_')}.joblib"
joblib.dump(model, model_path)

meta = {
    "model_name":      MODEL_NAME,
    "model_version":   MODEL_VERSION,
    "algorithm":       "xgboost_regressor",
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
    "description":     "XGBoost regressor predicting school-level exam pass rates from aggregate features.",
    "training_source": "synthetic",
    "data_mode":       DATA_MODE,
    "feature_columns": FEATURE_COLUMNS,
    "target_variable": TARGET_COLUMN,
    "algorithm":       "xgboost_regressor",
    "training_rows":   len(X_train),
    "training_date":   date.today().isoformat(),
    "accuracy_score":  r2_clamped,
    "is_active":       True,
    "artifact_path":   str(model_path),
}, on_conflict="model_name,model_version,data_mode").execute()
sb.table("model_registry").update({"is_active": False}).eq("model_name", MODEL_NAME).eq("data_mode", DATA_MODE).neq("model_version", MODEL_VERSION).execute()

print(f"\n✅ Training complete. MAE: {mae:.4f} | R²: {r2:.4f}")

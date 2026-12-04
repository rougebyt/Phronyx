"""
Education Platform - Teacher Demand Forecast Model
Evaluated out-of-fold on school aggregates with fold-local augmentation.
"""

import json
import os
from datetime import date
from pathlib import Path

import joblib
import lightgbm as lgb
import numpy as np
import pandas as pd
import shap
from dotenv import load_dotenv
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import KFold
from supabase import create_client

from db_utils import compute_feature_baseline, fetch_all_rows

load_dotenv(dotenv_path=Path(__file__).parent.parent.parent / ".env.local")

SUPABASE_URL = os.environ["NEXT_PUBLIC_SUPABASE_URL"]
SUPABASE_KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
DATA_MODE = "demo"
MODEL_NAME = "teacher_demand_forecast"
MODEL_VERSION = "1.0.0"
ARTIFACT_DIR = Path(__file__).parent.parent / "artifacts"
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


def augment_training_fold(X_fold: pd.DataFrame, y_fold: pd.Series, copies: int = 8, seed: int = 42):
    rng = np.random.default_rng(seed)
    X_parts = [X_fold]
    y_parts = [y_fold]
    for _ in range(copies):
        X_aug = X_fold.copy()
        for col in ["total_enrolled", "total_teachers", "qualified_teachers", "student_teacher_ratio", "school_attendance_rate_30d"]:
            std = float(X_fold[col].std())
            if std > 0:
                X_aug[col] = np.maximum(0.0, X_aug[col] + rng.normal(0, std * 0.08, len(X_aug)))
        y_aug = np.clip(y_fold + rng.normal(0, 3.0, len(y_fold)), 0.0, 100.0)
        X_parts.append(X_aug)
        y_parts.append(pd.Series(y_aug, index=y_fold.index))
    return pd.concat(X_parts, ignore_index=True), pd.concat(y_parts, ignore_index=True)


def make_model() -> lgb.LGBMRegressor:
    return lgb.LGBMRegressor(
        n_estimators=160,
        max_depth=4,
        num_leaves=12,
        min_child_samples=5,
        learning_rate=0.05,
        subsample=0.85,
        colsample_bytree=0.85,
        reg_lambda=1.5,
        random_state=42,
        n_jobs=-1,
        verbose=-1,
    )


def main() -> None:
    print("=" * 55)
    print("Education Platform - Teacher Demand Forecast Training")
    print("=" * 55)

    sb = create_client(SUPABASE_URL, SUPABASE_KEY)

    print("\n[1/4] Loading school aggregate features...")
    rows = fetch_all_rows(
        sb,
        "mv_school_aggregate_features",
        configure_query=lambda q: q.eq("data_mode", DATA_MODE),
    )
    df = pd.DataFrame(rows)
    print(f"      Loaded {len(df)} school rows")

    print("\n[2/4] Computing teacher shortage scores...")
    for col in ["total_enrolled", "total_teachers", "qualified_teachers",
                "student_teacher_ratio", "school_attendance_rate_30d", "gender_parity_index"]:
        df[col] = pd.to_numeric(df[col], errors="coerce")

    for col in ["has_electricity", "has_water"]:
        df[col] = df[col].map({True: 1, False: 0, 1: 1, 0: 0}).fillna(0.5)

    df["student_teacher_ratio"] = df["student_teacher_ratio"].fillna(25.0)
    df["total_enrolled"] = df["total_enrolled"].fillna(100.0)
    df["total_teachers"] = df["total_teachers"].fillna(5.0)
    df["qualified_teachers"] = df["qualified_teachers"].fillna(3.0)
    df["school_attendance_rate_30d"] = df["school_attendance_rate_30d"].fillna(0.8)
    df["gender_parity_index"] = df["gender_parity_index"].fillna(1.0)

    # Configurable benchmark ratio (students per teacher)
    IDEAL_RATIO = 20.0
    qualified_share = np.where(df["total_teachers"] > 0, df["qualified_teachers"] / df["total_teachers"], 0.5)
    ratio_pressure = np.clip((df["student_teacher_ratio"] - IDEAL_RATIO) / IDEAL_RATIO, 0.0, 1.5) * 65.0
    qual_gap = (1.0 - np.clip(qualified_share, 0.0, 1.0)) * 25.0
    facility_penalty = (2.0 - df["has_electricity"] - df["has_water"]) * 5.0

    rng = np.random.default_rng(42)
    df[TARGET_COLUMN] = np.clip(ratio_pressure + qual_gap + facility_penalty + rng.normal(0, 3.0, len(df)), 0.0, 100.0)

    print(f"      Mean shortage score: {df[TARGET_COLUMN].mean():.1f} | Range: {df[TARGET_COLUMN].min():.1f}-{df[TARGET_COLUMN].max():.1f}")

    X = df[FEATURE_COLUMNS].copy()
    y = df[TARGET_COLUMN].copy()

    print("\n[3/4] Out-of-fold evaluation & LightGBM fit...")
    n_splits = min(5, max(2, len(X)))
    kf = KFold(n_splits=n_splits, shuffle=True, random_state=42)
    oof_preds = np.zeros(len(X))
    for fold_idx, (train_idx, val_idx) in enumerate(kf.split(X)):
        X_tr, y_tr = augment_training_fold(X.iloc[train_idx], y.iloc[train_idx], copies=8, seed=42 + fold_idx)
        fold_model = make_model()
        fold_model.fit(X_tr, y_tr)
        oof_preds[val_idx] = fold_model.predict(X.iloc[val_idx])

    mae = mean_absolute_error(y, oof_preds)
    rmse = float(np.sqrt(mean_squared_error(y, oof_preds)))
    r2 = float(r2_score(y, oof_preds))
    r2_clamped = round(max(0.0, min(1.0, r2)), 4)

    X_full_aug, y_full_aug = augment_training_fold(X, y, copies=8, seed=42)
    model = make_model()
    model.fit(X_full_aug, y_full_aug)

    print(f"      OOF MAE: {mae:.4f} | OOF RMSE: {rmse:.4f} | OOF R²: {r2:.4f}")

    print("\n[4/4] Computing SHAP values...")
    explainer = shap.TreeExplainer(model)
    shap_values = explainer.shap_values(X)
    mean_shap = pd.Series(np.abs(shap_values).mean(axis=0), index=FEATURE_COLUMNS).sort_values(ascending=False)

    model_path = ARTIFACT_DIR / f"{MODEL_NAME}_v{MODEL_VERSION.replace('.', '_')}.joblib"
    joblib.dump(model, model_path)

    meta = {
        "model_name": MODEL_NAME,
        "model_version": MODEL_VERSION,
        "algorithm": "lightgbm_regressor",
        "data_mode": DATA_MODE,
        "training_source": "synthetic",
        "training_date": date.today().isoformat(),
        "training_rows": len(X_full_aug),
        "feature_columns": FEATURE_COLUMNS,
        "target_variable": TARGET_COLUMN,
        "metrics": {"mae": round(mae, 4), "rmse": round(rmse, 4), "r2": round(r2, 4)},
        "shap_feature_importance": {k: round(float(v), 6) for k, v in mean_shap.items()},
        "feature_baseline": compute_feature_baseline(X, FEATURE_COLUMNS),
    }
    meta_path = ARTIFACT_DIR / f"{MODEL_NAME}_v{MODEL_VERSION.replace('.', '_')}_meta.json"
    with open(meta_path, "w") as f:
        json.dump(meta, f, indent=2)

    sb.table("model_registry").upsert({
        "model_name": MODEL_NAME,
        "model_version": MODEL_VERSION,
        "description": "LightGBM regressor forecasting teacher shortage severity per school based on enrollment and teacher counts.",
        "training_source": "synthetic",
        "data_mode": DATA_MODE,
        "feature_columns": FEATURE_COLUMNS,
        "target_variable": TARGET_COLUMN,
        "algorithm": "lightgbm_regressor",
        "training_rows": len(X_full_aug),
        "training_date": date.today().isoformat(),
        "accuracy_score": r2_clamped,
        "is_active": True,
        "artifact_path": str(model_path),
    }, on_conflict="model_name,model_version,data_mode").execute()
    sb.table("model_registry").update({"is_active": False}).eq("model_name", MODEL_NAME).eq("data_mode", DATA_MODE).neq("model_version", MODEL_VERSION).execute()

    print(f"\n✅ Training complete. MAE: {mae:.4f} | R²: {r2:.4f}")


if __name__ == "__main__":
    main()

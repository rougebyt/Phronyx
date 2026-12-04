"""
Education Platform - Inference Pipeline
=======================================
Loads trained model artifacts, runs predictions on feature views,
writes results to ai_recommendations with SHAP explanations, and logs
feature drift (PSI) + runtime metrics to model_drift_logs and model_metrics.

Usage:
  python ml/notebooks/run_inference.py
  python ml/notebooks/run_inference.py --model dropout_indicator
  python ml/notebooks/run_inference.py --dry-run
"""

import argparse
import json
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import shap
from dotenv import load_dotenv
from supabase import create_client

from db_utils import compute_psi, fetch_all_rows

load_dotenv(dotenv_path=Path(__file__).parent.parent.parent / ".env.local")

SUPABASE_URL = os.environ["NEXT_PUBLIC_SUPABASE_URL"]
SUPABASE_KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
DATA_MODE = "demo"

CONFIDENCE_THRESHOLDS = {
    "high": 0.80,
    "medium": 0.50,
    "low": 0.30,
}

BATCH_SIZE = 200


def get_confidence(completeness: float) -> float:
    """Map feature completeness to confidence score 0-1."""
    if completeness >= CONFIDENCE_THRESHOLDS["high"]:
        return round(0.75 + (completeness - 0.80) * 1.25, 3)
    if completeness >= CONFIDENCE_THRESHOLDS["medium"]:
        return round(0.50 + (completeness - 0.50) * 1.0, 3)
    if completeness >= CONFIDENCE_THRESHOLDS["low"]:
        return round(0.25 + (completeness - 0.30) * 0.83, 3)
    return 0.15


def get_sufficiency_note(completeness: float, missing_features: list[str]) -> str | None:
    if completeness >= 0.80:
        return None
    parts = []
    if "attendance_rate_90d" in missing_features:
        parts.append("missing attendance data")
    if "avg_score_current_term" in missing_features:
        parts.append("missing exam scores")
    if "distance_to_school_km" in missing_features:
        parts.append("missing distance data")
    if not parts:
        parts.append(f"incomplete data ({int(completeness * 100)}% complete)")
    return f"Low confidence - {', '.join(parts)}"


def get_shap_drivers(shap_vals: np.ndarray, feature_names: list[str], top_n: int = 5) -> list[dict]:
    """Extract top SHAP drivers in UI-ready format."""
    drivers = []
    for name, val in zip(feature_names, shap_vals):
        drivers.append({
            "feature": name,
            "value": round(float(val), 4),
            "impact": "positive" if val > 0 else "negative",
            "display_label": name.replace("_", " ").title(),
        })
    drivers.sort(key=lambda x: abs(x["value"]), reverse=True)
    return drivers[:top_n]


def load_model(sb, model_name: str):
    """Load active model from registry along with paired metadata JSON."""
    result = (
        sb.table("model_registry")
        .select("*")
        .eq("model_name", model_name)
        .eq("is_active", True)
        .eq("data_mode", DATA_MODE)
        .limit(1)
        .execute()
    )

    if not result.data:
        print(f"      ⚠️  No active model found for '{model_name}' - skipping")
        return None, None, None

    meta = result.data[0]
    registered_artifact_path = meta.get("artifact_path")
    if not registered_artifact_path:
        print(f"      ⚠️  No artifact path registered for '{model_name}' - skipping")
        return None, None, None

    artifact_path = Path(registered_artifact_path)
    if not artifact_path.exists():
        print(f"      ⚠️  Artifact not found: {artifact_path} - skipping")
        return None, None, None

    model = joblib.load(artifact_path)
    meta_json_path = Path(str(artifact_path).replace(".joblib", "_meta.json"))
    file_meta = {}
    if meta_json_path.exists():
        with open(meta_json_path, "r", encoding="utf-8") as handle:
            file_meta = json.load(handle)

    return model, meta, file_meta


def record_drift_and_metrics(
    sb,
    meta: dict,
    file_meta: dict,
    X: pd.DataFrame,
    scores: np.ndarray,
    recommendations: list[dict],
    dry_run: bool,
) -> None:
    """Compute feature PSI vs training baseline and log drift + inference summary metrics."""
    if dry_run or len(X) == 0:
        return

    baseline = file_meta.get("feature_baseline", {})
    drift_entries = []
    for col, stats in baseline.items():
        if col not in X.columns:
            continue
        psi = compute_psi(stats, X[col])
        obs_mean = float(pd.to_numeric(X[col], errors="coerce").dropna().mean())
        severity = "high" if psi > 0.25 else "medium" if psi > 0.1 else "low"
        drift_entries.append({
            "model_id": meta["id"],
            "metric_name": f"{col} (PSI)",
            "baseline_value": round(float(stats.get("mean", 0.0)), 4),
            "observed_value": round(obs_mean, 4),
            "drift_score": psi,
            "severity": severity,
            "details": {"metric": "psi", "feature": col, "sample_size": len(X)},
            "data_mode": DATA_MODE,
        })

    # Keep top 3 highest-drift features per model per run
    drift_entries.sort(key=lambda item: item["drift_score"], reverse=True)
    top_drift = drift_entries[:3]
    if top_drift:
        sb.table("model_drift_logs").delete().eq("model_id", meta["id"]).eq("data_mode", DATA_MODE).execute()
        sb.table("model_drift_logs").insert(top_drift).execute()

    avg_comp = float(np.mean([r["completeness_at_inference"] for r in recommendations if r.get("completeness_at_inference") is not None] or [0.0]))
    flagged_share = float(np.mean(scores >= 60)) if len(scores) > 0 else 0.0
    metric_rows = [
        {"model_id": meta["id"], "metric_name": "mean_prediction_score", "metric_value": round(float(np.mean(scores)), 3), "data_mode": DATA_MODE},
        {"model_id": meta["id"], "metric_name": "flagged_share_ge_60", "metric_value": round(flagged_share, 4), "data_mode": DATA_MODE},
        {"model_id": meta["id"], "metric_name": "avg_feature_completeness", "metric_value": round(avg_comp, 4), "data_mode": DATA_MODE},
    ]
    sb.table("model_metrics").insert(metric_rows).execute()


def replace_pending_recommendations(sb, model_id: str, recommendations: list[dict]) -> int:
    sb.table("ai_recommendations").delete().eq("model_id", model_id).eq("status", "pending_review").eq("data_mode", DATA_MODE).execute()
    inserted = 0
    for i in range(0, len(recommendations), BATCH_SIZE):
        batch = recommendations[i:i + BATCH_SIZE]
        sb.table("ai_recommendations").insert(batch).execute()
        inserted += len(batch)
    return inserted


def run_dropout_inference(sb, dry_run: bool = False) -> int:
    print("\n[Dropout Indicator]")
    model, meta, file_meta = load_model(sb, "dropout_indicator")
    if model is None:
        return 0

    feature_cols = meta["feature_columns"]
    rows = fetch_all_rows(
        sb,
        "mv_dropout_risk_features",
        configure_query=lambda q: q.eq("data_mode", DATA_MODE),
    )
    df = pd.DataFrame(rows)
    print(f"      Students to score: {len(df)}")
    if len(df) == 0:
        return 0

    gender_map = {"male": 0, "female": 1, "not_specified": 0.5}
    df["gender_encoded"] = df["gender"].map(gender_map).fillna(0.5)
    for col in ["has_electricity", "has_water"]:
        df[col] = df[col].map({True: 1, False: 0, 1: 1, 0: 0}).fillna(0.5)

    for col in feature_cols:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0)
        else:
            df[col] = 0

    X = df[feature_cols].fillna(0)
    probs = model.predict_proba(X)[:, 1]
    scores = (probs * 100).round(2)
    shap_values = shap.TreeExplainer(model).shap_values(X)

    recommendations = []
    expires_at = (datetime.now(timezone.utc) + timedelta(days=7)).isoformat()
    for i, row in df.iterrows():
        completeness = float(row.get("feature_completeness") or 0.5)
        missing = [
            c for c in ["attendance_rate_90d", "avg_score_current_term", "distance_to_school_km"]
            if pd.isna(row.get(c))
        ]
        recommendations.append({
            "model_id": meta["id"],
            "entity_type": "student",
            "entity_id": str(row["student_id"]),
            "score": float(scores[i]),
            "confidence": get_confidence(completeness),
            "confidence_band_low": float(max(0, scores[i] - 15)),
            "confidence_band_high": float(min(100, scores[i] + 15)),
            "shap_drivers": get_shap_drivers(shap_values[i], feature_cols),
            "data_sufficiency_note": get_sufficiency_note(completeness, missing),
            "completeness_at_inference": completeness,
            "raw_output": {"probability": float(probs[i])},
            "status": "pending_review",
            "expires_at": expires_at,
            "data_mode": DATA_MODE,
        })

    if dry_run:
        print(f"      [DRY RUN] Would insert {len(recommendations)} recommendations (high risk >= 70: {sum(r['score'] >= 70 for r in recommendations)})")
        return len(recommendations)

    inserted = replace_pending_recommendations(sb, meta["id"], recommendations)
    record_drift_and_metrics(sb, meta, file_meta, X, scores, recommendations, dry_run)
    print(f"      ✅ Inserted {inserted} recommendations (high risk >= 70: {sum(r['score'] >= 70 for r in recommendations)})")
    return inserted


def run_school_performance_inference(sb, dry_run: bool = False) -> int:
    print("\n[School Performance Forecast]")
    model, meta, file_meta = load_model(sb, "school_performance")
    if model is None:
        return 0

    feature_cols = meta["feature_columns"]
    rows = fetch_all_rows(
        sb,
        "mv_school_aggregate_features",
        configure_query=lambda q: q.eq("data_mode", DATA_MODE),
    )
    df = pd.DataFrame(rows)
    print(f"      Schools to score: {len(df)}")
    if len(df) == 0:
        return 0

    for col in ["has_electricity", "has_water", "has_latrine"]:
        df[col] = df[col].map({True: 1, False: 0, 1: 1, 0: 0}).fillna(0.5)
    for col in feature_cols:
        df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0) if col in df.columns else 0

    X = df[feature_cols].fillna(0)
    preds = model.predict(X)
    scores = (np.clip(preds, 0, 1) * 100).round(2)
    shap_values = shap.TreeExplainer(model).shap_values(X)

    recommendations = []
    expires_at = (datetime.now(timezone.utc) + timedelta(days=30)).isoformat()
    for i, row in df.iterrows():
        recommendations.append({
            "model_id": meta["id"],
            "entity_type": "school",
            "entity_id": str(row["school_id"]),
            "score": float(scores[i]),
            "confidence": 0.78,
            "confidence_band_low": float(max(0, scores[i] - 8)),
            "confidence_band_high": float(min(100, scores[i] + 8)),
            "shap_drivers": get_shap_drivers(shap_values[i], feature_cols),
            "data_sufficiency_note": None,
            "completeness_at_inference": 0.85,
            "raw_output": {"predicted_pass_rate": float(preds[i])},
            "status": "pending_review",
            "expires_at": expires_at,
            "data_mode": DATA_MODE,
        })

    if dry_run:
        print(f"      [DRY RUN] Would insert {len(recommendations)} recommendations")
        return len(recommendations)

    inserted = replace_pending_recommendations(sb, meta["id"], recommendations)
    record_drift_and_metrics(sb, meta, file_meta, X, scores, recommendations, dry_run)
    print(f"      ✅ Inserted {inserted} recommendations")
    return inserted


def run_teacher_demand_inference(sb, dry_run: bool = False) -> int:
    print("\n[Teacher Demand Forecast]")
    model, meta, file_meta = load_model(sb, "teacher_demand_forecast")
    if model is None:
        return 0

    feature_cols = meta["feature_columns"]
    rows = fetch_all_rows(
        sb,
        "mv_school_aggregate_features",
        configure_query=lambda q: q.eq("data_mode", DATA_MODE),
    )
    df = pd.DataFrame(rows)
    print(f"      Schools to score: {len(df)}")
    if len(df) == 0:
        return 0

    for col in ["has_electricity", "has_water"]:
        df[col] = df[col].map({True: 1, False: 0, 1: 1, 0: 0}).fillna(0.5)
    for col in feature_cols:
        df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0) if col in df.columns else 0

    X = df[feature_cols].fillna(0)
    scores = np.clip(model.predict(X), 0, 100).round(2)
    shap_values = shap.TreeExplainer(model).shap_values(X)

    expires_at = (datetime.now(timezone.utc) + timedelta(days=30)).isoformat()
    recommendations = []
    for index, row in df.iterrows():
        recommendations.append({
            "model_id": meta["id"],
            "entity_type": "school",
            "entity_id": str(row["school_id"]),
            "score": float(scores[index]),
            "confidence": 0.76,
            "confidence_band_low": float(max(0, scores[index] - 10)),
            "confidence_band_high": float(min(100, scores[index] + 10)),
            "shap_drivers": get_shap_drivers(shap_values[index], feature_cols),
            "data_sufficiency_note": None,
            "completeness_at_inference": 0.85,
            "raw_output": {"predicted_shortage_score": float(scores[index])},
            "status": "pending_review",
            "expires_at": expires_at,
            "data_mode": DATA_MODE,
        })

    if dry_run:
        print(f"      [DRY RUN] Would insert {len(recommendations)} recommendations")
        return len(recommendations)

    inserted = replace_pending_recommendations(sb, meta["id"], recommendations)
    record_drift_and_metrics(sb, meta, file_meta, X, scores, recommendations, dry_run)
    print(f"      ✅ Inserted {inserted} recommendations")
    return inserted


def run_equity_gap_inference(sb, dry_run: bool = False) -> int:
    print("\n[Equity Gap Analyzer]")
    model, meta, file_meta = load_model(sb, "equity_gap_analyzer")
    if model is None:
        return 0

    feature_cols = meta["feature_columns"]
    rows = fetch_all_rows(
        sb,
        "mv_dropout_risk_features",
        configure_query=lambda q: q.eq("data_mode", DATA_MODE),
    )
    df = pd.DataFrame(rows)
    print(f"      Students to score: {len(df)}")
    if len(df) == 0:
        return 0

    gender_map = {"male": 0, "female": 1, "not_specified": 0.5}
    df["gender_encoded"] = df["gender"].map(gender_map).fillna(0.5)
    for col in ["has_electricity", "has_water"]:
        df[col] = df[col].map({True: 1, False: 0, 1: 1, 0: 0}).fillna(0)
    for col in feature_cols:
        df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0) if col in df.columns else 0

    X = df[feature_cols].fillna(0)
    probs = model.predict_proba(X)[:, 1]
    scores = (probs * 100).round(2)
    shap_values = shap.TreeExplainer(model).shap_values(X)

    recommendations = []
    expires_at = (datetime.now(timezone.utc) + timedelta(days=30)).isoformat()
    for i, row in df.iterrows():
        completeness = float(row.get("feature_completeness") or 0.5)
        recommendations.append({
            "model_id": meta["id"],
            "entity_type": "student",
            "entity_id": str(row["student_id"]),
            "score": float(scores[i]),
            "confidence": get_confidence(completeness),
            "confidence_band_low": float(max(0, scores[i] - 12)),
            "confidence_band_high": float(min(100, scores[i] + 12)),
            "shap_drivers": get_shap_drivers(shap_values[i], feature_cols),
            "data_sufficiency_note": get_sufficiency_note(completeness, []),
            "completeness_at_inference": completeness,
            "raw_output": {"probability": float(probs[i])},
            "status": "pending_review",
            "expires_at": expires_at,
            "data_mode": DATA_MODE,
        })

    if dry_run:
        print(f"      [DRY RUN] Would insert {len(recommendations)} recommendations (underserved >= 50: {sum(r['score'] >= 50 for r in recommendations)})")
        return len(recommendations)

    inserted = replace_pending_recommendations(sb, meta["id"], recommendations)
    record_drift_and_metrics(sb, meta, file_meta, X, scores, recommendations, dry_run)
    print(f"      ✅ Inserted {inserted} recommendations (underserved >= 50: {sum(r['score'] >= 50 for r in recommendations)})")
    return inserted


def run_resource_allocation_inference(sb, dry_run: bool = False) -> int:
    print("\n[Resource Allocation]")
    model, meta, file_meta = load_model(sb, "resource_allocation")
    if model is None:
        return 0

    feature_cols = meta["feature_columns"]
    rows = fetch_all_rows(
        sb,
        "mv_school_aggregate_features",
        configure_query=lambda q: q.eq("data_mode", DATA_MODE),
    )
    df = pd.DataFrame(rows)
    if len(df) == 0:
        return 0

    df["total_enrolled"] = pd.to_numeric(df["total_enrolled"], errors="coerce").fillna(0)
    df["textbook_stock_estimate"] = pd.to_numeric(df["textbook_stock_estimate"], errors="coerce").fillna(0)
    df["textbook_per_student"] = np.where(
        df["total_enrolled"] > 0,
        df["textbook_stock_estimate"] / df["total_enrolled"],
        0,
    )
    df["total_teachers"] = pd.to_numeric(df["total_teachers"], errors="coerce").fillna(0)
    df["qualified_teachers"] = pd.to_numeric(df["qualified_teachers"], errors="coerce").fillna(0)
    df["qualified_teachers_ratio"] = np.where(
        df["total_teachers"] > 0,
        df["qualified_teachers"] / df["total_teachers"],
        0,
    )
    for col in ["has_electricity", "has_water", "has_latrine"]:
        df[col] = df[col].map({True: 1, False: 0, 1: 1, 0: 0}).fillna(0)
    for col in feature_cols:
        df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0) if col in df.columns else 0

    X = df[feature_cols].fillna(0)
    preds = model.predict(X)
    scores = np.clip(preds, 0, 100).round(2)
    shap_values = shap.TreeExplainer(model).shap_values(X)

    recommendations = []
    expires_at = (datetime.now(timezone.utc) + timedelta(days=30)).isoformat()
    for i, row in df.iterrows():
        recommendations.append({
            "model_id": meta["id"],
            "entity_type": "school",
            "entity_id": str(row["school_id"]),
            "score": float(scores[i]),
            "confidence": 0.78,
            "confidence_band_low": float(max(0, scores[i] - 8)),
            "confidence_band_high": float(min(100, scores[i] + 8)),
            "shap_drivers": get_shap_drivers(shap_values[i], feature_cols),
            "data_sufficiency_note": None,
            "completeness_at_inference": 0.85,
            "raw_output": {"priority_score": float(scores[i])},
            "status": "pending_review",
            "expires_at": expires_at,
            "data_mode": DATA_MODE,
        })

    if dry_run:
        print(f"      [DRY RUN] Would insert {len(recommendations)} recommendations")
        return len(recommendations)

    inserted = replace_pending_recommendations(sb, meta["id"], recommendations)
    record_drift_and_metrics(sb, meta, file_meta, X, scores, recommendations, dry_run)
    print(f"      ✅ Inserted {inserted} recommendations (high priority >= 60: {sum(r['score'] >= 60 for r in recommendations)})")
    return inserted


def main() -> None:
    parser = argparse.ArgumentParser(description="Education Platform Inference Pipeline")
    parser.add_argument(
        "--model",
        type=str,
        default="all",
        choices=[
            "all",
            "dropout_indicator",
            "school_performance",
            "equity_gap_analyzer",
            "resource_allocation",
            "teacher_demand_forecast",
        ],
    )
    parser.add_argument("--dry-run", action="store_true", help="Run without writing to database")
    args = parser.parse_args()

    print("=" * 55)
    print("Education Platform - Inference Pipeline")
    print(f"Mode: {'DRY RUN' if args.dry_run else 'LIVE'} | Data: {DATA_MODE.upper()}")
    print("=" * 55)

    sb = create_client(SUPABASE_URL, SUPABASE_KEY)
    runners = {
        "dropout_indicator": run_dropout_inference,
        "school_performance": run_school_performance_inference,
        "teacher_demand_forecast": run_teacher_demand_inference,
        "equity_gap_analyzer": run_equity_gap_inference,
        "resource_allocation": run_resource_allocation_inference,
    }

    total = 0
    if args.model == "all":
        for runner in runners.values():
            total += runner(sb, dry_run=args.dry_run)
    else:
        total = runners[args.model](sb, dry_run=args.dry_run)

    print(f"\n{'=' * 55}")
    print(f"✅ Inference complete. Total recommendations: {total}")


if __name__ == "__main__":
    main()

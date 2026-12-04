"""
Education Platform - Inference Pipeline
===================================
Loads trained model artifacts, runs predictions on feature views,
writes results to ai_recommendations table with SHAP explanations.

Usage:
  python ml/notebooks/run_inference.py
  python ml/notebooks/run_inference.py --model dropout_indicator
  python ml/notebooks/run_inference.py --dry-run

The pipeline:
  1. Loads active model from model_registry
  2. Pulls features from materialized views
  3. Runs predictions + SHAP explanations
  4. Writes to ai_recommendations with confidence bands
  5. Logs data sufficiency notes for low-quality inputs
"""

import os
import json
import joblib
import argparse
from datetime import date, datetime, timedelta
from pathlib import Path
from dotenv import load_dotenv

import numpy as np
import pandas as pd
import shap
from supabase import create_client
from db_utils import fetch_all_rows

load_dotenv(dotenv_path=Path(__file__).parent.parent.parent / ".env.local")

SUPABASE_URL = os.environ["NEXT_PUBLIC_SUPABASE_URL"]
SUPABASE_KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
DATA_MODE    = "demo"
ARTIFACT_DIR = Path(__file__).parent.parent / "artifacts"

# ── Confidence thresholds ─────────────────────────────────────
# Score 0-100 output for all models
CONFIDENCE_THRESHOLDS = {
    "high":   0.80,   # feature_completeness >= 0.80
    "medium": 0.50,   # feature_completeness >= 0.50
    "low":    0.30,   # feature_completeness >= 0.30
    # below 0.30 = insufficient data
}

BATCH_SIZE = 200  # Insert recommendations in batches


def get_confidence(completeness: float) -> float:
    """Map feature completeness to confidence score 0-1."""
    if completeness >= CONFIDENCE_THRESHOLDS["high"]:
        return round(0.75 + (completeness - 0.80) * 1.25, 3)
    elif completeness >= CONFIDENCE_THRESHOLDS["medium"]:
        return round(0.50 + (completeness - 0.50) * 1.0, 3)
    elif completeness >= CONFIDENCE_THRESHOLDS["low"]:
        return round(0.25 + (completeness - 0.30) * 0.83, 3)
    else:
        return 0.15


def get_sufficiency_note(completeness: float, missing_features: list[str]) -> str | None:
    """Human-readable explanation of data gaps per plan §4.5."""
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
    for i, (name, val) in enumerate(zip(feature_names, shap_vals)):
        drivers.append({
            "feature": name,
            "value": round(float(val), 4),
            "impact": "positive" if val > 0 else "negative",
            "display_label": name.replace("_", " ").title(),
        })
    # Sort by absolute impact
    drivers.sort(key=lambda x: abs(x["value"]), reverse=True)
    return drivers[:top_n]


def load_model(sb, model_name: str):
    """Load active model from registry and return model + metadata."""
    result = sb.table("model_registry") \
        .select("*") \
        .eq("model_name", model_name) \
        .eq("is_active", True) \
        .eq("data_mode", DATA_MODE) \
        .limit(1) \
        .execute()

    if not result.data:
        print(f"      ⚠️  No active model found for '{model_name}' - skipping")
        return None, None

    meta = result.data[0]
    registered_artifact_path = meta.get("artifact_path")
    if not registered_artifact_path:
        print(f"      ⚠️  No artifact path registered for '{model_name}' - skipping")
        return None, None

    artifact_path = Path(registered_artifact_path)

    if not artifact_path.exists():
        print(f"      ⚠️  Artifact not found: {artifact_path} - skipping")
        return None, None

    model = joblib.load(artifact_path)
    return model, meta


def run_dropout_inference(sb, dry_run: bool = False):
    """Run Dropout Indicator inference on all enrolled students."""
    print("\n[Dropout Indicator]")

    model, meta = load_model(sb, "dropout_indicator")
    if model is None:
        return 0

    feature_cols = meta["feature_columns"]

    # Pull features (paginated beyond PostgREST 1000-row default)
    rows = fetch_all_rows(
        sb,
        "mv_dropout_risk_features",
        configure_query=lambda q: q.eq("data_mode", DATA_MODE),
    )
    df = pd.DataFrame(rows)
    print(f"      Students to score: {len(df)}")

    if len(df) == 0:
        print("      No features available - skipping")
        return 0

    # Engineer features
    gender_map = {"male": 0, "female": 1, "not_specified": 0.5}
    df["gender_encoded"] = df["gender"].map(gender_map).fillna(0.5)
    for col in ["has_electricity", "has_water"]:
        df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0.5)

    for col in feature_cols:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0)
        else:
            df[col] = 0

    X = df[feature_cols].fillna(0)

    # Predict
    probs    = model.predict_proba(X)[:, 1]
    scores   = (probs * 100).round(2)

    # SHAP
    explainer   = shap.TreeExplainer(model)
    shap_values = explainer.shap_values(X)

    # Build recommendations
    recommendations = []
    expires_at = (datetime.utcnow() + timedelta(days=7)).isoformat()

    for i, row in df.iterrows():
        completeness = float(row.get("feature_completeness") or 0.5)
        missing = [c for c in ["attendance_rate_90d", "avg_score_current_term", "distance_to_school_km"]
                   if pd.isna(row.get(c))]

        recommendations.append({
            "model_id":                 meta["id"],
            "entity_type":              "student",
            "entity_id":                str(row["student_id"]),
            "score":                    float(scores[i]),
            "confidence":               get_confidence(completeness),
            "confidence_band_low":      float(max(0, scores[i] - 15)),
            "confidence_band_high":     float(min(100, scores[i] + 15)),
            "shap_drivers":             get_shap_drivers(shap_values[i], feature_cols),
            "data_sufficiency_note":    get_sufficiency_note(completeness, missing),
            "completeness_at_inference": completeness,
            "raw_output":               {"probability": float(probs[i])},
            "status":                   "pending_review",
            "expires_at":               expires_at,
            "data_mode":                DATA_MODE,
        })

    if dry_run:
        print(f"      [DRY RUN] Would insert {len(recommendations)} recommendations")
        high_risk = [r for r in recommendations if r["score"] >= 70]
        print(f"      High risk students (score ≥ 70): {len(high_risk)}")
        return len(recommendations)

    # Clear old pending recommendations for this model
    sb.table("ai_recommendations") \
        .delete() \
        .eq("model_id", meta["id"]) \
        .eq("status", "pending_review") \
        .execute()

    # Insert in batches
    inserted = 0
    for i in range(0, len(recommendations), BATCH_SIZE):
        batch = recommendations[i:i + BATCH_SIZE]
        sb.table("ai_recommendations").insert(batch).execute()
        inserted += len(batch)

    high_risk = len([r for r in recommendations if r["score"] >= 70])
    print(f"      ✅ Inserted {inserted} recommendations")
    print(f"      High risk students (score ≥ 70): {high_risk}")
    return inserted


def run_school_performance_inference(sb, dry_run: bool = False):
    """Run School Performance Forecast on all active schools."""
    print("\n[School Performance Forecast]")

    model, meta = load_model(sb, "school_performance")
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

    for col in ["has_electricity", "has_water", "has_latrine"]:
        df[col] = df[col].map({True: 1, False: 0, None: 0.5}).fillna(0.5)
    for col in feature_cols:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0)
        else:
            df[col] = 0

    X = df[feature_cols].fillna(0)
    preds  = model.predict(X)
    scores = (np.clip(preds, 0, 1) * 100).round(2)

    explainer   = shap.TreeExplainer(model)
    shap_values = explainer.shap_values(X)

    recommendations = []
    expires_at = (datetime.utcnow() + timedelta(days=30)).isoformat()

    for i, row in df.iterrows():
        recommendations.append({
            "model_id":                 meta["id"],
            "entity_type":              "school",
            "entity_id":                str(row["school_id"]),
            "score":                    float(scores[i]),
            "confidence":               0.70,
            "confidence_band_low":      float(max(0, scores[i] - 10)),
            "confidence_band_high":     float(min(100, scores[i] + 10)),
            "shap_drivers":             get_shap_drivers(shap_values[i], feature_cols),
            "data_sufficiency_note":    None,
            "completeness_at_inference": 0.75,
            "raw_output":               {"predicted_pass_rate": float(preds[i])},
            "status":                   "pending_review",
            "expires_at":               expires_at,
            "data_mode":                DATA_MODE,
        })

    if dry_run:
        print(f"      [DRY RUN] Would insert {len(recommendations)} recommendations")
        return len(recommendations)

    sb.table("ai_recommendations") \
        .delete() \
        .eq("model_id", meta["id"]) \
        .eq("status", "pending_review") \
        .execute()

    for i in range(0, len(recommendations), BATCH_SIZE):
        sb.table("ai_recommendations").insert(recommendations[i:i + BATCH_SIZE]).execute()

    print(f"      ✅ Inserted {len(recommendations)} recommendations")
    return len(recommendations)


def run_teacher_demand_inference(sb, dry_run: bool = False):
    """Run Teacher Demand Forecast on all active schools."""
    print("\n[Teacher Demand Forecast]")

    model, meta = load_model(sb, "teacher_demand_forecast")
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

    for col in ["has_electricity", "has_water"]:
        df[col] = df[col].map({True: 1, False: 0, None: 0.5}).fillna(0.5)
    for col in feature_cols:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0)
        else:
            df[col] = 0

    X = df[feature_cols].fillna(0)
    scores = np.clip(model.predict(X), 0, 100).round(2)
    shap_values = shap.TreeExplainer(model).shap_values(X)

    expires_at = (datetime.utcnow() + timedelta(days=30)).isoformat()
    recommendations = []
    for index, row in df.iterrows():
        recommendations.append({
            "model_id": meta["id"],
            "entity_type": "school",
            "entity_id": str(row["school_id"]),
            "score": float(scores[index]),
            "confidence": 0.70,
            "confidence_band_low": float(max(0, scores[index] - 10)),
            "confidence_band_high": float(min(100, scores[index] + 10)),
            "shap_drivers": get_shap_drivers(shap_values[index], feature_cols),
            "data_sufficiency_note": None,
            "completeness_at_inference": 0.75,
            "raw_output": {"predicted_shortage_score": float(scores[index])},
            "status": "pending_review",
            "expires_at": expires_at,
            "data_mode": DATA_MODE,
        })

    if dry_run:
        print(f"      [DRY RUN] Would insert {len(recommendations)} recommendations")
        print(f"      High shortage schools (score >= 60): {sum(r['score'] >= 60 for r in recommendations)}")
        return len(recommendations)

    sb.table("ai_recommendations") \
        .delete() \
        .eq("model_id", meta["id"]) \
        .eq("status", "pending_review") \
        .execute()

    for index in range(0, len(recommendations), BATCH_SIZE):
        sb.table("ai_recommendations").insert(recommendations[index:index + BATCH_SIZE]).execute()

    print(f"      ✅ Inserted {len(recommendations)} recommendations")
    return len(recommendations)


def run_equity_gap_inference(sb, dry_run: bool = False):
    """Run Equity Gap Analyzer on all enrolled students."""
    print("\n[Equity Gap Analyzer]")

    model, meta = load_model(sb, "equity_gap_analyzer")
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

    gender_map = {"male": 0, "female": 1, "not_specified": 0.5}
    df["gender_encoded"] = df["gender"].map(gender_map).fillna(0.5)
    for col in ["has_electricity", "has_water"]:
        df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0)

    for col in feature_cols:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0)
        else:
            df[col] = 0

    X = df[feature_cols].fillna(0)
    probs  = model.predict_proba(X)[:, 1]
    scores = (probs * 100).round(2)

    explainer   = shap.TreeExplainer(model)
    shap_values = explainer.shap_values(X)

    recommendations = []
    expires_at = (datetime.utcnow() + timedelta(days=30)).isoformat()

    for i, row in df.iterrows():
        completeness = float(row.get("feature_completeness") or 0.5)
        recommendations.append({
            "model_id":                 meta["id"],
            "entity_type":              "student",
            "entity_id":                str(row["student_id"]),
            "score":                    float(scores[i]),
            "confidence":               get_confidence(completeness),
            "confidence_band_low":      float(max(0, scores[i] - 12)),
            "confidence_band_high":     float(min(100, scores[i] + 12)),
            "shap_drivers":             get_shap_drivers(shap_values[i], feature_cols),
            "data_sufficiency_note":    get_sufficiency_note(completeness, []),
            "completeness_at_inference": completeness,
            "raw_output":               {"probability": float(probs[i])},
            "status":                   "pending_review",
            "expires_at":               expires_at,
            "data_mode":                DATA_MODE,
        })

    if dry_run:
        print(f"      [DRY RUN] Would insert {len(recommendations)} recommendations")
        underserved = len([r for r in recommendations if r["score"] >= 50])
        print(f"      Underserved students (score ≥ 50): {underserved}")
        return len(recommendations)

    sb.table("ai_recommendations") \
        .delete() \
        .eq("model_id", meta["id"]) \
        .eq("status", "pending_review") \
        .execute()

    for i in range(0, len(recommendations), BATCH_SIZE):
        sb.table("ai_recommendations").insert(recommendations[i:i + BATCH_SIZE]).execute()

    underserved = len([r for r in recommendations if r["score"] >= 50])
    print(f"      ✅ Inserted {len(recommendations)} recommendations")
    print(f"      Underserved students (score ≥ 50): {underserved}")
    return len(recommendations)


def run_resource_allocation_inference(sb, dry_run: bool = False):
    """Run Resource Allocation scoring on all schools."""
    print("\n[Resource Allocation]")

    model, meta = load_model(sb, "resource_allocation")
    if model is None:
        return 0

    feature_cols = meta["feature_columns"]

    rows = fetch_all_rows(
        sb,
        "mv_school_aggregate_features",
        configure_query=lambda q: q.eq("data_mode", DATA_MODE),
    )
    df = pd.DataFrame(rows)

    # Compute derived features
    df["total_enrolled"]      = pd.to_numeric(df["total_enrolled"], errors="coerce").fillna(0)
    df["textbook_stock_estimate"] = pd.to_numeric(df["textbook_stock_estimate"], errors="coerce").fillna(0)
    df["textbook_per_student"] = np.where(
        df["total_enrolled"] > 0,
        df["textbook_stock_estimate"] / df["total_enrolled"],
        0
    )
    df["qualified_teachers_ratio"] = np.where(
        pd.to_numeric(df["total_teachers"], errors="coerce").fillna(0) > 0,
        pd.to_numeric(df["qualified_teachers"], errors="coerce").fillna(0) /
        pd.to_numeric(df["total_teachers"], errors="coerce").fillna(1),
        0
    )
    for col in ["has_electricity", "has_water", "has_latrine"]:
        df[col] = df[col].map({True: 1, False: 0, None: 0}).fillna(0)

    for col in feature_cols:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0)
        else:
            df[col] = 0

    X = df[feature_cols].fillna(0)
    preds  = model.predict(X)
    scores = np.clip(preds, 0, 100).round(2)

    explainer   = shap.TreeExplainer(model)
    shap_values = explainer.shap_values(X)

    recommendations = []
    expires_at = (datetime.utcnow() + timedelta(days=30)).isoformat()

    for i, row in df.iterrows():
        recommendations.append({
            "model_id":                 meta["id"],
            "entity_type":              "school",
            "entity_id":                str(row["school_id"]),
            "score":                    float(scores[i]),
            "confidence":               0.75,
            "confidence_band_low":      float(max(0, scores[i] - 8)),
            "confidence_band_high":     float(min(100, scores[i] + 8)),
            "shap_drivers":             get_shap_drivers(shap_values[i], feature_cols),
            "data_sufficiency_note":    None,
            "completeness_at_inference": 0.80,
            "raw_output":               {"priority_score": float(scores[i])},
            "status":                   "pending_review",
            "expires_at":               expires_at,
            "data_mode":                DATA_MODE,
        })

    if dry_run:
        print(f"      [DRY RUN] Would insert {len(recommendations)} recommendations")
        return len(recommendations)

    sb.table("ai_recommendations") \
        .delete() \
        .eq("model_id", meta["id"]) \
        .eq("status", "pending_review") \
        .execute()

    for i in range(0, len(recommendations), BATCH_SIZE):
        sb.table("ai_recommendations").insert(recommendations[i:i + BATCH_SIZE]).execute()

    high_priority = len([r for r in recommendations if r["score"] >= 60])
    print(f"      ✅ Inserted {len(recommendations)} recommendations")
    print(f"      High priority schools (score ≥ 60): {high_priority}")
    return len(recommendations)


# ── Main ──────────────────────────────────────────────────────
def main():
    parser = argparse.ArgumentParser(description="Education Platform Inference Pipeline")
    parser.add_argument("--model", type=str, default="all",
                        choices=["all", "dropout_indicator", "school_performance",
                                 "equity_gap_analyzer", "resource_allocation",
                                 "teacher_demand_forecast"],
                        help="Which model to run inference for")
    parser.add_argument("--dry-run", action="store_true",
                        help="Run without writing to database")
    args = parser.parse_args()

    print("=" * 55)
    print("Education Platform - Inference Pipeline")
    print(f"Mode: {'DRY RUN' if args.dry_run else 'LIVE'} | Data: {DATA_MODE.upper()}")
    print("=" * 55)

    sb = create_client(SUPABASE_URL, SUPABASE_KEY)

    runners = {
        "dropout_indicator":    run_dropout_inference,
        "school_performance":   run_school_performance_inference,
        "teacher_demand_forecast": run_teacher_demand_inference,
        "equity_gap_analyzer":  run_equity_gap_inference,
        "resource_allocation":  run_resource_allocation_inference,
    }

    total = 0
    if args.model == "all":
        for name, runner in runners.items():
            count = runner(sb, dry_run=args.dry_run)
            total += count
    else:
        runner = runners.get(args.model)
        if runner:
            total = runner(sb, dry_run=args.dry_run)

    print(f"\n{'=' * 55}")
    print(f"✅ Inference complete. Total recommendations: {total}")
    if not args.dry_run:
        print(f"   All written to ai_recommendations table.")
        print(f"   Status: pending_review - awaiting human decision.")


if __name__ == "__main__":
    main()
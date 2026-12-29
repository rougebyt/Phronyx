"""
Education Platform - Offline Inference Pipeline
===============================================
Scores feature views with the registered artifacts, writes ai_recommendations,
and appends drift (PSI) and runtime metrics.

Usage:
  python ml/notebooks/run_inference.py
  python ml/notebooks/run_inference.py --model dropout_indicator
  python ml/notebooks/run_inference.py --dry-run
"""

import argparse
import json
from datetime import datetime, timedelta, timezone

import joblib
import numpy as np
import pandas as pd

from db_utils import MODEL_VERSION, compute_psi, connect, data_mode, fetch_all_rows, load_frame, resolve_artifact
from features import impute, label, risk_index, rule_contributions, school_features, student_features

BATCH_SIZE = 200
REVIEW_COOLDOWN_DAYS = 30
MODELS = {
    "dropout_indicator": ("student", 7),
    "school_performance": ("school", 30),
    "equity_gap_analyzer": ("student", 30),
    "resource_allocation": ("school", 30),
    "teacher_demand_forecast": ("school", 30),
}
TEACHER_STEPS = list(range(0, 21))
TEXTBOOK_STEPS = list(range(0, 501, 25))
ATTENDANCE_GAIN = 0.10


def get_confidence(completeness: float) -> float:
    return round(float(np.clip(0.15 + 0.85 * completeness, 0.15, 1.0)), 3)


def get_sufficiency_note(completeness: float, missing: list[str]) -> str | None:
    if completeness >= 0.8 or not missing:
        return None
    names = ", ".join(label(m).lower() for m in missing[:3])
    return f"Limited data ({round(completeness * 100)}% complete). Missing: {names}."


def get_drivers(values, features: list[str], top_n: int = 5) -> list[dict]:
    drivers = [
        {
            "feature": f,
            "value": round(float(v), 4),
            "impact": "positive" if v > 0 else "negative",
            "display_label": label(f),
        }
        for f, v in zip(features, values)
        if abs(float(v)) > 1e-6
    ]
    drivers.sort(key=lambda d: abs(d["value"]), reverse=True)
    return drivers[:top_n]


def load_model(sb, name: str, mode: str):
    rows = (
        sb.table("model_registry").select("*").eq("model_name", name).eq("is_active", True)
        .eq("data_mode", mode).order("created_at", desc=True).limit(1).execute().data
    )
    if not rows:
        print(f"  No active model for {name}; skipping")
        return None
    meta = rows[0]
    if meta["model_version"] != MODEL_VERSION:
        print(f"  {name} v{meta['model_version']} is outdated; rerun training first")
        return None
    path = resolve_artifact(meta.get("artifact_path") or "")
    meta_path = path.with_name(path.stem + "_meta.json")
    if not path.is_file() or not meta_path.is_file():
        print(f"  Artifact missing for {name}: {path}")
        return None
    return joblib.load(path), meta, json.loads(meta_path.read_text())


def score_frame(name, model, file_meta, raw: pd.DataFrame):
    """Return (scores 0-100, per-feature contributions, extra raw outputs)."""
    if name == "dropout_indicator":
        X = impute(raw, file_meta["imputation"])
        probs = model.predict_proba(X)[:, 1]
        import xgboost as xgb

        matrix = xgb.DMatrix(X)
        contrib = np.mean([
            c.estimator.get_booster().predict(matrix, pred_contribs=True)[:, :-1]
            for c in model.calibrated_classifiers_
        ], axis=0)
        return risk_index(probs, file_meta["threshold"]), contrib, [{"probability": round(float(p), 4)} for p in probs]
    if name == "school_performance":
        X = impute(raw, file_meta["imputation"])
        preds = model.predict(X)
        return preds * 100, model.contributions(X) * 100, [{"predicted_pass_rate": round(float(p), 4)} for p in preds]
    contrib = rule_contributions(raw, model["rules"])
    scores = contrib.sum(axis=1).clip(0, 100).to_numpy()
    return scores, contrib.to_numpy(), [{"index": round(float(s), 2)} for s in scores]


def predict_scores(name, model, file_meta, raw):
    if name == "school_performance":
        return model.predict(impute(raw, file_meta["imputation"])) * 100
    return rule_contributions(raw, model["rules"]).sum(axis=1).clip(0, 100).to_numpy()


def sensitivity_curves(name, model, file_meta, df: pd.DataFrame, raw: pd.DataFrame) -> list[dict]:
    """Precompute how each school's score responds to the policy simulator's interventions."""
    base = predict_scores(name, model, file_meta, raw)

    def delta(**changes):
        alt = raw.copy()
        for col, value in changes.items():
            alt[col] = value
        return predict_scores(name, model, file_meta, alt) - base

    enrolled = df["total_enrolled"].astype(float)
    teachers = df["total_teachers"].astype(float)
    qualified = df["qualified_teachers"].astype(float)
    stock = pd.to_numeric(df["textbook_stock_estimate"], errors="coerce").fillna(0).clip(lower=0)

    teacher_curve = []
    for n in TEACHER_STEPS:
        total = teachers + n
        changes = {"student_teacher_ratio": (enrolled / total.where(total > 0)).where(total > 0, raw["student_teacher_ratio"])}
        if "qualified_teachers_ratio" in raw.columns:
            share = (qualified + n) / total.where(total > 0)
            changes["qualified_teachers_ratio"] = share.where(total > 0, raw["qualified_teachers_ratio"])
        teacher_curve.append(delta(**changes))

    book_curve = [
        delta(textbook_per_student=((stock + n) / enrolled.where(enrolled > 0)) if n else raw["textbook_per_student"])
        for n in TEXTBOOK_STEPS
    ]
    attendance = raw["school_attendance_rate_30d"]
    raised = np.maximum(attendance, np.minimum(attendance + ATTENDANCE_GAIN, 0.98))
    att_delta = delta(school_attendance_rate_30d=raised)
    elec_delta = delta(has_electricity=1.0)
    water_delta = delta(has_water=1.0)

    r = lambda v: round(float(v), 2)
    return [
        {
            "teachers": [[n, r(c[i])] for n, c in zip(TEACHER_STEPS, teacher_curve)],
            "textbooks": [[n, r(c[i])] for n, c in zip(TEXTBOOK_STEPS, book_curve)],
            "attendance": r(att_delta[i]),
            "electricity": r(elec_delta[i]),
            "water": r(water_delta[i]),
        }
        for i in range(len(df))
    ]


def recently_reviewed(sb, model_ids: list[str], mode: str) -> set[str]:
    since = (datetime.now(timezone.utc) - timedelta(days=REVIEW_COOLDOWN_DAYS)).isoformat()
    logs = fetch_all_rows(
        sb, "ai_decision_logs", "id,ai_recommendations!inner(entity_id,model_id,data_mode)",
        lambda q: q.gte("decided_at", since).in_("ai_recommendations.model_id", model_ids)
        .eq("ai_recommendations.data_mode", mode),
    )
    return {log["ai_recommendations"]["entity_id"] for log in logs}


def record_drift_and_metrics(sb, meta, file_meta, raw, scores, completeness, mode):
    now = datetime.now(timezone.utc).isoformat()
    drift = []
    for col, stats in file_meta.get("feature_baseline", {}).items():
        series = raw[col].dropna() if col in raw.columns else pd.Series(dtype=float)
        if series.empty:
            continue
        psi = compute_psi(stats, series)
        drift.append({
            "model_id": meta["id"],
            "detected_at": now,
            "metric_name": f"{col} (PSI)",
            "baseline_value": round(float(stats.get("mean", 0.0)), 4),
            "observed_value": round(float(series.mean()), 4),
            "drift_score": psi,
            "severity": "high" if psi > 0.25 else "medium" if psi > 0.1 else "low",
            "details": {"metric": "psi", "feature": col, "sample_size": int(len(series))},
            "data_mode": mode,
        })
    drift.sort(key=lambda d: d["drift_score"], reverse=True)
    if drift:
        sb.table("model_drift_logs").insert(drift[:3]).execute()

    review = scores < 70 if meta["model_name"] == "school_performance" else scores >= 50
    values = {
        "mean_prediction_score": float(np.mean(scores)),
        "review_share": float(np.mean(review)),
        "avg_feature_completeness": float(np.mean(completeness)),
    }
    sb.table("model_metrics").insert([
        {"model_id": meta["id"], "metric_name": k, "metric_value": round(v, 4), "measured_at": now, "data_mode": mode}
        for k, v in values.items()
    ]).execute()


def run_model(sb, name: str, mode: str, dry_run: bool, cache: dict) -> int:
    print(f"\n[{name}]")
    loaded = load_model(sb, name, mode)
    if loaded is None:
        return 0
    model, meta, file_meta = loaded
    entity, ttl = MODELS[name]
    view = "mv_dropout_risk_features" if entity == "student" else "mv_school_aggregate_features"
    if view not in cache:
        cache[view] = load_frame(sb, view, mode)
    df = cache[view]
    if df.empty:
        return 0

    features = meta["feature_columns"]
    raw = (student_features(df) if entity == "student" else school_features(df))[features]
    completeness = raw.notna().mean(axis=1).to_numpy()
    scores, contrib, extras = score_frame(name, model, file_meta, raw)
    scores = np.round(np.clip(scores, 0, 100), 2)

    if name in {"school_performance", "resource_allocation"}:
        for extra, curves in zip(extras, sensitivity_curves(name, model, file_meta, df, raw)):
            extra["sensitivity"] = curves

    # Uncertainty widens with model error and missing inputs.
    metrics = meta.get("metrics") or {}
    base_width = metrics.get("mae", 0) * 100 if name == "school_performance" else 5.0 if name == "dropout_indicator" else 0.0
    widths = base_width + (1 - completeness) * 20

    model_ids = [m["id"] for m in sb.table("model_registry").select("id").eq("model_name", name).eq("data_mode", mode).execute().data]
    skip = recently_reviewed(sb, model_ids, mode)
    expires_at = None if mode == "demo" else (datetime.now(timezone.utc) + timedelta(days=ttl)).isoformat()
    missing_mask = raw.isna().to_numpy()

    rows = []
    for i in range(len(df)):
        entity_id = str(df.iloc[i][f"{entity}_id"])
        if entity_id in skip:
            continue
        missing = [f for f, m in zip(features, missing_mask[i]) if m]
        width = float(widths[i])
        rows.append({
            "model_id": meta["id"],
            "entity_type": entity,
            "entity_id": entity_id,
            "school_id": str(df.iloc[i]["school_id"]),
            "score": float(scores[i]),
            "confidence": get_confidence(completeness[i]),
            "confidence_band_low": round(max(0.0, float(scores[i]) - width), 2) if width > 0 else None,
            "confidence_band_high": round(min(100.0, float(scores[i]) + width), 2) if width > 0 else None,
            "shap_drivers": get_drivers(contrib[i], features),
            "data_sufficiency_note": get_sufficiency_note(completeness[i], missing),
            "completeness_at_inference": round(float(completeness[i]), 3),
            "raw_output": extras[i],
            "status": "pending_review",
            "expires_at": expires_at,
            "data_mode": mode,
        })

    print(f"  Scored {len(df)}; {len(df) - len(rows)} skipped after a recent review; mean score {scores.mean():.1f}")
    if dry_run:
        return len(rows)

    sb.table("ai_recommendations").delete().in_("model_id", model_ids).eq("status", "pending_review").eq("data_mode", mode).execute()
    for start in range(0, len(rows), BATCH_SIZE):
        sb.table("ai_recommendations").insert(rows[start:start + BATCH_SIZE]).execute()
    record_drift_and_metrics(sb, meta, file_meta, raw, scores, completeness, mode)
    return len(rows)


def main() -> None:
    parser = argparse.ArgumentParser(description="Education Platform offline inference")
    parser.add_argument("--model", default="all", choices=["all", *MODELS])
    parser.add_argument("--dry-run", action="store_true", help="Run without writing to the database")
    args = parser.parse_args()

    sb = connect()
    mode = data_mode()
    print(f"Inference: {'dry run' if args.dry_run else 'write'} | data mode {mode}")
    if not args.dry_run:
        expired = sb.rpc("expire_recommendations", {}).execute().data
        print(f"Expired {expired} stale recommendations")

    cache: dict = {}
    names = list(MODELS) if args.model == "all" else [args.model]
    total = sum(run_model(sb, n, mode, args.dry_run, cache) for n in names)
    print(f"\nDone. {total} recommendations.")


if __name__ == "__main__":
    main()

"""Shared Supabase query and drift-baseline helpers for training and inference."""

import json
import os
from datetime import date
from pathlib import Path
from typing import Callable

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
ARTIFACT_DIR = ROOT / "ml" / "artifacts"
MODEL_VERSION = "2.0.0"

ORDER_COLUMNS = {
    "mv_school_aggregate_features": "school_id",
    "mv_dropout_risk_features": "student_id",
    "student_feature_base": "student_id",
}


def connect():
    from dotenv import load_dotenv
    from supabase import create_client

    load_dotenv(dotenv_path=ROOT / ".env.local")
    url = os.environ.get("NEXT_PUBLIC_SUPABASE_URL")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key:
        raise SystemExit("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY")
    return create_client(url, key)


def resolve_artifact(path: str) -> Path:
    """Resolve a repo-relative artifact path, falling back to the local artifacts folder."""
    candidate = Path(path)
    resolved = candidate if candidate.is_absolute() else ROOT / candidate
    return resolved if resolved.exists() else ARTIFACT_DIR / candidate.name


def data_mode() -> str:
    mode = os.environ.get("ML_DATA_MODE", "demo")
    if mode not in {"demo", "operational"}:
        raise SystemExit("ML_DATA_MODE must be 'demo' or 'operational'")
    return mode


def fetch_all_rows(
    sb,
    table: str,
    columns: str = "*",
    configure_query: Callable | None = None,
    page_size: int = 1000,
) -> list[dict]:
    """Fetch all matching rows from Supabase PostgREST by paginating in a stable order."""
    order_by = ORDER_COLUMNS.get(table, "id")
    if columns != "*" and order_by not in [c.strip() for c in columns.split(",")]:
        columns = f"{order_by},{columns}"
    rows: list[dict] = []
    offset = 0
    while True:
        query = sb.table(table).select(columns)
        if configure_query is not None:
            query = configure_query(query)
        batch = query.order(order_by).range(offset, offset + page_size - 1).execute().data or []
        rows.extend(batch)
        if len(batch) < page_size:
            break
        offset += page_size
    return rows


def load_frame(sb, table: str, mode: str, columns: str = "*") -> pd.DataFrame:
    return pd.DataFrame(fetch_all_rows(sb, table, columns, lambda q: q.eq("data_mode", mode)))


def _bucket_counts(series: pd.Series, edges: list[float]) -> np.ndarray:
    bounds = [-np.inf, *edges, np.inf]
    counts, _ = np.histogram(series, bins=bounds)
    return counts / max(counts.sum(), 1)


def compute_feature_baseline(df: pd.DataFrame, feature_columns: list[str]) -> dict[str, dict]:
    """Compute per-feature summary stats and bin proportions for drift checks."""
    baseline: dict[str, dict] = {}
    for col in feature_columns:
        series = pd.to_numeric(df[col], errors="coerce").dropna()
        if len(series) == 0:
            continue
        values = np.unique(series)
        if len(values) <= 6:
            # Low-cardinality features (including booleans) get one bin per observed value.
            cuts = (values[:-1] + values[1:]) / 2 if len(values) > 1 else np.array([values[0] - 0.5, values[0] + 0.5])
        else:
            cuts = np.unique(np.quantile(series, [0.2, 0.4, 0.6, 0.8]))
            cuts = cuts[cuts > values[0]]
        cuts = [float(c) for c in cuts]
        baseline[col] = {
            "mean": round(float(series.mean()), 6),
            "std": round(float(series.std(ddof=0)), 6),
            "cuts": cuts,
            "proportions": [round(float(p), 6) for p in _bucket_counts(series, cuts)],
        }
    return baseline


def compute_psi(baseline_entry: dict, observed_series: pd.Series) -> float:
    """Calculate Population Stability Index (PSI) between training baseline and observed values."""
    cuts = baseline_entry.get("cuts")
    expected = np.array(baseline_entry.get("proportions", []), dtype=float)
    series = pd.to_numeric(observed_series, errors="coerce").dropna()
    if not cuts or len(expected) != len(cuts) + 1 or len(series) == 0:
        return 0.0

    actual = _bucket_counts(series, cuts)
    eps = 1e-4
    exp_safe = np.clip(expected, eps, 1.0)
    act_safe = np.clip(actual, eps, 1.0)
    psi = float(np.sum((act_safe - exp_safe) * np.log(act_safe / exp_safe)))
    return round(max(0.0, psi), 4)


def register_model(sb, *, name, description, algorithm, target, features, X, model, metrics, extra=None):
    """Persist an artifact plus metadata and register it in model_registry."""
    import joblib

    mode = data_mode()
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    stem = f"{name}_{mode}_v{MODEL_VERSION.replace('.', '_')}"
    model_path = ARTIFACT_DIR / f"{stem}.joblib"
    joblib.dump(model, model_path)

    source = "synthetic" if mode == "demo" else os.environ.get("ML_TRAINING_SOURCE", "proxy")
    meta = {
        "model_name": name,
        "model_version": MODEL_VERSION,
        "algorithm": algorithm,
        "data_mode": mode,
        "training_source": source,
        "training_date": date.today().isoformat(),
        "training_rows": len(X),
        "feature_columns": features,
        "target_variable": target,
        "metrics": metrics,
        "feature_baseline": compute_feature_baseline(X, features),
        **(extra or {}),
    }
    (ARTIFACT_DIR / f"{stem}_meta.json").write_text(json.dumps(meta, indent=2))

    sb.table("model_registry").upsert({
        "model_name": name,
        "model_version": MODEL_VERSION,
        "description": description,
        "training_source": source,
        "data_mode": mode,
        "feature_columns": features,
        "target_variable": target,
        "algorithm": algorithm,
        "training_rows": len(X),
        "training_date": date.today().isoformat(),
        "accuracy_score": metrics.get("accuracy"),
        "f1_score": metrics.get("f1_score"),
        "roc_auc": metrics.get("roc_auc"),
        "metrics": metrics,
        "is_active": True,
        "artifact_path": model_path.relative_to(ROOT).as_posix(),
    }, on_conflict="model_name,model_version,data_mode").execute()
    sb.table("model_registry").update({"is_active": False}).eq("model_name", name).eq(
        "data_mode", mode).neq("model_version", MODEL_VERSION).execute()
    print(f"Registered {name} v{MODEL_VERSION} ({algorithm}) on {len(X)} rows: {metrics}")

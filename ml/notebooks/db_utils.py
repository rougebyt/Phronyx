"""Shared Supabase query and drift-baseline helpers for training and inference."""

from typing import Callable

import numpy as np
import pandas as pd


def fetch_all_rows(
    sb,
    table: str,
    columns: str = "*",
    configure_query: Callable | None = None,
    page_size: int = 1000,
) -> list[dict]:
    """Fetch all matching rows from Supabase PostgREST by paginating in chunks."""
    rows: list[dict] = []
    offset = 0
    while True:
        query = sb.table(table).select(columns)
        if configure_query is not None:
            query = configure_query(query)
        batch = query.range(offset, offset + page_size - 1).execute().data or []
        rows.extend(batch)
        if len(batch) < page_size:
            break
        offset += page_size
    return rows


def compute_feature_baseline(df: pd.DataFrame, feature_columns: list[str]) -> dict[str, dict]:
    """Compute per-feature summary stats and quantile bin proportions for drift checks."""
    baseline: dict[str, dict] = {}
    for col in feature_columns:
        series = pd.to_numeric(df[col], errors="coerce").dropna()
        if len(series) == 0:
            continue
        quantiles = np.unique(np.quantile(series, [0.0, 0.25, 0.5, 0.75, 1.0]))
        if len(quantiles) >= 3:
            counts, edges = np.histogram(series, bins=quantiles)
            proportions = (counts / max(counts.sum(), 1)).tolist()
        else:
            edges = np.array([float(series.min()), float(series.max())])
            proportions = [1.0]
        baseline[col] = {
            "mean": round(float(series.mean()), 6),
            "std": round(float(series.std(ddof=0)), 6),
            "edges": [round(float(x), 6) for x in edges],
            "proportions": [round(float(p), 6) for p in proportions],
        }
    return baseline


def compute_psi(baseline_entry: dict, observed_series: pd.Series) -> float:
    """Calculate Population Stability Index (PSI) between training baseline and observed values."""
    edges = np.array(baseline_entry.get("edges", []), dtype=float)
    expected = np.array(baseline_entry.get("proportions", []), dtype=float)
    series = pd.to_numeric(observed_series, errors="coerce").dropna()
    if len(edges) < 3 or len(expected) < 2 or len(series) == 0:
        return 0.0

    # Expand outer edges slightly to capture out-of-range inference points
    edges_adj = edges.copy()
    edges_adj[0] = -np.inf
    edges_adj[-1] = np.inf
    counts, _ = np.histogram(series, bins=edges_adj)
    actual = counts / max(counts.sum(), 1)

    eps = 1e-4
    exp_safe = np.clip(expected, eps, 1.0)
    act_safe = np.clip(actual, eps, 1.0)
    psi = float(np.sum((act_safe - exp_safe) * np.log(act_safe / exp_safe)))
    return round(max(0.0, psi), 4)

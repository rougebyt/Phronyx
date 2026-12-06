"""Unit tests for ML feature baselines, PSI drift scoring, and SQL view parity."""

import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "ml" / "notebooks"))

from db_utils import compute_feature_baseline, compute_psi  # noqa: E402


def test_compute_feature_baseline_and_psi_identical():
    rng = np.random.default_rng(42)
    df = pd.DataFrame({"attendance_rate": rng.uniform(0.5, 1.0, size=200)})
    baseline = compute_feature_baseline(df, ["attendance_rate"])

    assert "attendance_rate" in baseline
    psi = compute_psi(baseline["attendance_rate"], df["attendance_rate"])
    assert psi < 0.02


def test_compute_psi_detects_distribution_shift():
    train_df = pd.DataFrame({"score": np.linspace(40.0, 90.0, 200)})
    baseline = compute_feature_baseline(train_df, ["score"])

    shifted_series = pd.Series(np.linspace(10.0, 35.0, 200))
    psi = compute_psi(baseline["score"], shifted_series)
    assert psi > 0.25


def test_ml_feature_views_contain_expected_columns():
    sql = (ROOT / "supabase" / "migrations" / "20261204000000_ml_feature_views.sql").read_text(
        encoding="utf-8"
    )
    expected_school_cols = [
        "total_enrolled",
        "enrolled_female",
        "total_teachers",
        "qualified_teachers",
        "student_teacher_ratio",
        "school_attendance_rate_30d",
        "textbook_stock_estimate",
        "gender_parity_index",
    ]
    expected_student_cols = [
        "attendance_rate_30d",
        "attendance_rate_60d",
        "attendance_rate_90d",
        "consecutive_absences",
        "total_absences_all_time",
        "avg_score_current_term",
        "score_trend",
        "failing_subjects_count",
        "feature_completeness",
    ]
    for col in expected_school_cols + expected_student_cols:
        assert re.search(rf"\b{re.escape(col)}\b", sql), f"Missing column {col} in ML views SQL"


def test_reset_demo_uses_atomic_rpc_and_aborts_cleanly(monkeypatch):
    import importlib
    import importlib.util
    import types
    import pytest

    stubs = {
        "jwt": types.ModuleType("jwt"),
        "dotenv": types.ModuleType("dotenv"),
        "faker": types.ModuleType("faker"),
        "supabase": types.ModuleType("supabase"),
    }
    stubs["dotenv"].load_dotenv = lambda *args, **kwargs: None
    stubs["faker"].Faker = object
    stubs["supabase"].create_client = lambda *args, **kwargs: None

    for mod_name, stub in stubs.items():
        if importlib.util.find_spec(mod_name) is None:
            monkeypatch.setitem(sys.modules, mod_name, stub)

    generate = importlib.import_module("generate")

    class _MockExec:
        def __init__(self, should_fail: bool = False):
            self.should_fail = should_fail

        def execute(self):
            if self.should_fail:
                raise RuntimeError("Refusing reset_demo_data: organization contains operational school")
            return {"data": {"deleted_demo_organizations": 1}}

    class _MockClient:
        def __init__(self, should_fail: bool = False):
            self.should_fail = should_fail
            self.calls: list[tuple[str, dict]] = []

        def rpc(self, fn_name: str, params: dict):
            self.calls.append((fn_name, params))
            return _MockExec(self.should_fail)

    ok_client = _MockClient(should_fail=False)
    generate.reset_demo(ok_client)
    assert ok_client.calls == [("reset_demo_data", {})]

    failing_client = _MockClient(should_fail=True)
    with pytest.raises(SystemExit):
        generate.reset_demo(failing_client)
    assert failing_client.calls == [("reset_demo_data", {})]

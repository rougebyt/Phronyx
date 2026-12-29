"""Feature preparation and scoring shared by offline training and inference."""

import numpy as np
import pandas as pd

# Gender is deliberately excluded from every scorer so it can be audited for bias.
# Raw absence counts are excluded because they depend on how long a student was observed.
# Expected direction of each dropout input (0 leaves it unconstrained).
DROPOUT_SIGNS = {
    "attendance_rate_30d": -1,
    "attendance_trend": -1,
    "consecutive_absences": 1,
    "avg_score_current_term": -1,
    "score_trend": -1,
    "failing_subjects_count": 1,
    "exam_absence_rate": 1,
    "distance_to_school_km": 1,
    "grade_level": 0,
    "student_teacher_ratio": 1,
    "school_attendance_rate_30d": -1,
    "has_electricity": -1,
    "has_water": -1,
}
DROPOUT_FEATURES = list(DROPOUT_SIGNS)

# Expected direction of each school-performance input.
PERFORMANCE_SIGNS = {
    "student_teacher_ratio": -1,
    "qualified_teachers_ratio": 1,
    "textbook_per_student": 1,
    "school_attendance_rate_30d": 1,
    "has_electricity": 1,
    "has_water": 1,
    "has_latrine": 1,
}
PERFORMANCE_FEATURES = list(PERFORMANCE_SIGNS)

# Rule-based indexes: feature -> (weight, value at no need, value at maximum need).
RULE_INDEXES = {
    "equity_gap_analyzer": {
        "distance_to_school_km": (25, 1.0, 10.0),
        "attendance_rate_30d": (25, 0.95, 0.6),
        "avg_score_current_term": (20, 75.0, 40.0),
        "student_teacher_ratio": (10, 20.0, 45.0),
        "has_electricity": (10, 1.0, 0.0),
        "has_water": (10, 1.0, 0.0),
    },
    "teacher_demand_forecast": {
        "student_teacher_ratio": (70, 15.0, 45.0),
        "qualified_teachers_ratio": (30, 1.0, 0.4),
    },
    "resource_allocation": {
        "textbook_per_student": (35, 1.0, 0.0),
        "student_teacher_ratio": (25, 15.0, 45.0),
        "school_attendance_rate_30d": (10, 0.95, 0.65),
        "has_electricity": (10, 1.0, 0.0),
        "has_water": (10, 1.0, 0.0),
        "has_latrine": (10, 1.0, 0.0),
    },
}

LABELS = {
    "attendance_rate_30d": "Attendance (30 days)",
    "attendance_rate_90d": "Attendance (90 days)",
    "attendance_trend": "Attendance trend",
    "consecutive_absences": "Consecutive absences",
    "avg_score_current_term": "Average exam score",
    "score_trend": "Exam score trend",
    "failing_subjects_count": "Failing subjects",
    "exam_absence_rate": "Missed exams",
    "distance_to_school_km": "Distance to school",
    "grade_level": "Grade level",
    "student_teacher_ratio": "Students per teacher",
    "school_attendance_rate_30d": "School attendance",
    "qualified_teachers_ratio": "Qualified teacher share",
    "textbook_per_student": "Textbooks per student",
    "has_electricity": "Electricity",
    "has_water": "Water",
    "has_latrine": "Latrine",
}


def label(feature: str) -> str:
    return LABELS.get(feature, feature.replace("_", " ").capitalize())


def _num(df: pd.DataFrame, col: str) -> pd.Series:
    if col not in df.columns:
        return pd.Series(np.nan, index=df.index, dtype=float)
    return pd.to_numeric(df[col].map(lambda v: float(v) if isinstance(v, bool) else v), errors="coerce").astype(float)


def student_features(df: pd.DataFrame) -> pd.DataFrame:
    cols = [c for c in DROPOUT_FEATURES if c != "attendance_trend"]
    out = pd.DataFrame({c: _num(df, c) for c in cols}, index=df.index)
    longer = _num(df, "attendance_rate_90d")
    out["attendance_trend"] = out["attendance_rate_30d"] - longer
    # Counts default to 0 in SQL; treat them as unknown when the source data is missing.
    out.loc[longer.isna(), "consecutive_absences"] = np.nan
    out.loc[out["avg_score_current_term"].isna(), "failing_subjects_count"] = np.nan
    return out[DROPOUT_FEATURES]


def school_features(df: pd.DataFrame) -> pd.DataFrame:
    enrolled = _num(df, "total_enrolled")
    teachers = _num(df, "total_teachers")
    qualified = _num(df, "qualified_teachers")
    stock = _num(df, "textbook_stock_estimate").clip(lower=0)
    out = pd.DataFrame(index=df.index)
    ratio = _num(df, "student_teacher_ratio")
    # A school with students and no teachers is the worst staffing case.
    out["student_teacher_ratio"] = ratio.where(~((teachers == 0) & (enrolled > 0)), enrolled)
    out["qualified_teachers_ratio"] = (qualified / teachers.where(teachers > 0)).where(teachers != 0, 0.0)
    out["textbook_per_student"] = stock / enrolled.where(enrolled > 0)
    for col in ["school_attendance_rate_30d", "has_electricity", "has_water", "has_latrine"]:
        out[col] = _num(df, col)
    return out[PERFORMANCE_FEATURES]


def fit_imputation(X: pd.DataFrame) -> dict[str, float]:
    medians = X.median()
    return {c: (0.0 if pd.isna(medians[c]) else float(medians[c])) for c in X.columns}


def impute(X: pd.DataFrame, values: dict[str, float]) -> pd.DataFrame:
    return X.fillna({c: values.get(c, 0.0) for c in X.columns})


def rule_contributions(X: pd.DataFrame, rules: dict) -> pd.DataFrame:
    """Points each input adds to a 0-100 index, rescaled over the inputs that are present."""
    out = pd.DataFrame(index=X.index)
    observed = pd.Series(0.0, index=X.index)
    for feature, (weight, good, bad) in rules.items():
        need = ((X[feature] - good) / (bad - good)).clip(0, 1)
        out[feature] = weight * need.fillna(0)
        observed += weight * need.notna()
    total = sum(rule[0] for rule in rules.values())
    return out.mul(total / observed.where(observed > 0, total), axis=0)


def risk_index(probability: np.ndarray, threshold: float) -> np.ndarray:
    """Map a calibrated probability to 0-100 so the review threshold sits at 50."""
    p = np.clip(np.asarray(probability, dtype=float), 0, 1)
    return 100 * p / (p + threshold)


class PerformanceModel:
    """Sign-constrained linear model for school pass rate."""

    def __init__(self, alpha: float = 5.0):
        self.alpha = alpha

    def fit(self, X: pd.DataFrame, y: np.ndarray):
        from scipy.optimize import lsq_linear

        self.features = list(X.columns)
        self.mean = X.mean().to_numpy()
        std = X.std(ddof=0).to_numpy()
        self.std = np.where(std > 1e-9, std, 1.0)
        self.low = X.min().to_numpy()
        self.high = X.max().to_numpy()
        signs = np.array([PERFORMANCE_SIGNS[f] for f in self.features], dtype=float)
        Z = (X.to_numpy() - self.mean) / self.std * signs
        self.intercept = float(np.mean(y))
        A = np.vstack([Z, np.sqrt(self.alpha) * np.eye(len(self.features))])
        b = np.concatenate([np.asarray(y) - self.intercept, np.zeros(len(self.features))])
        coef = lsq_linear(A, b, bounds=(0, np.inf)).x
        self.coef = coef * signs
        return self

    def contributions(self, X: pd.DataFrame) -> np.ndarray:
        # Clamp to the observed range so projections do not extrapolate.
        values = np.clip(X[self.features].to_numpy(dtype=float), self.low, self.high)
        return (values - self.mean) / self.std * self.coef

    def predict(self, X: pd.DataFrame) -> np.ndarray:
        return np.clip(self.intercept + self.contributions(X).sum(axis=1), 0, 1)


def register_rule_index(name: str, description: str, target: str) -> None:
    from db_utils import connect, data_mode, load_frame, register_model

    sb = connect()
    rules = RULE_INDEXES[name]
    if name == "equity_gap_analyzer":
        df = load_frame(sb, "mv_dropout_risk_features", data_mode())
        prepare = student_features
    else:
        df = load_frame(sb, "mv_school_aggregate_features", data_mode())
        prepare = school_features
    if df.empty:
        raise SystemExit(f"No feature rows found for {name}.")
    X = prepare(df)[list(rules)]
    register_model(
        sb,
        name=name,
        description=description,
        algorithm="rule_based_index",
        target=target,
        features=list(rules),
        X=X,
        model={"kind": "rule_based_index", "rules": rules},
        metrics={"kind": "rule_based", "weights": {f: r[0] for f, r in rules.items()}},
    )

"""Train the offline school exam pass-rate model."""

import numpy as np
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.model_selection import KFold

from db_utils import connect, data_mode, load_frame, register_model
from features import PERFORMANCE_FEATURES, PerformanceModel, fit_imputation, impute, school_features


def main() -> None:
    sb = connect()
    mode = data_mode()
    schools = load_frame(sb, "mv_school_aggregate_features", mode)
    outcomes = load_frame(sb, "academic_outcome_events", mode, "school_id,term_id,score,is_absent")
    if schools.empty or outcomes.empty:
        raise SystemExit("School performance training needs schools and exam results.")

    outcomes = outcomes[~outcomes["is_absent"].astype(bool) & outcomes["score"].notna()].copy()
    latest = outcomes.groupby("school_id")["term_id"].transform("max")
    outcomes = outcomes[outcomes["term_id"] == latest]
    pass_rate = (outcomes["score"].astype(float) >= 50).groupby(outcomes["school_id"]).mean()

    df = schools[schools["school_id"].isin(pass_rate.index)].reset_index(drop=True)
    if len(df) < 8:
        raise SystemExit("School performance training needs at least 8 schools with exam results.")
    y = df["school_id"].map(pass_rate).to_numpy(dtype=float)
    raw = school_features(df)

    oof = np.zeros(len(df))
    for train_idx, test_idx in KFold(n_splits=min(5, len(df)), shuffle=True, random_state=42).split(raw):
        values = fit_imputation(raw.iloc[train_idx])
        model = PerformanceModel().fit(impute(raw.iloc[train_idx], values), y[train_idx])
        oof[test_idx] = model.predict(impute(raw.iloc[test_idx], values))

    metrics = {
        "kind": "regressor",
        "r2": round(float(r2_score(y, oof)), 4),
        "mae": round(float(mean_absolute_error(y, oof)), 4),
        "validation": "held-out schools (cross-validation)",
    }
    imputation = fit_imputation(raw)
    final = PerformanceModel().fit(impute(raw, imputation), y)
    register_model(
        sb,
        name="school_performance",
        description="Regularized linear model estimating a school's exam pass rate from staffing, resources, and attendance.",
        algorithm="constrained_linear_regressor",
        target="avg_pass_rate",
        features=PERFORMANCE_FEATURES,
        X=raw,
        model=final,
        metrics=metrics,
        extra={"imputation": imputation},
    )


if __name__ == "__main__":
    main()

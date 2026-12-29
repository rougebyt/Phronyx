"""Train the offline student dropout risk classifier."""

import numpy as np
from sklearn.calibration import CalibratedClassifierCV
from sklearn.metrics import accuracy_score, brier_score_loss, f1_score, precision_score, recall_score, roc_auc_score
from sklearn.model_selection import GroupKFold, GroupShuffleSplit
from xgboost import XGBClassifier

from db_utils import connect, data_mode, load_frame, register_model
from features import DROPOUT_FEATURES, DROPOUT_SIGNS, fit_imputation, impute, student_features

SEED = 42


def make_estimator():
    return XGBClassifier(
        n_estimators=150, max_depth=3, learning_rate=0.05, subsample=0.8,
        colsample_bytree=0.8, min_child_weight=5, reg_lambda=2.0,
        eval_metric="logloss", random_state=SEED, n_jobs=2,
        monotone_constraints=tuple(DROPOUT_SIGNS.values()),
    )


def fit_calibrated(X, y, groups):
    folds = min(3, len(np.unique(groups)))
    splits = list(GroupKFold(n_splits=folds).split(X, y, groups))
    model = CalibratedClassifierCV(make_estimator(), method="sigmoid", cv=splits)
    return model.fit(X, y)


def main() -> None:
    sb = connect()
    df = load_frame(sb, "student_feature_base", data_mode())
    if df.empty:
        raise SystemExit("No student features found. Generate or import data first.")

    y = df["is_dropout"].astype(int).to_numpy()
    groups = df["school_id"].to_numpy()
    if y.sum() < 20 or len(np.unique(groups)) < 6:
        raise SystemExit("Dropout training needs at least 20 recorded dropouts across 6 or more schools.")

    raw = student_features(df)
    train_idx, test_idx = next(GroupShuffleSplit(n_splits=1, test_size=0.25, random_state=SEED).split(raw, y, groups))
    if len(np.unique(y[test_idx])) < 2 or len(np.unique(y[train_idx])) < 2:
        raise SystemExit("Both training and held-out schools need dropout and non-dropout students.")

    fold_impute = fit_imputation(raw.iloc[train_idx])
    X_train, X_test = impute(raw.iloc[train_idx], fold_impute), impute(raw.iloc[test_idx], fold_impute)
    model = fit_calibrated(X_train, y[train_idx], groups[train_idx])

    # The review threshold is twice the base dropout rate.
    threshold = float(np.clip(2 * y.mean(), 0.05, 0.5))
    probs = model.predict_proba(X_test)[:, 1]
    preds = (probs >= threshold).astype(int)
    truth = y[test_idx]
    metrics = {
        "kind": "classifier",
        "roc_auc": round(float(roc_auc_score(truth, probs)), 4),
        "precision": round(float(precision_score(truth, preds, zero_division=0)), 4),
        "recall": round(float(recall_score(truth, preds, zero_division=0)), 4),
        "f1_score": round(float(f1_score(truth, preds, zero_division=0)), 4),
        "accuracy": round(float(accuracy_score(truth, preds)), 4),
        "brier": round(float(brier_score_loss(truth, probs)), 4),
        "base_rate": round(float(y.mean()), 4),
        "threshold": round(threshold, 4),
        "test_rows": int(len(test_idx)),
        "validation": "held-out schools",
    }

    imputation = fit_imputation(raw)
    X = impute(raw, imputation)
    final = fit_calibrated(X, y, groups)
    register_model(
        sb,
        name="dropout_indicator",
        description="Calibrated XGBoost classifier estimating student dropout risk from attendance, exam results, and school context.",
        algorithm="xgboost",
        target="is_dropout",
        features=DROPOUT_FEATURES,
        X=raw,
        model=final,
        metrics=metrics,
        extra={"imputation": imputation, "threshold": threshold},
    )


if __name__ == "__main__":
    main()

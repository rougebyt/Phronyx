"""
Education Platform - Dropout Indicator Model
============================================
Builds student features from actual attendance, academic outcomes, and school
aggregates for both enrolled and dropped-out students to avoid synthetic leakage.
"""

import json
import os
from datetime import date, timedelta
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import shap
import xgboost as xgb
from dotenv import load_dotenv
from sklearn.metrics import (
    accuracy_score,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from supabase import create_client

from db_utils import compute_feature_baseline, fetch_all_rows

load_dotenv(dotenv_path=Path(__file__).parent.parent.parent / ".env.local")

SUPABASE_URL = os.environ["NEXT_PUBLIC_SUPABASE_URL"]
SUPABASE_KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
DATA_MODE = "demo"
MODEL_NAME = "dropout_indicator"
MODEL_VERSION = "1.0.0"
ARTIFACT_DIR = Path(__file__).parent.parent / "artifacts"
ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)

FEATURE_COLUMNS = [
    "attendance_rate_30d",
    "attendance_rate_60d",
    "attendance_rate_90d",
    "consecutive_absences",
    "total_absences_all_time",
    "attendance_records_90d",
    "avg_score_current_term",
    "avg_score_prev_term",
    "score_trend",
    "failing_subjects_count",
    "exam_absence_rate",
    "distance_to_school_km",
    "grade_level",
    "gender_encoded",
    "student_teacher_ratio",
    "school_attendance_rate_30d",
    "textbook_stock_estimate",
    "has_electricity",
    "has_water",
    "feature_completeness",
]

TARGET_COLUMN = "dropout_risk"


def build_dropout_student_features(
    sb,
    dropout_students: pd.DataFrame,
    school_df: pd.DataFrame,
) -> pd.DataFrame:
    """Compute real features for dropped-out students from event tables."""
    if len(dropout_students) == 0:
        return pd.DataFrame()

    dropout_ids = set(dropout_students["id"].tolist())
    att_rows = fetch_all_rows(
        sb,
        "attendance_events",
        columns="student_id,event_date,status",
        configure_query=lambda q: q.eq("data_mode", DATA_MODE),
    )
    att_df = pd.DataFrame(att_rows)
    if len(att_df) > 0:
        att_df = att_df[att_df["student_id"].isin(dropout_ids)].copy()
        att_df["event_date"] = pd.to_datetime(att_df["event_date"]).dt.date

    out_rows = fetch_all_rows(
        sb,
        "academic_outcome_events",
        columns="student_id,term_id,score,is_absent",
        configure_query=lambda q: q.eq("data_mode", DATA_MODE),
    )
    out_df = pd.DataFrame(out_rows)
    if len(out_df) > 0:
        out_df = out_df[out_df["student_id"].isin(dropout_ids)].copy()

    school_lookup = school_df.set_index("school_id").to_dict(orient="index") if len(school_df) > 0 else {}
    today = date.today()
    d30, d60, d90 = today - timedelta(days=30), today - timedelta(days=60), today - timedelta(days=90)

    records = []
    for _, st in dropout_students.iterrows():
        sid = st["id"]
        sch = school_lookup.get(st["school_id"], {})

        # Attendance summary matching mv_dropout_risk_features
        s_att = att_df[att_df["student_id"] == sid].sort_values("event_date") if len(att_df) > 0 else pd.DataFrame()
        if len(s_att) > 0:
            non_exc = s_att[s_att["status"] != "excused"]
            r30 = non_exc[non_exc["event_date"] >= d30]
            r60 = non_exc[non_exc["event_date"] >= d60]
            r90 = non_exc[non_exc["event_date"] >= d90]
            att_30 = float(r30["status"].isin(["present", "late"]).mean()) if len(r30) > 0 else np.nan
            att_60 = float(r60["status"].isin(["present", "late"]).mean()) if len(r60) > 0 else np.nan
            att_90 = float(r90["status"].isin(["present", "late"]).mean()) if len(r90) > 0 else np.nan
            total_abs = int((s_att["status"] == "absent").sum())
            rec_90 = int((s_att["event_date"] >= d90).sum())
            non_abs = s_att[s_att["status"] != "absent"]["event_date"]
            if len(non_abs) > 0:
                last_ok = non_abs.max()
                consec = int(((s_att["status"] == "absent") & (s_att["event_date"] > last_ok)).sum())
            else:
                consec = int((s_att["status"] == "absent").sum())
            events_90_count = len(r90)
        else:
            att_30 = att_60 = att_90 = np.nan
            total_abs = rec_90 = consec = events_90_count = 0

        # Outcomes summary matching mv_dropout_risk_features
        s_out = out_df[out_df["student_id"] == sid] if len(out_df) > 0 else pd.DataFrame()
        if len(s_out) > 0:
            terms = sorted(s_out["term_id"].unique(), reverse=True)
            t1 = s_out[s_out["term_id"] == terms[0]]
            t2 = s_out[s_out["term_id"] == terms[1]] if len(terms) > 1 else pd.DataFrame()
            avg_curr = float(t1["score"].dropna().mean()) if t1["score"].notna().any() else np.nan
            avg_prev = float(t2["score"].dropna().mean()) if len(t2) > 0 and t2["score"].notna().any() else np.nan
            trend = (avg_curr - avg_prev) if (not np.isnan(avg_curr) and not np.isnan(avg_prev)) else np.nan
            failing = int((t1["score"].dropna() < 50).sum())
            exam_abs = float(t1["is_absent"].mean()) if len(t1) > 0 else np.nan
        else:
            avg_curr = avg_prev = trend = exam_abs = np.nan
            failing = 0

        comp_flags = [
            events_90_count > 0,
            not np.isnan(avg_curr),
            pd.notna(st["distance_to_school_km"]),
            pd.notna(sch.get("student_teacher_ratio")),
            pd.notna(sch.get("school_attendance_rate_30d")),
            pd.notna(sch.get("has_electricity")),
            pd.notna(sch.get("has_water")),
            pd.notna(sch.get("textbook_stock_estimate")),
        ]

        records.append({
            "student_id": sid,
            "school_id": st["school_id"],
            "grade_level": st["grade_level"],
            "gender": st["gender"],
            "distance_to_school_km": st["distance_to_school_km"],
            "attendance_rate_30d": att_30,
            "attendance_rate_60d": att_60,
            "attendance_rate_90d": att_90,
            "consecutive_absences": consec,
            "total_absences_all_time": total_abs,
            "attendance_records_90d": rec_90,
            "avg_score_current_term": avg_curr,
            "avg_score_prev_term": avg_prev,
            "score_trend": trend,
            "failing_subjects_count": failing,
            "exam_absence_rate": exam_abs,
            "student_teacher_ratio": sch.get("student_teacher_ratio"),
            "school_attendance_rate_30d": sch.get("school_attendance_rate_30d"),
            "textbook_stock_estimate": sch.get("textbook_stock_estimate"),
            "has_electricity": sch.get("has_electricity"),
            "has_water": sch.get("has_water"),
            "feature_completeness": sum(comp_flags) / 8.0,
            TARGET_COLUMN: 1,
        })

    return pd.DataFrame(records)


def main() -> None:
    print("=" * 55)
    print("Education Platform - Dropout Indicator Training")
    print("=" * 55)

    sb = create_client(SUPABASE_URL, SUPABASE_KEY)

    print("\n[1/6] Loading student data...")
    students_rows = fetch_all_rows(
        sb,
        "students",
        columns="id, school_id, gender, grade_level, distance_to_school_km, enrollment_status, data_mode",
        configure_query=lambda q: q.eq("data_mode", DATA_MODE),
    )
    students_df = pd.DataFrame(students_rows)
    print(f"      Total students: {len(students_df)}")

    dropout_rows = fetch_all_rows(
        sb,
        "enrollment_events",
        columns="student_id",
        configure_query=lambda q: q.eq("event_type", "dropout").eq("data_mode", DATA_MODE),
    )
    dropout_ids = set(r["student_id"] for r in dropout_rows)
    status_dropout_ids = set(students_df[students_df["enrollment_status"] == "dropped_out"]["id"].tolist())
    all_dropout_ids = dropout_ids | status_dropout_ids
    print(f"      Total positive labels (dropout): {len(all_dropout_ids)}")

    print("\n[2/6] Building training dataset...")
    enrolled_rows = fetch_all_rows(
        sb,
        "mv_dropout_risk_features",
        configure_query=lambda q: q.eq("data_mode", DATA_MODE),
    )
    enrolled_df = pd.DataFrame(enrolled_rows)
    enrolled_df = enrolled_df[~enrolled_df["student_id"].isin(all_dropout_ids)].copy()
    enrolled_df[TARGET_COLUMN] = 0

    school_rows = fetch_all_rows(
        sb,
        "mv_school_aggregate_features",
        configure_query=lambda q: q.eq("data_mode", DATA_MODE),
    )
    school_df = pd.DataFrame(school_rows)

    dropout_students = students_df[students_df["id"].isin(all_dropout_ids)].copy()
    dropout_features = build_dropout_student_features(sb, dropout_students, school_df)

    combined_df = pd.concat([enrolled_df, dropout_features], ignore_index=True)
    dropout_rate = combined_df[TARGET_COLUMN].mean()
    print(f"      Dataset size: {len(combined_df)} rows")
    print(f"      Dropout rate: {dropout_rate:.1%}")
    print(f"      Class distribution: {combined_df[TARGET_COLUMN].value_counts().to_dict()}")

    print("\n[3/6] Engineering features...")
    gender_map = {"male": 0, "female": 1, "not_specified": 0.5}
    combined_df["gender_encoded"] = combined_df["gender"].map(gender_map).fillna(0.5)

    for col in ["has_electricity", "has_water"]:
        combined_df[col] = combined_df[col].map({True: 1, False: 0, 1: 1, 0: 0}).fillna(0.5)

    for col in FEATURE_COLUMNS:
        if col in combined_df.columns:
            combined_df[col] = pd.to_numeric(combined_df[col], errors="coerce")
            median_val = combined_df[col].median()
            combined_df[col] = combined_df[col].fillna(0 if pd.isna(median_val) else median_val)
        else:
            combined_df[col] = 0

    X = combined_df[FEATURE_COLUMNS].copy()
    y = combined_df[TARGET_COLUMN].copy()

    print("\n[4/6] Splitting data...")
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )
    scale_pos_weight = (y_train == 0).sum() / max((y_train == 1).sum(), 1)
    print(f"      Train: {len(X_train)} | Test: {len(X_test)} | Class weight: {scale_pos_weight:.2f}")

    print("\n[5/6] Training XGBoost model...")
    model = xgb.XGBClassifier(
        n_estimators=160,
        max_depth=4,
        min_child_weight=3,
        learning_rate=0.05,
        subsample=0.8,
        colsample_bytree=0.8,
        reg_lambda=2.0,
        scale_pos_weight=scale_pos_weight,
        eval_metric="logloss",
        random_state=42,
        n_jobs=-1,
    )
    model.fit(X_train, y_train, eval_set=[(X_test, y_test)], verbose=False)

    y_pred = model.predict(X_test)
    y_prob = model.predict_proba(X_test)[:, 1]

    accuracy = accuracy_score(y_test, y_pred)
    f1 = f1_score(y_test, y_pred, zero_division=0)
    roc_auc = roc_auc_score(y_test, y_prob) if len(y_test.unique()) > 1 else 0.5
    precision = precision_score(y_test, y_pred, zero_division=0)
    recall = recall_score(y_test, y_pred, zero_division=0)

    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    cv_scores = cross_val_score(model, X, y, cv=cv, scoring="roc_auc", n_jobs=-1)

    print(f"\n      Accuracy:  {accuracy:.4f} | F1: {f1:.4f} | ROC AUC: {roc_auc:.4f}")
    print(f"      Precision: {precision:.4f} | Recall: {recall:.4f} | CV AUC: {cv_scores.mean():.4f}")

    print("\n[6/6] Computing SHAP values...")
    explainer = shap.TreeExplainer(model)
    shap_values = explainer.shap_values(X_test)
    mean_shap = pd.Series(np.abs(shap_values).mean(axis=0), index=FEATURE_COLUMNS).sort_values(ascending=False)

    model_path = ARTIFACT_DIR / f"{MODEL_NAME}_v{MODEL_VERSION.replace('.', '_')}.joblib"
    joblib.dump(model, model_path)

    meta = {
        "model_name": MODEL_NAME,
        "model_version": MODEL_VERSION,
        "algorithm": "xgboost",
        "data_mode": DATA_MODE,
        "training_source": "synthetic",
        "training_date": date.today().isoformat(),
        "training_rows": len(X_train),
        "feature_columns": FEATURE_COLUMNS,
        "target_variable": TARGET_COLUMN,
        "metrics": {
            "accuracy": round(accuracy, 4),
            "f1_score": round(f1, 4),
            "roc_auc": round(roc_auc, 4),
            "precision": round(precision, 4),
            "recall": round(recall, 4),
            "cv_roc_auc_mean": round(float(cv_scores.mean()), 4),
            "cv_roc_auc_std": round(float(cv_scores.std()), 4),
        },
        "shap_feature_importance": {k: round(float(v), 6) for k, v in mean_shap.items()},
        "feature_baseline": compute_feature_baseline(X_train, FEATURE_COLUMNS),
        "dropout_rate_in_training": round(float(dropout_rate), 4),
        "class_balance": {
            "dropout": int((y == 1).sum()),
            "non_dropout": int((y == 0).sum()),
        },
    }

    meta_path = ARTIFACT_DIR / f"{MODEL_NAME}_v{MODEL_VERSION.replace('.', '_')}_meta.json"
    with open(meta_path, "w") as f:
        json.dump(meta, f, indent=2)

    sb.table("model_registry").upsert({
        "model_name": MODEL_NAME,
        "model_version": MODEL_VERSION,
        "description": "XGBoost binary classifier predicting student dropout risk from attendance, academic, and school features.",
        "training_source": "synthetic",
        "data_mode": DATA_MODE,
        "feature_columns": FEATURE_COLUMNS,
        "target_variable": TARGET_COLUMN,
        "algorithm": "xgboost",
        "training_rows": len(X_train),
        "training_date": date.today().isoformat(),
        "accuracy_score": round(max(0.0, min(1.0, accuracy)), 4),
        "f1_score": round(max(0.0, min(1.0, f1)), 4),
        "roc_auc": round(max(0.0, min(1.0, roc_auc)), 4),
        "is_active": True,
        "artifact_path": str(model_path),
    }, on_conflict="model_name,model_version,data_mode").execute()
    sb.table("model_registry").update({"is_active": False}).eq("model_name", MODEL_NAME).eq("data_mode", DATA_MODE).neq("model_version", MODEL_VERSION).execute()

    print(f"\n✅ Training complete. Accuracy: {accuracy:.1%} | F1: {f1:.4f} | ROC AUC: {roc_auc:.4f}")


if __name__ == "__main__":
    main()

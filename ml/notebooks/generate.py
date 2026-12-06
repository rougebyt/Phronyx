"""Generate isolated synthetic education data from a configurable hierarchy."""

import argparse
import json
import os
import random
import time
import uuid
from datetime import date, timedelta
from pathlib import Path

import jwt
import numpy as np
from dotenv import load_dotenv
from faker import Faker
from supabase import create_client

from db_utils import fetch_all_rows

SEED = 42
SCALE_CONFIG = {
    "small": {"units_per_parent": 3, "schools_per_leaf": 2, "students_per_school": (60, 180)},
    "medium": {"units_per_parent": 4, "schools_per_leaf": 3, "students_per_school": (90, 240)},
    "large": {"units_per_parent": 5, "schools_per_leaf": 5, "students_per_school": (120, 300)},
}

load_dotenv(dotenv_path=Path(__file__).resolve().parents[2] / ".env.local", override=False)


def batch_insert(client, table: str, rows: list[dict]) -> None:
    for index in range(0, len(rows), 500):
        client.table(table).insert(rows[index:index + 500]).execute()


def load_hierarchy(path: str) -> dict:
    with open(path, "r", encoding="utf-8") as handle:
        config = json.load(handle)
    levels = config.get("levels")
    if not isinstance(levels, list) or not levels:
        raise ValueError("Hierarchy config must contain a non-empty 'levels' list")
    if not all(isinstance(level, dict) and level.get("name") and level.get("label") for level in levels):
        raise ValueError("Every hierarchy level needs 'name' and 'label'")
    return config


def seed_hierarchy(client, config: dict, scale: str) -> tuple[dict, list[str], list[str]]:
    cfg = SCALE_CONFIG[scale]
    organization = client.table("organizations").insert({
        "name": config.get("organization", "Synthetic Organization"),
        "code": config.get("organization_code", f"demo-{SEED}"),
    }).execute().data[0]

    level_rows = []
    for sort_order, level in enumerate(config["levels"]):
        level_rows.append({
            "organization_id": organization["id"],
            "name": level["name"],
            "label": level["label"],
            "sort_order": sort_order,
        })
    levels = client.table("organizational_levels").insert(level_rows).execute().data
    level_ids = [level["id"] for level in levels]

    roots = []
    for level_index, level in enumerate(levels):
        if level_index == 0:
            roots = [client.table("organizational_units").insert({
                "organization_id": organization["id"],
                "parent_unit_id": None,
                "level_id": level["id"],
                "name": f"{level['label'].title()} 1",
                "code": f"DEMO-{level['name'].upper().replace(' ', '-')}-1",
            }).execute().data[0]["id"]]
            continue
        next_roots = []
        for parent_id in roots:
            for _ in range(cfg["units_per_parent"]):
                unit = client.table("organizational_units").insert({
                    "organization_id": organization["id"],
                    "parent_unit_id": parent_id,
                    "level_id": level["id"],
                    "name": f"{level['label'].title()} {len(next_roots) + 1:02d}",
                    "code": f"DEMO-{level['name'].upper().replace(' ', '-')}-{len(next_roots) + 1:02d}",
                }).execute().data[0]
                next_roots.append(unit["id"])
        roots = next_roots

    return organization, level_ids, roots


def reset_demo(client) -> None:
    """Delete synthetic rows only. Operational rows are excluded or never selected."""
    demo_recommendations = fetch_all_rows(
        client,
        "ai_recommendations",
        columns="id",
        configure_query=lambda q: q.eq("data_mode", "demo"),
    )
    recommendation_ids = [row["id"] for row in demo_recommendations]
    for index in range(0, len(recommendation_ids), 200):
        client.table("ai_decision_logs").delete().in_("recommendation_id", recommendation_ids[index:index + 200]).execute()

    tables = [
        "ai_recommendations", "model_drift_logs", "model_metrics", "data_quality_scores",
        "academic_outcome_events", "attendance_events", "enrollment_events",
        "resource_events", "teacher_assignment_events", "students", "teachers", "schools",
    ]
    for table in tables:
        client.table(table).delete().eq("data_mode", "demo").execute()

    demo_organizations = client.table("organizations").select("id").like("code", "demo-%").execute().data
    for organization in demo_organizations:
        org_id = organization["id"]
        org_units = (
            client.table("organizational_units")
            .select("id")
            .eq("organization_id", org_id)
            .execute()
            .data
        )
        org_unit_ids = [row["id"] for row in org_units]

        # Abort if any operational schools exist under this demo-* organization
        for index in range(0, len(org_unit_ids), 200):
            op_schools = (
                client.table("schools")
                .select("id, name")
                .eq("data_mode", "operational")
                .in_("unit_id", org_unit_ids[index:index + 200])
                .limit(1)
                .execute()
                .data
            )
            if op_schools:
                raise SystemExit(
                    f"Refusing --reset-demo: organization {org_id} contains operational school(s) such as '{op_schools[0]['name']}'."
                )

        # Detach any user profiles referencing this demo org/units before deleting
        client.table("user_profiles").update({"organization_id": None}).eq("organization_id", org_id).execute()
        for index in range(0, len(org_unit_ids), 200):
            client.table("user_profiles").update({"unit_id": None}).in_(
                "unit_id", org_unit_ids[index:index + 200]
            ).execute()

        # Clear self-referencing parent links before cascading org delete
        client.table("organizational_units").update({"parent_unit_id": None}).eq("organization_id", org_id).execute()
        client.table("organizational_units").delete().eq("organization_id", org_id).execute()
        client.table("organizational_levels").delete().eq("organization_id", org_id).execute()
        client.table("organizations").delete().eq("id", org_id).execute()


def recent_school_days(today: date, count: int = 12) -> list[str]:
    days: list[str] = []
    cursor = today - timedelta(days=1)
    while len(days) < count:
        if cursor.weekday() < 5:
            days.append(cursor.isoformat())
        cursor -= timedelta(days=1)
    return days


def generate(client, scale: str, hierarchy_path: str) -> None:
    random.seed(SEED)
    np.random.seed(SEED)
    fake = Faker()
    Faker.seed(SEED)
    cfg = SCALE_CONFIG[scale]
    hierarchy = load_hierarchy(hierarchy_path)
    organization, _, leaf_units = seed_hierarchy(client, hierarchy, scale)

    today = date.today()
    attendance_dates = recent_school_days(today, count=12)
    current_term_number = (today.month - 1) // 4 + 1
    current_term = f"{today.year}-T{current_term_number}"
    previous_term = (
        f"{today.year - 1}-T3" if current_term_number == 1
        else f"{today.year}-T{current_term_number - 1}"
    )
    subjects = ["mathematics", "language", "science"]

    schools = []
    school_profiles: dict[str, dict] = {}
    resource_events = []
    quality_scores = []

    for unit_index, unit_id in enumerate(leaf_units):
        for school_index in range(cfg["schools_per_leaf"]):
            school_id = str(uuid.uuid4())
            # Mix well-resourced and under-resourced school profiles
            deprivation = random.uniform(0.05, 0.90)
            has_elec = deprivation < 0.72
            has_water = deprivation < 0.65
            has_latrine = deprivation < 0.85

            student_count = random.randint(*cfg["students_per_school"])
            # Teacher count ranges from constrained (~38:1) to well-staffed (~12:1)
            target_ratio = random.uniform(12.0, 42.0) if deprivation > 0.45 else random.uniform(11.0, 26.0)
            teacher_count = max(3, min(22, round(student_count / target_ratio)))

            textbook_delivery = random.randint(max(30, int(student_count * 0.3)), int(student_count * 2.2))
            textbook_issued = random.randint(
                int(textbook_delivery * 0.25),
                max(10, int(textbook_delivery * (0.95 if deprivation > 0.6 else 0.55))),
            )

            school_row = {
                "id": school_id,
                "unit_id": unit_id,
                "name": f"Fictional Institution {unit_index + 1:02d}-{school_index + 1:02d}",
                "alternate_name": None if random.random() < 0.4 else f"Campus {unit_index + 1}-{school_index + 1}",
                "school_type": random.choice(["primary", "secondary", "preparatory"]),
                "operational_status": "active",
                "emis_code": f"DEMO-{school_id[:8].upper()}",
                "established_year": random.randint(1965, 2021),
                "total_classrooms": random.randint(6, 32),
                "has_electricity": has_elec,
                "has_water": has_water,
                "has_latrine": has_latrine,
                "data_mode": "demo",
            }
            schools.append(school_row)
            school_profiles[school_id] = {
                "deprivation": deprivation,
                "student_count": student_count,
                "teacher_count": teacher_count,
                "has_electricity": has_elec,
                "has_water": has_water,
            }

            resource_events.extend([
                {
                    "school_id": school_id,
                    "resource_type": "textbook",
                    "event_type": "delivery",
                    "quantity": textbook_delivery,
                    "unit": "books",
                    "event_date": (today - timedelta(days=25)).isoformat(),
                    "notes": "Term textbook shipment",
                    "data_mode": "demo",
                },
                {
                    "school_id": school_id,
                    "resource_type": "textbook",
                    "event_type": "issue",
                    "quantity": textbook_issued,
                    "unit": "books",
                    "event_date": (today - timedelta(days=4)).isoformat(),
                    "notes": "Issued to classrooms",
                    "data_mode": "demo",
                },
                {
                    "school_id": school_id,
                    "resource_type": "desk",
                    "event_type": "delivery",
                    "quantity": random.randint(15, 90),
                    "unit": "desks",
                    "event_date": (today - timedelta(days=40)).isoformat(),
                    "notes": "Furniture allocation",
                    "data_mode": "demo",
                },
            ])

            missing_fields = []
            if school_row["alternate_name"] is None:
                missing_fields.append("alternate_name")
            if not has_elec:
                missing_fields.append("electricity_grid")
            completeness = round(max(0.55, 1.0 - len(missing_fields) * 0.12 - deprivation * 0.15), 3)
            freshness = round(random.uniform(0.78, 0.98), 3)
            consistency = round(random.uniform(0.82, 0.99), 3)
            composite = round((completeness + freshness + consistency) / 3.0, 3)

            quality_scores.append({
                "entity_type": "school",
                "entity_id": school_id,
                "completeness_score": completeness,
                "freshness_score": freshness,
                "consistency_score": consistency,
                "composite_score": composite,
                "missing_fields": missing_fields,
                "staleness_days": random.randint(1, 14),
                "trigger": "ingestion",
                "data_mode": "demo",
            })

    batch_insert(client, "schools", schools)
    batch_insert(client, "resource_events", resource_events)
    batch_insert(client, "data_quality_scores", quality_scores)

    teachers = []
    teacher_assignments = []
    students = []
    enrollment_events = []
    attendance = []
    academic_outcomes = []

    for school in schools:
        profile = school_profiles[school["id"]]
        for _ in range(profile["teacher_count"]):
            teacher_id = str(uuid.uuid4())
            hire_date = (today - timedelta(days=random.randint(90, 1400))).isoformat()
            teachers.append({
                "id": teacher_id,
                "assigned_school_id": school["id"],
                "full_name": fake.name(),
                "gender": random.choice(["male", "female", "not_specified"]),
                "qualification_level": random.choices(
                    ["certificate", "diploma", "degree", "masters"],
                    [15, 30, 40, 15],
                )[0],
                "subject_specialization": random.choice(["Mathematics", "English", "Science", "Social Studies"]),
                "employment_status": random.choices(["permanent", "contract", "volunteer"], [65, 25, 10])[0],
                "years_of_experience": random.randint(1, 30),
                "is_active": True,
                "data_mode": "demo",
            })
            teacher_assignments.append({
                "teacher_id": teacher_id,
                "school_id": school["id"],
                "effective_date": hire_date,
                "assignment_type": "primary_assignment",
                "data_mode": "demo",
            })

        for _ in range(profile["student_count"]):
            student_id = str(uuid.uuid4())
            gender = random.choices(["male", "female", "not_specified"], [47, 48, 5])[0]
            grade_level = random.randint(1, 12)
            distance_km = round(
                random.uniform(0.3, 14.0 if profile["deprivation"] > 0.5 else 7.5), 2
            )

            # Latent student vulnerability drives attendance, grades, and dropout status coherently
            risk_signal = (
                0.35 * profile["deprivation"]
                + 0.25 * min(distance_km / 12.0, 1.0)
                + (0.12 if not profile["has_water"] and gender == "female" else 0.0)
                + random.uniform(0.0, 0.45)
            )
            is_dropout = risk_signal > 0.72 and random.random() < 0.55
            if is_dropout:
                status = "dropped_out"
            else:
                status = random.choices(["enrolled", "transferred_in", "graduated"], [91, 6, 3])[0]

            enroll_date = "2024-09-01"
            students.append({
                "id": student_id,
                "school_id": school["id"],
                "full_name": fake.name(),
                "gender": gender,
                "birth_year": random.randint(2005, 2018),
                "grade_level": grade_level,
                "enrollment_status": status,
                "enrollment_date": enroll_date,
                "distance_to_school_km": distance_km,
                "data_mode": "demo",
            })

            enrollment_events.append({
                "student_id": student_id,
                "school_id": school["id"],
                "event_type": "transfer_in" if status == "transferred_in" else "initial_enrollment",
                "event_date": enroll_date,
                "grade_level": grade_level,
                "data_mode": "demo",
            })
            if status == "dropped_out":
                enrollment_events.append({
                    "student_id": student_id,
                    "school_id": school["id"],
                    "event_type": "dropout",
                    "event_date": (today - timedelta(days=random.randint(3, 25))).isoformat(),
                    "grade_level": grade_level,
                    "data_mode": "demo",
                })

            # Attendance correlated with latent risk_signal (no artificial perfection)
            present_prob = max(0.30, min(0.95, 0.94 - risk_signal * 0.55))
            absent_prob = max(0.03, min(0.60, 1.0 - present_prob - 0.06))
            for day_idx, event_date in enumerate(attendance_dates):
                # Recent days slightly worse for higher-risk students
                recency_penalty = 0.08 if (day_idx < 4 and risk_signal > 0.6) else 0.0
                p_abs = min(0.75, absent_prob + recency_penalty)
                p_pres = max(0.20, 1.0 - p_abs - 0.07)
                att_status = random.choices(
                    ["present", "absent", "late", "excused"],
                    [p_pres, p_abs, 0.04, 0.03],
                )[0]
                attendance.append({
                    "student_id": student_id,
                    "school_id": school["id"],
                    "event_date": event_date,
                    "status": att_status,
                    "source": "synthetic",
                    "data_mode": "demo",
                })

            # Academic outcomes correlated with risk_signal & school deprivation
            base_score = 78.0 - risk_signal * 34.0
            for term_index, term_id in enumerate((previous_term, current_term)):
                term_shift = (1.5 - risk_signal * 5.0) if term_index == 1 else 0.0
                for subject_id in subjects:
                    is_exam_absent = random.random() < (0.02 + risk_signal * 0.08)
                    score = None if is_exam_absent else round(
                        min(100.0, max(10.0, random.gauss(base_score + term_shift, 10.5))), 2
                    )
                    grade = (
                        None if score is None else
                        "A" if score >= 80 else
                        "B" if score >= 70 else
                        "C" if score >= 60 else
                        "D" if score >= 50 else
                        "F"
                    )
                    academic_outcomes.append({
                        "student_id": student_id,
                        "school_id": school["id"],
                        "term_id": term_id,
                        "subject_id": subject_id,
                        "grade": grade,
                        "score": score,
                        "is_absent": is_exam_absent,
                        "data_mode": "demo",
                    })

    batch_insert(client, "teachers", teachers)
    batch_insert(client, "teacher_assignment_events", teacher_assignments)
    batch_insert(client, "students", students)
    batch_insert(client, "enrollment_events", enrollment_events)
    batch_insert(client, "attendance_events", attendance)
    batch_insert(client, "academic_outcome_events", academic_outcomes)

    print(
        f"Generated synthetic organization '{organization['name']}': "
        f"{len(schools)} schools, {len(teachers)} teachers, {len(students)} students, "
        f"{len(attendance)} attendance events, {len(academic_outcomes)} academic outcomes, "
        f"{len(resource_events)} resource events, {len(quality_scores)} quality scores"
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Education platform synthetic data generator")
    parser.add_argument("--mode", choices=["demo"], default="demo")
    parser.add_argument("--scale", choices=list(SCALE_CONFIG), default="small")
    parser.add_argument("--hierarchy-config", default=str(Path(__file__).resolve().parents[1] / "hierarchy.example.json"))
    parser.add_argument("--reset-demo", action="store_true", help="Delete demo records before regeneration; operational records are untouched")
    args = parser.parse_args()

    url = os.environ.get("NEXT_PUBLIC_SUPABASE_URL")
    service_key = (
        os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
        or os.environ.get("SERVICE_ROLE_KEY")
        or os.environ.get("SECRET_KEY")
    )
    if not url or not service_key:
        raise SystemExit("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY")
    if service_key in {"your-service-role-key", "sb_secret_placeholder"}:
        raise SystemExit("Replace the placeholder SUPABASE_SERVICE_ROLE_KEY")

    compatible_key = service_key
    if ("127.0.0.1" in url or "localhost" in url) and service_key.count(".") != 2:
        jwt_secret = os.environ.get("SUPABASE_JWT_SECRET") or "super-secret-jwt-token-with-at-least-32-characters-long"
        compatible_key = jwt.encode({
            "role": "service_role",
            "iss": "supabase",
            "sub": "demo-generator",
            "exp": int(time.time()) + 3600,
        }, jwt_secret, algorithm="HS256")

    client = create_client(url, compatible_key)
    if args.reset_demo:
        reset_demo(client)
    generate(client, args.scale, args.hierarchy_config)


if __name__ == "__main__":
    main()

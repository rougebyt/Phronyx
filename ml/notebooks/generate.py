"""Generate isolated synthetic education data from a configurable hierarchy."""

import argparse
import json
import os
import random
import time
import uuid
from datetime import date, timedelta
from pathlib import Path

import numpy as np
from dotenv import load_dotenv
from faker import Faker
import jwt
from supabase import create_client
from db_utils import fetch_all_rows

SEED = 42
SCALE_CONFIG = {
    "small": {"units_per_parent": 3, "schools_per_leaf": 2, "students_per_school": (40, 100)},
    "medium": {"units_per_parent": 4, "schools_per_leaf": 3, "students_per_school": (80, 200)},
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
    level_ids = []
    for sort_order, level in enumerate(config["levels"]):
        level_rows.append({
            "organization_id": organization["id"],
            "name": level["name"],
            "label": level["label"],
            "sort_order": sort_order,
        })
    levels = client.table("organizational_levels").insert(level_rows).execute().data

    roots = []
    for level_index, level in enumerate(levels):
        if level_index == 0:
            roots = [client.table("organizational_units").insert({
                "organization_id": organization["id"],
                "parent_unit_id": None,
                "level_id": level["id"],
                "name": f"{level['label']} 1",
                "code": f"DEMO-{level['name'].upper().replace(' ', 'N/A')}-1",
            }).execute().data[0]["id"]]
            continue
        next_roots = []
        for parent_id in roots:
            for index in range(cfg["units_per_parent"]):
                unit = client.table("organizational_units").insert({
                    "organization_id": organization["id"],
                    "parent_unit_id": parent_id,
                    "level_id": level["id"],
                    "name": f"{level['label']} {len(next_roots) + 1:02d}",
                    "code": f"DEMO-{level['name'].upper().replace(' ', 'N/A')}-{len(next_roots) + 1:02d}",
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
        client.table("organizations").delete().eq("id", organization["id"]).execute()


def generate(client, scale: str, hierarchy_path: str) -> None:
    random.seed(SEED)
    np.random.seed(SEED)
    fake = Faker()
    Faker.seed(SEED)
    cfg = SCALE_CONFIG[scale]
    hierarchy = load_hierarchy(hierarchy_path)
    organization, _, leaf_units = seed_hierarchy(client, hierarchy, scale)

    schools = []
    school_ids = []
    resource_events = []
    for unit_index, unit_id in enumerate(leaf_units):
        for school_index in range(cfg["schools_per_leaf"]):
            school_id = str(uuid.uuid4())
            school_ids.append(school_id)
            textbook_delivery = random.randint(120, 900)
            schools.append({
                "id": school_id,
                "unit_id": unit_id,
                "name": f"Fictional Institution {unit_index + 1:02d}-{school_index + 1:02d}",
                "alternate_name": None,
                "school_type": random.choice(["primary", "secondary", "preparatory"]),
                "operational_status": "active",
                "emis_code": f"DEMO-{school_id[:8].upper()}",
                "established_year": random.randint(1960, 2020),
                "total_classrooms": random.randint(8, 35),
                "has_electricity": random.random() > 0.15,
                "has_water": random.random() > 0.20,
                "has_latrine": random.random() > 0.10,
                "data_mode": "demo",
            })
            resource_events.extend([
                {
                    "school_id": school_id,
                    "resource_type": "textbook",
                    "event_type": "delivery",
                    "quantity": textbook_delivery,
                    "unit": "books",
                    "event_date": (date.today() - timedelta(days=25)).isoformat(),
                    "data_mode": "demo",
                },
                {
                    "school_id": school_id,
                    "resource_type": "textbook",
                    "event_type": "issue",
                    "quantity": random.randint(5, min(100, textbook_delivery)),
                    "unit": "books",
                    "event_date": (date.today() - timedelta(days=3)).isoformat(),
                    "data_mode": "demo",
                },
            ])
    batch_insert(client, "schools", schools)
    batch_insert(client, "resource_events", resource_events)

    teachers = []
    students = []
    attendance = []
    academic_outcomes = []
    today = date.today()
    attendance_dates = [
        (today - timedelta(days=days_ago)).isoformat()
        for days_ago in (1, 8, 15, 22)
    ]
    current_term_number = (today.month - 1) // 4 + 1
    current_term = f"{today.year}-T{current_term_number}"
    previous_term = (
        f"{today.year - 1}-T3" if current_term_number == 1
        else f"{today.year}-T{current_term_number - 1}"
    )
    subjects = ["mathematics", "language", "science"]
    for school in schools:
        teacher_count = random.randint(8, 25)
        school_teachers = []
        for _ in range(teacher_count):
            teacher_id = str(uuid.uuid4())
            school_teachers.append(teacher_id)
            teachers.append({
                "id": teacher_id,
                "assigned_school_id": school["id"],
                "full_name": fake.name(),
                "gender": random.choice(["male", "female", "not_specified"]),
                "qualification_level": random.choice(["certificate", "diploma", "degree", "masters"]),
                "subject_specialization": random.choice(["Mathematics", "English", "Science", "Social Studies"]),
                "employment_status": random.choice(["permanent", "contract", "volunteer"]),
                "years_of_experience": random.randint(0, 35),
                "is_active": True,
                "data_mode": "demo",
            })

        student_count = random.randint(*cfg["students_per_school"])
        for _ in range(student_count):
            student_id = str(uuid.uuid4())
            students.append({
                "id": student_id,
                "school_id": school["id"],
                "full_name": fake.name(),
                "gender": random.choice(["male", "female", "not_specified"]),
                "birth_year": random.randint(2005, 2018),
                "grade_level": random.randint(1, 12),
                "enrollment_status": random.choices(["enrolled", "transferred_in", "dropped_out", "graduated"], [88, 4, 6, 2])[0],
                "enrollment_date": "2024-09-01",
                "distance_to_school_km": round(random.uniform(0.2, 18.0), 2),
                "data_mode": "demo",
            })
            for term_index, term_id in enumerate((previous_term, current_term)):
                for subject_id in subjects:
                    is_absent = random.random() < 0.03
                    score = None if is_absent else round(
                        min(100, max(0, random.gauss(66 + term_index * 2, 15))), 2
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
                        "is_absent": is_absent,
                        "data_mode": "demo",
                    })
            for event_date in attendance_dates:
                attendance.append({
                    "student_id": student_id,
                    "school_id": school["id"],
                    "event_date": event_date,
                    "status": random.choices(["present", "absent", "late", "excused"], [82, 10, 5, 3])[0],
                    "source": "synthetic",
                    "data_mode": "demo",
                })

    batch_insert(client, "teachers", teachers)
    batch_insert(client, "students", students)
    batch_insert(client, "attendance_events", attendance)
    batch_insert(client, "academic_outcome_events", academic_outcomes)

    print(
        f"Generated synthetic organization '{organization['name']}': "
        f"{len(schools)} schools, {len(teachers)} teachers, {len(students)} students, "
        f"{len(attendance)} attendance events, {len(academic_outcomes)} academic outcomes, "
        f"{len(resource_events)} resource events"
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

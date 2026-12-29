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

SEED = 42
SCALE_CONFIG = {
    "small": {"units_per_parent": 3, "schools_per_leaf": 2, "students_per_school": (50, 120)},
    "medium": {"units_per_parent": 4, "schools_per_leaf": 3, "students_per_school": (70, 160)},
    "large": {"units_per_parent": 5, "schools_per_leaf": 5, "students_per_school": (100, 220)},
}
GRADE_RANGES = {"primary": (1, 6), "secondary": (7, 10), "preparatory": (11, 12)}
ATTENDANCE_DAYS = 40
DROPOUT_WINDOW = 10

load_dotenv(dotenv_path=Path(__file__).resolve().parents[2] / ".env.local", override=False)


def batch_insert(client, table: str, rows: list[dict]) -> None:
    for index in range(0, len(rows), 1000):
        client.table(table).insert(rows[index:index + 1000]).execute()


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
    """Preflight and atomically delete demo rows and demo-* organizations via RPC."""
    try:
        client.rpc("reset_demo_data", {}).execute()
    except Exception as exc:
        raise SystemExit(f"Demo reset aborted without modifying records: {exc}") from exc


def person_name(fake, gender: str) -> str:
    if gender == "male":
        return fake.name_male()
    if gender == "female":
        return fake.name_female()
    return fake.name()


def recent_school_days(today: date, count: int = ATTENDANCE_DAYS) -> list[str]:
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
    cfg = SCALE_CONFIG[scale]
    hierarchy = load_hierarchy(hierarchy_path)
    fake = Faker(hierarchy.get("locale", "en_US"))
    Faker.seed(SEED)
    organization, _, leaf_units = seed_hierarchy(client, hierarchy, scale)

    today = date.today()
    attendance_dates = recent_school_days(today)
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
            has_elec = random.random() > deprivation * 0.8
            has_water = random.random() > deprivation * 0.7
            has_latrine = random.random() > deprivation * 0.4

            student_count = random.randint(*cfg["students_per_school"])
            # Teacher count ranges from constrained (~38:1) to well-staffed (~12:1)
            target_ratio = float(np.clip(14 + deprivation * 26 + random.gauss(0, 6), 10, 50))
            teacher_count = max(2, round(student_count / target_ratio))

            coverage = float(np.clip(1.3 - deprivation * 1.1 + random.gauss(0, 0.25), 0.05, 1.6))
            textbook_delivery = max(20, int(student_count * (coverage + 0.4)))
            textbook_issued = textbook_delivery - int(student_count * coverage)
            school_type = ["primary", "secondary", "primary", "secondary", "preparatory"][len(schools) % 5]

            school_row = {
                "id": school_id,
                "unit_id": unit_id,
                "name": f"Fictional Institution {unit_index + 1:02d}-{school_index + 1:02d}",
                "alternate_name": None if random.random() < 0.4 else f"Campus {unit_index + 1}-{school_index + 1}",
                "school_type": school_type,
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
                "ratio": student_count / teacher_count,
                "coverage": coverage,
                "facilities": (has_elec + has_water + has_latrine) / 3,
                "attendance": float(np.clip(0.95 - deprivation * 0.12 + random.gauss(0, 0.04), 0.7, 0.98)),
                "qualified": float(np.clip(0.95 - deprivation * 0.5 + random.gauss(0, 0.1), 0.3, 1.0)),
                "missing_rate": float(np.clip(random.uniform(0.0, 0.08) + deprivation * 0.1, 0, 0.3)),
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

            missing_fields = ["alternate_name"] if school_row["alternate_name"] is None else []
            completeness = round(1.0 - school_profiles[school_id]["missing_rate"] - 0.05 * len(missing_fields), 3)
            staleness = random.randint(1, 14)
            freshness = round(1.0 - staleness / 60, 3)
            consistency = round(random.uniform(0.85, 1.0), 3)
            composite = round((completeness + freshness + consistency) / 3.0, 3)

            quality_scores.append({
                "entity_type": "school",
                "entity_id": school_id,
                "completeness_score": completeness,
                "freshness_score": freshness,
                "consistency_score": consistency,
                "composite_score": composite,
                "missing_fields": missing_fields,
                "staleness_days": staleness,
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
            teacher_gender = random.choices(["male", "female", "not_specified"], [48, 48, 4])[0]
            hire_date = (today - timedelta(days=random.randint(90, 1400))).isoformat()
            teachers.append({
                "id": teacher_id,
                "assigned_school_id": school["id"],
                "full_name": person_name(fake, teacher_gender),
                "gender": teacher_gender,
                "qualification_level": (
                    random.choices(["diploma", "degree", "masters"], [35, 50, 15])[0]
                    if random.random() < profile["qualified"] else "certificate"
                ),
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

        low_grade, high_grade = GRADE_RANGES[school["school_type"]]
        school_effect = (
            (profile["attendance"] - 0.88) * 60
            + (profile["coverage"] - 0.7) * 6
            - (profile["ratio"] - 25) * 0.25
            + (profile["qualified"] - 0.7) * 10
            + (profile["facilities"] - 0.6) * 5
        )
        for _ in range(profile["student_count"]):
            student_id = str(uuid.uuid4())
            gender = random.choices(["male", "female", "not_specified"], [47, 48, 5])[0]
            grade_level = random.randint(low_grade, high_grade)
            distance_km = round(min(15.0, random.expovariate(1 / (2.0 + profile["deprivation"] * 4)) + 0.2), 2)
            ability = random.gauss(0, 12)
            engagement = float(np.clip(
                profile["attendance"] - 0.012 * distance_km + random.gauss(0, 0.07), 0.4, 0.99
            ))
            decline = max(0.0, random.gauss(0.02, 0.06))
            base_score = 58 + school_effect + ability + (engagement - 0.85) * 30

            logit = -3.2 + (0.85 - engagement) * 9 + decline * 10 + (56 - base_score) * 0.04 + (distance_km - 3) * 0.12
            is_dropout = random.random() < 1 / (1 + np.exp(-logit))
            if is_dropout:
                status = "dropped_out"
            elif grade_level == high_grade and random.random() < 0.1:
                status = "graduated"
            else:
                status = random.choices(["enrolled", "transferred_in"], [94, 6])[0]
            dropout_index = random.randint(1, DROPOUT_WINDOW) if is_dropout else 0
            incomplete = random.random() < profile["missing_rate"]

            years_in_school = grade_level - low_grade + (0 if today.month >= 9 else 1)
            enroll_date = date(today.year - years_in_school, 9, 1).isoformat()
            students.append({
                "id": student_id,
                "school_id": school["id"],
                "full_name": person_name(fake, gender),
                "gender": gender,
                "birth_year": today.year - (grade_level + 6) - random.choice([0, 0, 0, 1, 2]),
                "grade_level": grade_level,
                "enrollment_status": status,
                "enrollment_date": enroll_date,
                "distance_to_school_km": None if incomplete else distance_km,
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
                    "event_date": attendance_dates[dropout_index],
                    "grade_level": grade_level,
                    "data_mode": "demo",
                })
            if status == "graduated":
                enrollment_events.append({
                    "student_id": student_id,
                    "school_id": school["id"],
                    "event_type": "graduation",
                    "event_date": attendance_dates[0],
                    "grade_level": grade_level,
                    "data_mode": "demo",
                })

            history = attendance_dates[dropout_index:]
            for day_idx, event_date in enumerate(history):
                recency = 1 - day_idx / len(history)
                p_present = float(np.clip(engagement - decline * recency, 0.2, 0.99))
                att_status = random.choices(
                    ["present", "absent", "late", "excused"],
                    [p_present * 0.95, 1 - p_present, p_present * 0.05, 0.02],
                )[0]
                attendance.append({
                    "student_id": student_id,
                    "school_id": school["id"],
                    "event_date": event_date,
                    "status": att_status,
                    "source": "synthetic",
                    "data_mode": "demo",
                })

            if incomplete and random.random() < 0.5:
                continue
            for term_index, term_id in enumerate((previous_term, current_term)):
                term_shift = (1.0 - decline * 40) if term_index == 1 else 0.0
                for subject_id in subjects:
                    is_exam_absent = random.random() < 0.01 + (1 - engagement) * 0.2
                    score = None if is_exam_absent else round(
                        min(100.0, max(5.0, random.gauss(base_score + term_shift, 7))), 2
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

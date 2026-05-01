"""
OEB Platform — Synthetic Data Generator
========================================
Generates statistically realistic demo data for Oromia education system.
Consumes the seeded administrative_zones (region + 21 zones) from migration 007.
Produces: woredas, kebeles, schools, teachers, students,
          attendance events, enrollment events, academic outcomes,
          resource events, data quality scores.

Correlation rules (from Data Strategy Plan §3.3):
  - Attendance ↓ → Dropout risk ↑
  - Distance ↑  → Attendance ↓
  - Teacher shortage ↑ → Performance ↓
  - Rural context ↑ → Missing data probability ↑

Bias simulation (§3.4):
  - Regional reporting inflation
  - Missing rural data patterns
  - Delayed reporting effects

Usage:
  pip install supabase python-dotenv faker numpy pandas tqdm
  python generate.py --mode demo --scale medium

Scale options:
  small  — 50 schools,  ~5k students   (quick dev test)
  medium — 200 schools, ~25k students  (full demo)
  large  — 500 schools, ~70k students  (stress test)
"""

import argparse
import os
import random
import uuid
from datetime import date, timedelta
from typing import Optional
import numpy as np
from faker import Faker
from dotenv import load_dotenv
from supabase import create_client, Client
from tqdm import tqdm

load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), "../../.env.local"), override=True)

# ── Reproducibility ───────────────────────────────────────────
SEED = 42
random.seed(SEED)
np.random.seed(SEED)
fake = Faker()
Faker.seed(SEED)

# ── Supabase connection ───────────────────────────────────────
SUPABASE_URL = os.environ["NEXT_PUBLIC_SUPABASE_URL"]
SUPABASE_SERVICE_KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
DATA_MODE = "demo"

# ── Scale configs ─────────────────────────────────────────────
SCALE_CONFIG = {
    "small":  {"zones_to_use": 3,  "woredas_per_zone": 3, "kebeles_per_woreda": 3, "schools_per_kebele": (1,2), "students_per_school": (80, 200)},
    "medium": {"zones_to_use": 8,  "woredas_per_zone": 4, "kebeles_per_woreda": 4, "schools_per_kebele": (1,3), "students_per_school": (100, 400)},
    "large":  {"zones_to_use": 21, "woredas_per_zone": 5, "kebeles_per_woreda": 5, "schools_per_kebele": (1,4), "students_per_school": (120, 500)},
}

# ── Ethiopian/Oromia name pools ───────────────────────────────
OROMO_FIRST_NAMES_M = [
    "Abebe", "Bekele", "Chaltu", "Dagne", "Eshetu", "Fikadu", "Girma",
    "Hailu", "Ibsa", "Jima", "Kenea", "Lema", "Mirgissa", "Nagessa",
    "Obsa", "Petros", "Qana", "Reta", "Soressa", "Takele", "Urgessa",
    "Wakjira", "Xurree", "Yonas", "Zelalem", "Adugna", "Benti", "Caalaa",
    "Dajanee", "Ejeta", "Feyisa", "Guta", "Hundee", "Ifaa", "Jaatanii"
]
OROMO_FIRST_NAMES_F = [
    "Almaz", "Bontu", "Chaltu", "Dassee", "Emnet", "Fantaye", "Genet",
    "Hirut", "Ijoollee", "Jirtu", "Kumee", "Lalisee", "Mekdes", "Nardos",
    "Obse", "Paawuloos", "Qananiif", "Roba", "Sareetti", "Tigist",
    "Urgee", "Warqee", "Xinnoo", "Yeshiwork", "Zinash", "Ayantu",
    "Biyyee", "Caaltuu", "Dareentu", "Etalem", "Falmata", "Gadise"
]
OROMO_LAST_NAMES = [
    "Wakjira", "Gemechu", "Bekele", "Tadesse", "Worku", "Negash",
    "Tolera", "Dinka", "Gizaw", "Feyissa", "Hundessa", "Megersa",
    "Olkaba", "Roba", "Soressa", "Tufa", "Urgessa", "Wodajo",
    "Xamtaa", "Yadata", "Zewdie", "Abdi", "Badhane", "Caaltuu",
    "Dirribaa", "Elemaa", "Gadaa", "Hordofaa", "Iggaa", "Jaaraa"
]

SUBJECT_IDS = {
    "afan_oromo_1_4":  "00000000-0000-0000-0001-000000000001",
    "amharic_1_4":     "00000000-0000-0000-0001-000000000002",
    "math_1_4":        "00000000-0000-0000-0001-000000000003",
    "env_science_1_4": "00000000-0000-0000-0001-000000000004",
    "afan_oromo_5_8":  "00000000-0000-0000-0001-000000000005",
    "english_5_8":     "00000000-0000-0000-0001-000000000006",
    "math_5_8":        "00000000-0000-0000-0001-000000000007",
    "science_5_8":     "00000000-0000-0000-0001-000000000008",
    "social_5_8":      "00000000-0000-0000-0001-000000000009",
    "english_9_10":    "00000000-0000-0000-0001-000000000012",
    "math_9_10":       "00000000-0000-0000-0001-000000000013",
    "physics_9_10":    "00000000-0000-0000-0001-000000000014",
    "chemistry_9_10":  "00000000-0000-0000-0001-000000000015",
    "biology_9_10":    "00000000-0000-0000-0001-000000000016",
}

GRADE_SUBJECTS = {
    range(1, 5):  ["00000000-0000-0000-0001-000000000001", "00000000-0000-0000-0001-000000000002",
                   "00000000-0000-0000-0001-000000000003", "00000000-0000-0000-0001-000000000004"],
    range(5, 9):  ["00000000-0000-0000-0001-000000000005", "00000000-0000-0000-0001-000000000006",
                   "00000000-0000-0000-0001-000000000007", "00000000-0000-0000-0001-000000000008",
                   "00000000-0000-0000-0001-000000000009"],
    range(9, 13): ["00000000-0000-0000-0001-000000000012", "00000000-0000-0000-0001-000000000013",
                   "00000000-0000-0000-0001-000000000014", "00000000-0000-0000-0001-000000000015",
                   "00000000-0000-0000-0001-000000000016"],
}

TERM_IDS = {
    "2023_s1": "00000000-0000-0000-0002-000000000001",
    "2023_s2": "00000000-0000-0000-0002-000000000002",
    "2024_s1": "00000000-0000-0000-0002-000000000003",
    "2024_s2": "00000000-0000-0000-0002-000000000004",
}

# ── Helpers ───────────────────────────────────────────────────
def oromo_name(gender: str) -> tuple[str, str]:
    if gender == "male":
        first = random.choice(OROMO_FIRST_NAMES_M)
    else:
        first = random.choice(OROMO_FIRST_NAMES_F)
    last = random.choice(OROMO_LAST_NAMES)
    return first, last

def uid() -> str:
    return str(uuid.uuid4())

def rand_date(start: date, end: date) -> date:
    delta = (end - start).days
    return start + timedelta(days=random.randint(0, delta))

def batch_insert(supabase: Client, table: str, records: list[dict], batch_size: int = 500) -> None:
    for i in range(0, len(records), batch_size):
        batch = records[i:i + batch_size]
        supabase.table(table).insert(batch).execute()

# ── Rural bias helpers ────────────────────────────────────────
def rural_missing_prob(is_rural: bool) -> float:
    """Probability that a data field is missing — higher in rural contexts."""
    return 0.35 if is_rural else 0.10

def attendance_base_rate(distance_km: float, is_rural: bool, gender: str) -> float:
    """Base attendance rate applying distance and rural correlations from plan."""
    rate = 0.88
    rate -= min(distance_km * 0.012, 0.25)   # distance penalty
    if is_rural:
        rate -= 0.05
    if gender == "female" and is_rural:
        rate -= 0.04                           # rural female attendance gap
    return max(0.40, min(0.98, rate))

def performance_base(teacher_ratio: float, attendance_rate: float, is_rural: bool) -> float:
    """Base exam score correlating teacher shortage and attendance."""
    score = 65.0
    if teacher_ratio > 50:
        score -= (teacher_ratio - 50) * 0.3   # teacher shortage penalty
    score += (attendance_rate - 0.75) * 40    # attendance correlation
    if is_rural:
        score -= 5
    return max(20.0, min(95.0, score))

# ── Generator class ───────────────────────────────────────────
class OEBDataGenerator:
    def __init__(self, supabase: Client, scale: str):
        self.sb = supabase
        self.cfg = SCALE_CONFIG[scale]
        self.scale = scale
        self.zone_ids: list[str] = []
        self.woreda_ids: list[str] = []
        self.kebele_ids: list[str] = []
        self.school_records: list[dict] = []
        self.teacher_records: list[dict] = []
        self.student_records: list[dict] = []

    def run(self):
        print(f"\n🌍 OEB Synthetic Data Generator — scale={self.scale}")
        print("=" * 55)
        self._load_existing_zones()
        self._generate_woredas()
        self._generate_kebeles()
        self._generate_schools()
        self._generate_teachers()
        self._generate_students()
        self._generate_attendance_events()
        self._generate_enrollment_events()
        self._generate_academic_outcomes()
        self._generate_resource_events()
        self._generate_data_quality_scores()
        print("\n✅ Generation complete.")

    def _load_existing_zones(self):
        """Load the 21 seeded Oromia zones from migration 007."""
        result = self.sb.table("administrative_zones") \
            .select("id") \
            .eq("zone_level", "zone") \
            .execute()
        all_zones = [r["id"] for r in result.data]
        self.zone_ids = all_zones[:self.cfg["zones_to_use"]]
        print(f"  Loaded {len(self.zone_ids)} zones")

    def _generate_woredas(self):
        print(f"  Generating woredas...")
        records = []
        woreda_names = [
            "Adama", "Ambo", "Asella", "Bale Robe", "Bedele", "Bishoftu",
            "Bule Hora", "Chiro", "Dembi Dolo", "Fiche", "Gimbi", "Goba",
            "Haromaya", "Holeta", "Jimma", "Leku", "Mega", "Mettu",
            "Mojo", "Moyale", "Nagele", "Nekemte", "Odo Shakiso",
            "Robe", "Sebeta", "Shambu", "Shashamane", "Sinana",
            "Tulu Bolo", "Weliso", "Yabelo", "Ziway"
        ]
        idx = 0
        for zone_id in self.zone_ids:
            for i in range(self.cfg["woredas_per_zone"]):
                wid = uid()
                self.woreda_ids.append(wid)
                name = woreda_names[idx % len(woreda_names)]
                idx += 1
                records.append({
                    "id": wid,
                    "parent_zone_id": zone_id,
                    "name": f"{name} Woreda",
                    "afan_oromo_name": f"{name} Aanaa",
                    "zone_level": "woreda",
                    "code": f"WD-{wid[:6].upper()}",
                    "is_active": True,
                })
        batch_insert(self.sb, "administrative_zones", records)
        print(f"    → {len(records)} woredas")

    def _generate_kebeles(self):
        print(f"  Generating kebeles...")
        records = []
        for woreda_id in self.woreda_ids:
            for i in range(self.cfg["kebeles_per_woreda"]):
                kid = uid()
                self.kebele_ids.append(kid)
                records.append({
                    "id": kid,
                    "parent_zone_id": woreda_id,
                    "name": f"Kebele {i + 1:02d}",
                    "afan_oromo_name": f"Ganda {i + 1:02d}",
                    "zone_level": "kebele",
                    "code": f"KB-{kid[:6].upper()}",
                    "is_active": True,
                })
        batch_insert(self.sb, "administrative_zones", records)
        print(f"    → {len(records)} kebeles")

    def _generate_schools(self):
        print(f"  Generating schools...")
        records = []
        # Oromia bounding box (approximate)
        LAT_RANGE = (3.5, 10.5)
        LON_RANGE = (34.5, 43.5)

        school_types = ["primary", "primary", "primary", "secondary", "preparatory", "tvet"]
        for kebele_id in self.kebele_ids:
            n = random.randint(*self.cfg["schools_per_kebele"])
            for i in range(n):
                sid = uid()
                is_rural = random.random() < 0.65
                lat = round(random.uniform(*LAT_RANGE), 6)
                lon = round(random.uniform(*LON_RANGE), 6)
                school_type = random.choice(school_types)
                missing_p = rural_missing_prob(is_rural)

                self.school_records.append({
                    "id": sid,
                    "kebele_id": kebele_id,
                    "is_rural": is_rural,         # local only, not in DB
                    "school_type": school_type,
                })

                records.append({
                    "id": sid,
                    "kebele_id": kebele_id,
                    "name": f"{'Rural' if is_rural else 'Urban'} {school_type.title()} School {sid[:4].upper()}",
                    "afan_oromo_name": f"Mana Barumsaa {sid[:4].upper()}",
                    "school_type": school_type,
                    "operational_status": random.choices(
                        ["active", "active", "active", "inactive", "under_construction"],
                        weights=[80, 80, 80, 5, 5]
                    )[0],
                    "emis_code": f"OR-{sid[:8].upper()}",
                    "latitude": lat,
                    "longitude": lon,
                    "established_year": random.randint(1960, 2020),
                    "total_classrooms": random.randint(4, 30),
                    "has_electricity": None if random.random() < missing_p else (not is_rural or random.random() > 0.4),
                    "has_water": None if random.random() < missing_p else (not is_rural or random.random() > 0.5),
                    "has_latrine": None if random.random() < missing_p else random.random() > 0.2,
                    "data_mode": DATA_MODE,
                })

        batch_insert(self.sb, "schools", records)
        print(f"    → {len(records)} schools")

    def _generate_teachers(self):
        print(f"  Generating teachers...")
        records = []
        qual_levels = ["certificate", "diploma", "diploma", "degree", "degree", "degree", "masters"]
        subjects = ["Mathematics", "English", "Science", "Afan Oromo", "Social Studies",
                    "Physics", "Chemistry", "Biology", "History", "Geography"]

        for school in self.school_records:
            # Teacher count based on school type
            base = {"primary": 8, "secondary": 15, "preparatory": 12, "tvet": 10, "special_needs": 6, "informal": 4}
            n_teachers = base.get(school["school_type"], 8) + random.randint(-2, 4)
            n_teachers = max(2, n_teachers)

            for _ in range(n_teachers):
                tid = uid()
                gender = random.choices(["male", "female"], weights=[60, 40])[0]
                first, last = oromo_name(gender)
                missing_p = rural_missing_prob(school["is_rural"])

                self.teacher_records.append({
                    "id": tid,
                    "school_id": school["id"],
                })

                records.append({
                    "id": tid,
                    "assigned_school_id": school["id"],
                    "full_name": f"{first} {last}",
                    "gender": gender,
                    "birth_year": random.randint(1970, 2000),
                    "qualification_level": random.choice(qual_levels),
                    "subject_specialization": random.choice(subjects),
                    "secondary_subjects": random.sample(subjects, k=random.randint(0, 2)) if random.random() > 0.5 else None,
                    "employment_status": random.choices(
                        ["permanent", "contract", "volunteer", "on_leave"],
                        weights=[60, 25, 10, 5]
                    )[0],
                    "years_of_experience": None if random.random() < missing_p else random.randint(1, 30),
                    "is_active": random.random() > 0.05,
                    "data_mode": DATA_MODE,
                })

        batch_insert(self.sb, "teachers", records)
        print(f"    → {len(records)} teachers")

    def _generate_students(self):
        print(f"  Generating students...")
        records = []

        # Build school → teacher count map for ratio calculation
        school_teacher_count: dict[str, int] = {}
        for t in self.teacher_records:
            school_teacher_count[t["school_id"]] = school_teacher_count.get(t["school_id"], 0) + 1

        for school in self.school_records:
            n = random.randint(*self.cfg["students_per_school"])
            teacher_count = max(1, school_teacher_count.get(school["id"], 5))
            is_rural = school["is_rural"]
            missing_p = rural_missing_prob(is_rural)

            # Grade distribution by school type
            if school["school_type"] == "primary":
                grade_range = range(1, 9)
            elif school["school_type"] == "secondary":
                grade_range = range(9, 11)
            elif school["school_type"] == "preparatory":
                grade_range = range(11, 13)
            else:
                grade_range = range(9, 13)

            for _ in range(n):
                sid = uid()
                gender = random.choices(["male", "female"], weights=[52, 48])[0]
                first, last = oromo_name(gender)
                grade = random.choice(list(grade_range))
                distance = None if random.random() < missing_p else round(
                    np.random.exponential(3.5 if is_rural else 1.5), 2
                )
                distance = min(distance, 30.0) if distance is not None else None

                enrollment_status = random.choices(
                    ["enrolled", "enrolled", "enrolled", "transferred_out", "dropped_out", "graduated"],
                    weights=[85, 85, 85, 5, 8, 7]
                )[0]

                enroll_date = rand_date(date(2020, 9, 1), date(2024, 9, 30))

                self.student_records.append({
                    "id": sid,
                    "school_id": school["id"],
                    "gender": gender,
                    "grade": grade,
                    "distance_km": distance,
                    "is_rural": is_rural,
                    "teacher_count": teacher_count,
                    "n_students_school": n,
                    "enrollment_status": enrollment_status,
                })

                records.append({
                    "id": sid,
                    "school_id": school["id"],
                    "full_name": f"{first} {last}",
                    "gender": gender,
                    "birth_year": date.today().year - grade - random.randint(5, 8),
                    "grade_level": grade,
                    "enrollment_status": enrollment_status,
                    "enrollment_date": enroll_date.isoformat(),
                    "distance_to_school_km": distance,
                    "data_mode": DATA_MODE,
                })

        batch_insert(self.sb, "students", records)
        print(f"    → {len(records)} students")

    def _generate_attendance_events(self):
        print(f"  Generating attendance events (this takes a moment)...")
        # Generate last 90 school days of attendance
        school_days = []
        d = date.today()
        while len(school_days) < 30:
            d -= timedelta(days=1)
            if d.weekday() < 5:  # Monday–Friday
                school_days.append(d)

        # Only generate for enrolled students — sample to keep size manageable
        enrolled = [s for s in self.student_records if s["enrollment_status"] == "enrolled"]
        sample_size = min(len(enrolled), 2000)
        sampled = random.sample(enrolled, sample_size)

        records = []
        for student in tqdm(sampled, desc="    Attendance", leave=False):
            distance = student["distance_km"] or 2.0
            base_rate = attendance_base_rate(distance, student["is_rural"], student["gender"])

            # Inject consecutive absence streaks for dropout signal
            streak_start = None
            if random.random() < 0.15:  # 15% chance of a bad absence streak
                streak_start = random.randint(0, 30)

            for i, day in enumerate(school_days):
                in_streak = streak_start is not None and streak_start <= i < streak_start + random.randint(5, 20)
                if in_streak:
                    status = "absent"
                else:
                    r = random.random()
                    if r < base_rate:
                        status = "present"
                    elif r < base_rate + 0.03:
                        status = "late"
                    elif r < base_rate + 0.05:
                        status = "excused"
                    else:
                        status = "absent"

                records.append({
                    "student_id": student["id"],
                    "school_id": student["school_id"],
                    "event_date": day.isoformat(),
                    "status": status,
                    "source": "synthetic",
                    "data_mode": DATA_MODE,
                })

        batch_insert(self.sb, "attendance_events", records, batch_size=1000)
        print(f"    → {len(records)} attendance events")

    def _generate_enrollment_events(self):
        print(f"  Generating enrollment events...")
        records = []
        for student in self.student_records:
            # Initial enrollment
            enroll_date = rand_date(date(2020, 9, 1), date(2024, 9, 30))
            records.append({
                "student_id": student["id"],
                "school_id": student["school_id"],
                "event_type": "initial_enrollment",
                "event_date": enroll_date.isoformat(),
                "grade_level": student["grade"],
                "data_mode": DATA_MODE,
            })

            # Status-based terminal events
            if student["enrollment_status"] == "dropped_out":
                dropout_date = rand_date(enroll_date + timedelta(days=30), date.today())
                records.append({
                    "student_id": student["id"],
                    "school_id": student["school_id"],
                    "event_type": "dropout",
                    "event_date": dropout_date.isoformat(),
                    "grade_level": student["grade"],
                    "reason": random.choice([
                        "Financial hardship", "Distance too far", "Family reasons",
                        "Early marriage", "Illness", "Displacement", "Unknown"
                    ]),
                    "data_mode": DATA_MODE,
                })
            elif student["enrollment_status"] == "graduated":
                records.append({
                    "student_id": student["id"],
                    "school_id": student["school_id"],
                    "event_type": "graduation",
                    "event_date": rand_date(date(2023, 6, 1), date(2024, 7, 30)).isoformat(),
                    "grade_level": student["grade"],
                    "data_mode": DATA_MODE,
                })

        batch_insert(self.sb, "enrollment_events", records)
        print(f"    → {len(records)} enrollment events")

    def _generate_academic_outcomes(self):
        print(f"  Generating academic outcomes...")
        records = []
        enrolled = [s for s in self.student_records if s["enrollment_status"] == "enrolled"]
        sample_size = min(len(enrolled), 2000)
        sampled = random.sample(enrolled, sample_size)

        terms = [
            ("2023_s1", TERM_IDS["2023_s1"]),
            ("2023_s2", TERM_IDS["2023_s2"]),
            ("2024_s1", TERM_IDS["2024_s1"]),
        ]

        for student in sampled:
            # Get subjects for this grade
            subjects = []
            for grade_range, subject_ids in GRADE_SUBJECTS.items():
                if student["grade"] in grade_range:
                    subjects = subject_ids
                    break
            if not subjects:
                continue

            teacher_ratio = student["n_students_school"] / max(1, student["teacher_count"])
            distance = student["distance_km"] or 2.0
            base_rate = attendance_base_rate(distance, student["is_rural"], student["gender"])
            base_score = performance_base(teacher_ratio, base_rate, student["is_rural"])
            missing_p = rural_missing_prob(student["is_rural"])

            for term_key, term_id in terms:
                # Rural data delay simulation — older terms more complete
                if student["is_rural"] and term_key == "2024_s1" and random.random() < 0.25:
                    continue  # Missing due to delayed reporting

                for subject_id in subjects:
                    if random.random() < missing_p * 0.5:
                        continue  # Some subjects missing

                    is_absent = random.random() < 0.05
                    score = None if is_absent else round(
                        np.clip(np.random.normal(base_score, 12), 0, 100), 1
                    )

                    records.append({
                        "student_id": student["id"],
                        "subject_id": subject_id,
                        "term_id": term_id,
                        "school_id": student["school_id"],
                        "score": score,
                        "is_absent": is_absent,
                        "data_mode": DATA_MODE,
                    })

        batch_insert(self.sb, "academic_outcome_events", records)
        print(f"    → {len(records)} academic outcome events")

    def _generate_resource_events(self):
        print(f"  Generating resource events...")
        records = []
        resource_types = ["textbook", "desk", "chair", "lab_equipment", "sports_equipment"]

        for school in self.school_records:
            for resource_type in resource_types:
                # Initial stock delivery
                delivery_date = rand_date(date(2022, 1, 1), date(2023, 12, 31))
                qty = random.randint(20, 200)
                records.append({
                    "school_id": school["id"],
                    "resource_type": resource_type,
                    "event_type": "received",
                    "quantity": qty,
                    "event_date": delivery_date.isoformat(),
                    "source": random.choice(["zone_office", "government", "ngo_donation"]),
                    "data_mode": DATA_MODE,
                })
                # Usage/damage
                if random.random() > 0.3:
                    records.append({
                        "school_id": school["id"],
                        "resource_type": resource_type,
                        "event_type": "damaged",
                        "quantity": -random.randint(1, max(1, qty // 10)),
                        "event_date": rand_date(delivery_date, date.today()).isoformat(),
                        "data_mode": DATA_MODE,
                    })

        batch_insert(self.sb, "resource_events", records)
        print(f"    → {len(records)} resource events")

    def _generate_data_quality_scores(self):
        print(f"  Generating data quality scores...")
        records = []

        for school in self.school_records:
            is_rural = school["is_rural"]
            completeness = round(random.uniform(0.55, 0.95) - (0.15 if is_rural else 0), 4)
            freshness = round(random.uniform(0.60, 0.98) - (0.10 if is_rural else 0), 4)
            consistency = round(random.uniform(0.70, 0.99), 4)

            records.append({
                "entity_type": "school",
                "entity_id": school["id"],
                "completeness_score": max(0.1, completeness),
                "freshness_score": max(0.1, freshness),
                "consistency_score": max(0.1, consistency),
                "missing_fields": ["has_electricity", "has_water"] if is_rural and random.random() > 0.5 else [],
                "staleness_days": random.randint(0, 90) if is_rural else random.randint(0, 14),
                "trigger": "scheduled",
                "data_mode": DATA_MODE,
            })

        batch_insert(self.sb, "data_quality_scores", records)
        print(f"    → {len(records)} data quality scores")


# ── Entry point ───────────────────────────────────────────────
def main():
    parser = argparse.ArgumentParser(description="OEB Synthetic Data Generator")
    parser.add_argument("--scale", choices=["small", "medium", "large"], default="small",
                        help="Scale of data to generate")
    parser.add_argument("--mode", default="demo", help="Data mode (always demo for this script)")
    args = parser.parse_args()

    print(f"Connecting to Supabase...")
    supabase: Client = create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)

    generator = OEBDataGenerator(supabase, args.scale)
    generator.run()


if __name__ == "__main__":
    main()
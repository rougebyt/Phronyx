"""
Education Platform — Train All Models
================================
Runs all 5 model training notebooks in sequence.

Usage:
  python ml/notebooks/train_all.py

Options:
  --skip-dropout       Skip dropout indicator
  --skip-performance   Skip school performance
  --skip-equity        Skip equity gap
  --skip-teacher       Skip teacher demand
  --skip-resource      Skip resource allocation
"""

import subprocess
import sys
import time
from pathlib import Path

SCRIPTS = [
    ("Dropout Indicator",       "train_dropout_indicator.py"),
    ("School Performance",      "train_school_performance.py"),
    ("Equity Gap Analyzer",     "train_equity_gap.py"),
    ("Teacher Demand Forecast", "train_teacher_demand.py"),
    ("Resource Allocation",     "train_resource_allocation.py"),
]

SKIP_FLAGS = {
    "--skip-dropout":     "train_dropout_indicator.py",
    "--skip-performance": "train_school_performance.py",
    "--skip-equity":      "train_equity_gap.py",
    "--skip-teacher":     "train_teacher_demand.py",
    "--skip-resource":    "train_resource_allocation.py",
}

args = sys.argv[1:]
skip_scripts = {SKIP_FLAGS[a] for a in args if a in SKIP_FLAGS}

notebooks_dir = Path(__file__).parent

print("=" * 55)
print("Education Platform — Full Model Training Suite")
print("=" * 55)

results = []
total_start = time.time()

for name, script in SCRIPTS:
    if script in skip_scripts:
        print(f"\n⏭  Skipping {name}")
        results.append((name, "skipped", 0))
        continue

    print(f"\n{'─' * 55}")
    print(f"▶  Training: {name}")
    print(f"{'─' * 55}")

    start = time.time()
    result = subprocess.run(
        [sys.executable, str(notebooks_dir / script)],
        capture_output=False,
    )
    elapsed = time.time() - start

    if result.returncode == 0:
        results.append((name, "✅ success", elapsed))
    else:
        results.append((name, "❌ failed", elapsed))
        print(f"\nERROR: {name} failed with exit code {result.returncode}")

total_elapsed = time.time() - total_start

print(f"\n{'=' * 55}")
print("Training Summary")
print(f"{'=' * 55}")
for name, status, elapsed in results:
    if elapsed > 0:
        print(f"  {status}  {name:<35} ({elapsed:.1f}s)")
    else:
        print(f"  {status}  {name}")

print(f"\nTotal time: {total_elapsed:.1f}s")

failed = [r for r in results if "failed" in r[1]]
if failed:
    print(f"\n⚠️  {len(failed)} model(s) failed. Check output above.")
    sys.exit(1)
else:
    print("\n✅ All models trained and registered successfully.")
    print("   Next: Run inference via Edge Functions or locally.")

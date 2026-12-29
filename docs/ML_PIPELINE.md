# ML Pipeline

All training and scoring runs offline in Python. The web app only reads the stored results.

## Workflows

| Workflow | Method | Output |
| --- | --- | --- |
| Dropout indicator | Calibrated XGBoost classifier | Risk index where 50 is about twice the base dropout rate |
| School performance | Sign-constrained linear regression | Estimated exam pass rate |
| Equity gap analyzer | Rule-based index | Student disadvantage from distance, attendance, exams, and facilities |
| Teacher demand | Rule-based index | Shortage from students per teacher and qualified teacher share |
| Resource allocation | Rule-based index | Need from textbooks, staffing, attendance, and facilities |

`ml/notebooks/features.py` holds the shared feature preparation and the rule weights. Gender is not an input to any workflow, so the monitoring page can compare scores across genders.

## Training

`train_all.py` runs each `train_*.py` script. Dropout training reads `student_feature_base`, which includes dropped-out students anchored at their dropout date. The dropout model is validated on held-out schools, and the school performance model is cross-validated. Metrics are stored in `model_registry.metrics`.

Artifacts and metadata, including imputation values and drift baselines, are written to `ml/artifacts/`, which Git ignores. The registry stores a repository-relative artifact path.

Set `ML_DATA_MODE=operational` to train on operational records. `ML_TRAINING_SOURCE` labels those models as `proxy` (default) or `real`.

## Inference

`run_inference.py` scores the current feature views and replaces pending recommendations. It:

- expires stale operational recommendations (demo recommendations do not expire)
- skips entities reviewed in the last 30 days
- records data completeness and the main factors behind each score
- precomputes the policy simulator's sensitivity curves in `raw_output.sensitivity`
- appends drift (PSI) and run metrics

Only watch and urgent recommendations enter the governance review queue.

## Responsible Use

Models trained on synthetic data and their metrics must not be presented as real-world causal findings or production validation. Recommendations are advisory and require human review.

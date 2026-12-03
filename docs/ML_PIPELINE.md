# ML Pipeline

## Workflows

The project preserves five workflows:

1. Dropout indicator
2. School performance
3. Equity gap analyzer
4. Teacher demand forecast
5. Resource allocation

Training entry points are `ml/notebooks/train_*.py`; `train_all.py` runs the suite. `run_inference.py` loads registered artifacts and produces advisory recommendations.

## Reproducibility

- Training scripts use seeded synthetic or supplied datasets where implemented.
- Bundled `.joblib` artifacts are demo artifacts with paired metadata JSON files.
- Model registration and inference require the Supabase environment variables.
- SHAP explainability remains in the inference and AI recommendation surfaces where implemented.

## Responsible Use

Bundled artifacts and synthetic relationships must not be presented as real-world causal findings or production validation. Recommendations are advisory and require human review. Replace demo data and artifacts only after documented validation against representative, lawful datasets.

## Country-Specific Assumptions

Training code should retain only configurable or neutral planning inputs. The former fixed student/teacher ratio comment was removed and should be configured per education system. The synthetic generator has no fixed country hierarchy.

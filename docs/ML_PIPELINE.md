# ML Pipeline

## Workflows

The project preserves five workflows:

1. Dropout indicator
2. School performance
3. Equity gap analyzer
4. Teacher demand forecast
5. Resource allocation

Training entry points are `ml/notebooks/train_*.py`; `train_all.py` runs the suite. Training reads `mv_dropout_risk_features` or `mv_school_aggregate_features`, defined in the Supabase migrations, and generates `.joblib` model files plus paired metadata JSON files in `ml/artifacts/`. It then registers model details and artifact paths in Supabase. The artifacts directory is ignored by Git and is not included in a fresh checkout.

`run_inference.py` loads the active registered model artifact from its configured local path, reads feature data from the same views, and writes advisory recommendations, including raw outputs and SHAP drivers, back to Supabase. Run it in an environment where those artifact paths exist.

## Reproducibility

- Training scripts use seeded synthetic or supplied datasets where implemented.
- Generated model artifacts and metadata are not bundled or tracked; train the models before running inference in a fresh checkout.
- Model registration and inference require the Supabase environment variables.
- SHAP explainability remains in the inference and AI recommendation surfaces where implemented.

## Responsible Use

Models trained on synthetic data and their metrics must not be presented as real-world causal findings or production validation. Recommendations are advisory and require human review. Replace demo data and artifacts only after documented validation against representative, lawful datasets.

## Country-Specific Assumptions

Training code should retain only configurable or neutral planning inputs. The former fixed student/teacher ratio comment was removed and should be configured per education system. The synthetic generator has no fixed country hierarchy.

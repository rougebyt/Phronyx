# Phronyx

Phronyx is an AI-supported education intelligence platform for managing data and turning it into explainable, governed decisions. Built with Next.js and Supabase, it combines configurable multi-branch organizational hierarchies, delegated scoped roles, and operational modules for schools, teachers, students, attendance, inventory, and documents.

Its AI capabilities include dropout-risk and school-performance analysis, equity-gap detection, teacher-demand forecasting, resource-allocation guidance, SHAP-based explanations, policy simulation, and ML model drift monitoring. Recommendations are advisory, require human review, and are not guaranteed outcomes or authoritative decisions.

Synthetic demo data is clearly separated from operational data.

## Architecture

```mermaid
flowchart LR
  subgraph Web["Next.js 16 App Router"]
    UI["Pages & Recharts Dashboards"]
    SA["Server Actions & Proxy Auth"]
  end

  subgraph Supa["Supabase"]
    Auth["Auth & Scoped Profiles"]
    PG["Postgres + Recursive RLS + Views"]
    Store["Private Storage Bucket"]
  end

  subgraph ML["Offline Python ML Pipeline"]
    Gen["generate.py (Synthetic Seeder)"]
    Train["train_all.py (XGBoost / LightGBM / RF)"]
    Infer["run_inference.py (SHAP + PSI Drift)"]
  end

  UI --> SA
  SA --> Auth
  SA --> PG
  SA --> Store
  PG --> Gen
  PG --> Train
  Train --> Infer
  Infer --> PG
```

## Screenshots

| Overview | AI Insights |
| --- | --- |
| [![Phronyx dashboard overview](docs/screenshots/overview.png)](docs/screenshots/overview.png) | [![Dropout risk AI insight](docs/screenshots/ai-insight-drop-out-risk.png)](docs/screenshots/ai-insight-drop-out-risk.png) |
| **Dashboard overview**<br>Enrollment, attendance, pending reviews, infrastructure coverage, and governance activity. | **Dropout risk analysis**<br>Risk scores, confidence, and review queues for individual students. |

| School performance insight | Policy simulation |
| --- | --- |
| [![School performance AI insight](docs/screenshots/ai-insight-school-performance.png)](docs/screenshots/ai-insight-school-performance.png) | [![Policy simulation](docs/screenshots/policy-simulation.png)](docs/screenshots/policy-simulation.png) |
| **School performance forecast**<br>Projected performance, top decision factors, and human-review decisions. | **Policy simulation**<br>Compare intervention scenarios and projected school outcomes before allocation. |

| Analytics | |
| --- | --- |
| [![Phronyx analytics](docs/screenshots/analytics-1.png)](docs/screenshots/analytics-1.png) | |
| **Cross-module analytics**<br>Enrollment, academic performance, subject results, and organizational unit rollups. | |

## Features

- Configurable organizations and nested organizational units
- Organization-, unit-, and institution-scoped authorization
- School, teacher, student, attendance, inventory, and document management (create, update, transfer, and upload/download flows)
- Interactive Recharts dashboards (30-day attendance trend, risk bands, grade/gender breakdown, subject performance, and hierarchical unit rollups)
- AI recommendations with completeness-based confidence scores, estimated score bands, data-quality scoring, and SHAP explanations
- Human approval, override, dismissal, and trigger-enforced immutable decision audit history
- SHAP-adjusted heuristic policy simulation, feature drift (PSI) logging, and ML model monitoring
- Admin-provisioned user, role policy template, and per-account permission management in Users & Access (`/access`)
- Strictly isolated Demo and Operational data modes (app filters + restrictive PostgreSQL RLS)
- Supabase authentication, tenant/subtree Row Level Security, and capability-gated Storage policies

## Technology

- Next.js 16 App Router, React 19, TypeScript
- Tailwind CSS 4 and Recharts
- Supabase Auth, Postgres, RLS, Storage
- TanStack Query
- Python, scikit-learn, XGBoost, LightGBM, SHAP, NumPy, Pandas, joblib

## Repository Layout

- `src/app` - locale-free Next.js routes
- `src/features` - domain queries and server actions
- `src/components` - layout and shared UI
- `src/config` - navigation and data-mode configuration
- `supabase/migrations` - reconstructive database bootstrap
- `ml/notebooks` - synthetic generation, training, and inference
- `ml/artifacts` - locally generated model artifacts and metadata (ignored by Git)
- `docs` - architecture and setup documentation

## Prerequisites

- Node.js 20 or newer
- npm
- Python 3.12 (tested in CI; 3.10+ with compatible wheels)
- A Supabase project
- Supabase CLI for migration and local development

## Setup

1. Install frontend dependencies:

   **Install frontend dependencies**

   > ```bash
   > npm install
   > ```

2. Copy the environment template:

   **Copy the environment template**

   > ```bash
   > cp .env.example .env.local
   > ```

3. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and, for trusted setup/ML commands, `SUPABASE_SERVICE_ROLE_KEY`.

4. Start a fresh local Supabase stack (`supabase/config.toml` is included) or link a hosted project (`supabase link --project-ref <ref> && supabase db push`):

   **Start Supabase**

   > ```bash
   > supabase start
   > supabase db reset
   > ```

5. Start the application:

   **Start the development server**

   > ```bash
   > npm run dev
   > ```

The current migration creates the generic schema and Storage bucket. It does not claim or copy an existing production database. Reference, organization, role, and operational records must be provisioned explicitly.

## Configurable Hierarchy

The model uses:

- `organizations`
- `organizational_levels`, which define ordered labels such as Region, District, or Campus
- `organizational_units`, with arbitrary parent-child relationships
- `schools.unit_id`, linking institutions to an organizational unit
- `user_profiles.organization_id`, `unit_id`, and `school_id`, which separate role and scope

An organization can define any depth; there is no fixed number or set of administrative names. Parent and child units are traversed recursively for authorization and reporting.

## Roles and Scope

Default roles are:

- `super_admin`
- `organization_admin`
- `unit_admin`
- `institution_admin`
- `teacher`
- `analyst`
- `auditor`

A role determines permitted actions via default organization/role templates plus per-account overrides in **Users & Access** (`/access`), and organizational scope determines which units and institutions are visible. UI navigation is not a security boundary; PostgreSQL RLS (`has_capability`, tenant metadata policies, and mode guards) and server-side action checks enforce access.

## Data Modes

Set `NEXT_PUBLIC_DATA_MODE=demo` or `NEXT_PUBLIC_DATA_MODE=operational`.

- Demo records use `data_mode='demo'` and must not be presented as real.
- Operational records use `data_mode='operational'`.
- `platform_runtime_config.active_data_mode` (defaults to `'demo'`) enforces mode separation inside PostgreSQL via `AS RESTRICTIVE` RLS policies. When switching a deployment to `operational`, update that server setting alongside `NEXT_PUBLIC_DATA_MODE=operational` (`UPDATE public.platform_runtime_config SET active_data_mode = 'operational' WHERE id = true;`).
- Switching modes never converts or deletes existing records.

Create the Python environment used by the setup and ML scripts.

**Create the Python environment and install ML dependencies**

> ```bash
> python3 -m venv .venv
> .venv/bin/python -m pip install -r ml/requirements.txt
> ```

## Initial Administrator and Demo Setup

A fresh database has no application users. After applying the migrations:

1. Create one temporary super-administrator:

   **Create the initial administrator**

   > ```bash
   > .venv/bin/python ml/notebooks/bootstrap_admin.py
   > ```

2. Sign in with the printed credentials.
3. `/setup` requires a new name, email, and password before normal application routes become available.
4. Run the synthetic data generator.
5. Create additional accounts only through an authorized administrator workflow.

The bootstrap command refuses to create a second super-administrator, and public signup is intentionally disabled. Do not log or commit the printed temporary password (you can pass `BOOTSTRAP_ADMIN_PASSWORD` via environment instead of CLI arguments).

## Synthetic Data

The repository ships a generic template at `ml/hierarchy.example.json` (like `.env.example`). Copy it to a git-ignored local config and customize it for your hierarchy before generating data.

**Copy the hierarchy template**

> ```bash
> cp ml/hierarchy.example.json ml/hierarchy.local.json
> ```

In `ml/hierarchy.local.json`, set:
- `"organization"`: Top-level tenant name (for example `"Example Education Network"` or `"Regional Education Bureau"`).
- `"organization_code"`: Keep a `demo-*` prefix (such as `"demo-example"`) so `--reset-demo` can identify and clean up demo tenants safely.
- `"levels"`: Ordered top-to-bottom (`Level 1` is created as a single root unit, and deeper levels fan out child units down to schools).

Generate demo schools, teachers, students, attendance, outcomes, inventory, and quality scores.

**Generate demo data**

> ```bash
> .venv/bin/python ml/notebooks/generate.py --scale small --hierarchy-config ml/hierarchy.local.json
> ```

Repeatable generation is seeded (`--scale small`, `medium`, or `large`, or omit `--hierarchy-config` to use `ml/hierarchy.example.json` directly). To wipe demo organizations and demo-mode records before regenerating with a new hierarchy.

**Reset and regenerate demo data**

> ```bash
> .venv/bin/python ml/notebooks/generate.py --scale small --hierarchy-config ml/hierarchy.local.json --reset-demo
> ```

The reset option runs preflight safety checks via a transactional database RPC (`reset_demo_data`), refuses to run if any `demo-*` organization contains operational data, detaches `user_profiles` linked only to deleted demo organizations/units, and leaves operational records untouched. After regenerating demo data, re-run the training and inference workflows:

**Retrain and run inference after resetting demo data**

> ```bash
> .venv/bin/python ml/notebooks/train_all.py
> .venv/bin/python ml/notebooks/run_inference.py --model equity_gap_analyzer --dry-run
> ```

You can also refresh `mv_school_aggregate_features`, then re-assign any test users in **Users & Access** (`/access`).

## ML Workflows

Train all available demo models using the same environment.

**Train all demo models**

> ```bash
> .venv/bin/python ml/notebooks/train_all.py
> ```

Training writes `.joblib` models and paired metadata JSON files to `ml/artifacts/`. These generated files are not committed, so a fresh checkout needs model training before inference. Training also registers each model and its local artifact path in Supabase.

Run inference from an environment where the registered model artifact paths are available.

**Run a dry inference check**

> ```bash
> .venv/bin/python ml/notebooks/run_inference.py --model equity_gap_analyzer --dry-run
> ```

Models trained with the bundled workflows use synthetic or proxy data and register deployment-wide entries (`model_registry.organization_id = NULL`) unless explicitly scoped to a tenant and replaced with verified production data. Do not present synthetic metrics as production validation. See [ML pipeline documentation](docs/ML_PIPELINE.md).

## Storage

The migration initializes the private `education-documents` bucket with a 10 MB file limit and the existing PDF, image, spreadsheet, CSV, and Word MIME types. Storage policies validate `schools/{school_id}/{filename}` paths against both the caller's role/hierarchy scope (`visible_school_ids()`) and the active database `data_mode` (`platform_runtime_config.active_data_mode`).

## Deployment

The public template can be deployed to Vercel with the following separation:

- Vercel hosts the Next.js application.
- Supabase hosts authentication, Postgres, RLS, and Storage.
- Generated model files are ignored by Git. Make them available to the environment running inference; the registered artifact paths must resolve there.
- Python training and offline inference should run locally or in a worker/CI environment, not in Vercel request handlers.
- Real data and organization-specific model artifacts should stay in a private repository or private object storage.

Configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `NEXT_PUBLIC_DATA_MODE` in the Vercel project. `SUPABASE_SERVICE_ROLE_KEY` must never be added to browser-exposed or public environment variables.

## Checks

**Run all project checks**

> ```bash
> npm run lint
> npm test
> npm run build
> python3 -m py_compile ml/notebooks/*.py
> .venv/bin/python -m pytest ml/tests
> ```

To verify multi-branch RLS isolation against a local Supabase instance.

**Verify RLS isolation**

> ```bash
> psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/verify_rls.sql
> ```

## Security and Privacy

Never commit `.env.local`, service-role keys, database dumps, personal records, or real student/teacher data. Use placeholder identities and synthetic records for public deployments. Review Supabase RLS after adding tables or functions. Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

## Known Limitations

- Demo policy simulations extrapolate from synthetic training relationships and may predict unrealistic saturation, such as 100% outcomes after sufficiently large interventions. Real-world resource effects can have diminishing returns, and production decisions should use representative validated data and domain review.
- Model ownership and synthetic baseline workflows: `model_registry`, `model_drift_logs`, and `model_metrics` support nullable `organization_id` tenant ownership (`organization_id IS NULL` for shared deployment-wide baseline models; non-null `organization_id` for organization-isolated operational models). The 5 bundled `ml/notebooks/train_*.py` workflows register deployment-wide baseline models (`organization_id IS NULL`); multi-tenant operational deployments requiring per-tenant models or private monitoring must populate `model_registry.organization_id` and isolate model artifacts per organization.
- The baseline migration reconstructs the application contract; it cannot prove the original hosted Supabase policies or historical data.
- Deeper custom reporting and automated background ML scheduling remain deployment-dependent.
- Database integration, Storage, and live ML workflows require Supabase credentials and external setup.
- RLS policies and role scopes should be reviewed and tested again whenever the schema or application permissions change.

# Education Intelligence Platform

A generic, English-only education data management, analytics, and decision-support platform built with Next.js and Supabase. It supports configurable organizational hierarchies, scoped roles, schools, teachers, students, attendance, inventory, documents, advisory AI insights, policy simulation, governance review, and ML model monitoring.

Synthetic demo data is clearly separated from operational data. AI outputs are advisory and require human review; they are not guaranteed outcomes or authoritative decisions.

## Features

- Configurable organizations and nested organizational units
- Organization-, unit-, and institution-scoped authorization
- School, teacher, student, attendance, inventory, and document management
- Dashboard charts and hierarchical reporting hooks
- AI recommendations with confidence and SHAP explanations
- Human approval, override, dismissal, and decision history
- Policy simulation and ML model monitoring
- Demo and operational data modes
- Supabase authentication, Row Level Security, and scoped Storage policies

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
- `ml/artifacts` - versioned demo model artifacts and metadata
- `docs` - architecture and setup documentation

## Prerequisites

- Node.js 20 or newer
- npm
- Python 3.10 or newer
- A Supabase project
- Supabase CLI for migration and local development

## Setup

1. Install frontend dependencies:

   ```bash
   npm install
   ```

2. Copy the environment template:

   ```bash
   cp .env.example .env.local
   ```

3. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and, for trusted setup/ML commands, `SUPABASE_SERVICE_ROLE_KEY`.

4. Start a fresh Supabase project or local stack:

   ```bash
   supabase start
   supabase db reset
   ```

5. Start the application:

   ```bash
   npm run dev
   ```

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

A role determines permitted actions. Organizational scope determines which units and institutions are visible. UI navigation is not a security boundary; Supabase RLS and server-side queries enforce access.

## Data Modes

Set `NEXT_PUBLIC_DATA_MODE=demo` or `NEXT_PUBLIC_DATA_MODE=operational`.

- Demo records use `data_mode='demo'` and must not be presented as real.
- Operational records use `data_mode='operational'`.
- Switching the application mode filters records; it does not convert or delete records.
- Database RLS and application queries must continue to enforce mode isolation.

## Synthetic Data

Edit `ml/hierarchy.example.json`, which defines organization and hierarchy labels. Run:

```bash
python3 -m pip install -r ml/requirements.txt
python3 ml/notebooks/generate.py --scale small --hierarchy-config ml/hierarchy.example.json
```

Repeatable generation is seeded. To remove only demo organizations and demo-mode records:

```bash
python3 ml/notebooks/generate.py --scale small --hierarchy-config ml/hierarchy.example.json --reset-demo
```

The reset option does not select operational records. Demo hierarchy names use `demo-*` organization codes.

## ML Workflows

Install ML dependencies and train all available demo models:

```bash
python3 ml/notebooks/train_all.py
```

Run inference:

```bash
python3 ml/notebooks/run_inference.py --help
```

Model artifacts are synthetic or proxy demos unless explicitly replaced with verified production data. Do not present bundled metrics as production validation. See [ML pipeline documentation](docs/ML_PIPELINE.md).

## Storage

The migration initializes the private `education-documents` bucket with a 10 MB file limit and the existing PDF, image, spreadsheet, CSV, and Word MIME types. Storage object paths must remain `schools/{school_id}/{filename}` so RLS scope checks can identify the institution.

## Checks

```bash
npm run lint
npm run build
python3 -m py_compile ml/notebooks/*.py
```

## Security and Privacy

Never commit `.env.local`, service-role keys, database dumps, personal records, or real student/teacher data. Use placeholder identities and synthetic records for public deployments. Review Supabase RLS after adding tables or functions. Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

## Known Limitations

- The baseline migration reconstructs the application contract; it cannot prove the original hosted Supabase policies or historical data.
- The analytics/settings pages may contain placeholder or incomplete behavior.
- The existing lint suite has legacy type and hook issues that should be reduced before release hardening.
- Local Supabase and external credentials are required to execute database and Storage integration tests.

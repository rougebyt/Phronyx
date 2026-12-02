# OEB Platform

OEB Platform is a web application for exploring and managing education data across the Oromia administrative hierarchy. It brings school, teacher, student, attendance, and resource information together with analytics, AI-generated advisory recommendations, and governance workflows.

The application is built for authenticated users and supports English and Afan Oromo. It can run against synthetic demo data or operational data, with the active data mode selected through configuration. The demo generator and included machine-learning scripts are intended for development and demonstration; generated records and model outputs should not be treated as official education statistics or as decisions about individual students or schools.

## What the application includes

- **Dashboard and analytics:** summary views and charts for education-system indicators.
- **Schools:** browse the school directory, inspect school details, and view facilities and operational information.
- **Teachers:** review teacher records and details, including assignment, qualification, and employment information.
- **Students:** review student records, enrollment, and student details.
- **Attendance:** view and record student attendance events.
- **Inventory:** review school resources and related resource events.
- **Documents:** upload and manage school-related documents in Supabase Storage. The uploader accepts PDF, image, spreadsheet, Word, and CSV files up to 10 MB.
- **AI insights:** review model recommendations, scores, confidence, data sufficiency notes, and feature explanations.
- **Policy simulation:** explore modeled policy scenarios using the application's simulation engine.
- **Governance:** inspect AI recommendations and decision history, including human review and overrides.
- **Monitoring:** inspect registered models, model activity, and recommendation logs.
- **Settings:** application settings intended for authorized administrators.

Navigation is filtered by the signed-in user's profile role. The roles represented in the application are super administrator, zone administrator, woreda administrator, kebele officer, school administrator, teacher, analyst, and auditor. Supabase authentication protects application routes; users are expected to be provisioned through the configured Supabase project.

## Technology

- Next.js 16 with the App Router and React 19
- TypeScript
- Supabase Auth, Postgres, and Storage
- `next-intl` localization with English (`en`) and Afan Oromo (`om`)
- Tailwind CSS 4
- TanStack Query and Recharts
- Python scripts for synthetic data generation, model training, and inference
- Scikit-learn, XGBoost, LightGBM, SHAP, pandas, and joblib for the ML workflow

## Repository layout

```text
oeb-platform/
├── src/
│   ├── app/[locale]/              # Localized pages and route layouts
│   ├── components/                # Shared layout and UI components
│   ├── config/                    # Navigation and data-mode configuration
│   ├── features/                  # Domain queries, actions, and feature UI
│   ├── i18n/                      # Locale routing and message setup
│   ├── lib/supabase/              # Browser, server, and admin clients
│   └── types/                     # Application and Supabase types
├── messages/                      # English and Afan Oromo translations
├── ml/
│   ├── artifacts/                 # Versioned model files and metadata
│   └── notebooks/                 # Generator, training, and inference scripts
└── public/                        # Static assets, PWA manifest, and service worker
```

## Requirements

- Node.js 20.9 or newer and npm
- A Supabase project configured with the tables, views, authentication profiles, policies, and storage bucket used by the application
- Python 3.10 or newer only if you plan to generate data or run the ML scripts

The application source expects its Supabase schema to already exist. This repository does not include a database migration or seed sequence, so configure the database and its reference data before expecting populated pages or running the generator. The generator also expects seeded `administrative_zones` rows (a region and zone records), reference subjects and terms, and the target event tables.

## Local application setup

Run the commands from the `oeb-platform` directory:

```bash
npm install
```

Create `oeb-platform/.env.local` with the URL and public anonymous key for your Supabase project:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
NEXT_PUBLIC_DATA_MODE=demo
```

`NEXT_PUBLIC_DATA_MODE` accepts `demo` or `operational` and defaults to `demo` when omitted. It selects the `data_mode` used by application queries. Keep demo records and operational records separated in the database and ensure the database policies enforce the intended access rules. The `NEXT_PUBLIC_` variables are included in the browser build; never put a service-role key in a `NEXT_PUBLIC_` variable.

Start the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Locale-prefixed routes use `/en/...` for English and `/om/...` for Afan Oromo. Users without a Supabase session are redirected to the sign-in page. Create or invite accounts and corresponding `user_profiles` in Supabase before signing in; the app is configured as a closed, authenticated system.

Other available scripts:

```bash
npm run build    # Create a production build
npm run start    # Serve the production build
npm run lint     # Run ESLint
```

## Data modes

The application supports two modes through `NEXT_PUBLIC_DATA_MODE`:

| Mode | Intended use |
| --- | --- |
| `demo` | Synthetic records generated for development, review, or demonstration. This is the default. |
| `operational` | Live education-system data in a separately prepared Supabase environment. |

The selected mode is applied by feature queries through `data_mode` filtering. Switching the environment variable does not create, convert, or clean up records. Configure and verify the database, policies, and data before switching modes.

## Synthetic data generator

The bundled generator is `ml/notebooks/generate.py`. It connects directly to Supabase with a service-role key and inserts synthetic data for the Oromia education hierarchy. It generates woredas and kebeles under existing zones, schools, teachers, students, attendance events, enrollment events, academic outcomes, resource events, and school data-quality scores. Names and geography are approximations for demonstration.

Set up Python dependencies from the project directory:

```bash
python -m venv .venv
source .venv/bin/activate       # Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -r ml/requirements.txt
```

Add the following server-side credentials to `oeb-platform/.env.local` for the generator. Use a disposable demo Supabase project and do not commit this file:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_SERVICE_ROLE_KEY=YOUR_SUPABASE_SERVICE_ROLE_KEY
```

Run a selected scale:

```bash
python ml/notebooks/generate.py --scale small
python ml/notebooks/generate.py --scale medium
python ml/notebooks/generate.py --scale large
```

The scale controls the number of source zones, woredas per zone, kebeles per woreda, schools per kebele, and students per school. Counts vary because schools and students are sampled within configured ranges. `small` is for quick development, `medium` for a larger demo, and `large` for heavier data-volume experiments. The script seeds its random generators for repeatable sampling, but it creates fresh UUIDs and inserts new rows on each run. It does not clear prior generated data, so rerunning it can duplicate the demo population. The `--mode` argument shown in some generator comments is not a mode switch: the script writes `data_mode="demo"` unconditionally.

The synthetic data encodes assumptions such as lower attendance at greater distances, lower attendance in rural settings, poorer performance with teacher shortages, and more missing data in rural schools. These relationships are deliberately simulated to support demos and ML workflow development; they are not evidence of causal effects in the real education system.

## Machine-learning workflow

The `ml/notebooks` directory contains scripts to train five registered models:

1. Dropout indicator
2. School performance
3. Equity gap analyzer
4. Teacher demand forecast
5. Resource allocation

Train all five in sequence:

```bash
python ml/notebooks/train_all.py
```

Individual training scripts can also be run directly, for example:

```bash
python ml/notebooks/train_dropout_indicator.py
```

Training requires the prepared Supabase schema and feature data expected by each script, along with the service-role key in `.env.local`. Scripts save model artifacts and metadata under `ml/artifacts/` and register model versions in Supabase. The repository includes versioned artifacts, but registering/training models still requires a configured database.

Run inference for all available models in dry-run mode, or select one model:

```bash
python ml/notebooks/run_inference.py --dry-run
python ml/notebooks/run_inference.py --model dropout_indicator --dry-run
```

Without `--dry-run`, inference writes recommendations to Supabase and replaces pending recommendations for the selected models. Review the script and target environment before running a write-enabled inference job. The UI presents recommendations as advisory information; final decisions are intended to remain with authorized human officials.

## Data and security notes

- Keep `.env.local` and all service-role credentials out of version control.
- The browser uses the Supabase anonymous key; server-side administrative scripts use the service-role key. The service-role key bypasses normal row-level security and must remain private.
- The app depends on Supabase authentication, profile records, database access policies, and a document storage bucket. Configure least-privilege policies for the roles and data in your environment.
- Demo data is synthetic and should remain clearly separated from operational records.
- The bundled generator uses approximate names, dates, geography, and statistical relationships. Do not interpret generated observations or generated model predictions as official findings.

## Localization

English is the default locale. Translation dictionaries live in `messages/en.json` and `messages/om.json`. Locale routing is configured in `src/i18n/routing.ts`; localized pages are under `src/app/[locale]/`.

## Further development

Feature-specific server queries and actions are grouped under `src/features/<feature>/`. Shared route layouts, navigation, providers, Supabase clients, types, and data-mode configuration live under `src/`. When adding a feature that reads demo/operational records, preserve the `data_mode` separation and role-aware access patterns used by the existing feature code.

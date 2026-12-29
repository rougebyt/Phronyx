# Development

## Frontend

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Database

Use the Supabase CLI with the included `supabase/config.toml` for a local stack, or link a fresh hosted project (`supabase link` + `supabase db push`):

```bash
supabase start
supabase db reset
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/verify_rls.sql
```

Set environment variables from `.env.example`. Operational deployments should also set `active_data_mode = 'operational'` in `public.platform_runtime_config`.

## Synthetic Data

```bash
python3 -m pip install -r ml/requirements.txt
python3 ml/notebooks/generate.py --scale small --hierarchy-config ml/hierarchy.example.json
```

Use `--reset-demo` only when demo records should be removed. It is not intended for operational records.

## Tests and Checks

```bash
npm run lint
npm test
npm run build
python3 -m py_compile ml/notebooks/*.py
```

Database integration, Storage, and live ML training require credentials and external services. Their availability is not inferred from source-only checks.

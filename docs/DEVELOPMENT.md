# Development

## Frontend

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Database

Use the Supabase CLI with a local stack or fresh project:

```bash
supabase start
supabase db reset
```

Set environment variables from `.env.example`.

## Synthetic Data

```bash
python3 -m pip install -r ml/requirements.txt
python3 ml/notebooks/generate.py --scale small --hierarchy-config ml/hierarchy.example.json
```

Use `--reset-demo` only when demo records should be removed. It is not intended for operational records.

## Tests and Checks

```bash
npm run lint
npm run build
python3 -m py_compile ml/notebooks/*.py
```

Database integration, Storage, and live ML training require credentials and external services. Their availability is not inferred from source-only checks.

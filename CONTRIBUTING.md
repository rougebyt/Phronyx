# Contributing

## Before Contributing

- Keep changes focused and preserve existing architecture.
- Do not commit secrets, personal records, institution-specific data, database dumps, or deployment credentials.
- Keep synthetic demo records separate from operational records.
- Preserve RLS and least-privilege behavior.
- Document country-neutral hierarchy assumptions.

## Local Checks

```bash
npm run lint
npm run build
python3 -m py_compile ml/notebooks/*.py
```

Supabase migrations should be tested against a fresh project or local stack before submission.

## Security

Report security vulnerabilities privately according to [SECURITY.md](SECURITY.md). Do not open public issues for exploitable vulnerabilities.

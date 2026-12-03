# Security Policy

## Reporting

Do not publish a vulnerability before maintainers have a chance to address it. Report vulnerabilities privately to [moi.drj@gmail.com](mailto:moibon.drj@gmail.com). Include affected components, reproduction steps, impact, and suggested remediation when available.

## Sensitive Configuration

- Never commit `.env.local`, Supabase service-role keys, database dumps, credentials, or private URLs.
- Browser code may use only public Supabase configuration and data-mode settings.
- Server and ML tooling must keep service-role credentials server-only.
- Synthetic demo identities must be fictional and clearly marked.

## Summary
Describe what changed and why.

## Security & RLS Checklist
- [ ] New tables or views enforce row-level security and hierarchy scope
- [ ] `data_mode` isolation (`demo` vs `operational`) is preserved
- [ ] Server Actions and routes enforce required capabilities
- [ ] No real credentials, student/teacher PII, or `.env.local` values are included

## Verification
- [ ] `npm run lint`
- [ ] `npm test`
- [ ] `npm run build`
- [ ] Python / ML checks (`py_compile`, `pytest ml/tests`) if applicable
- [ ] Migrations tested (`supabase db reset` + `scripts/verify_rls.sql`) if schema changed

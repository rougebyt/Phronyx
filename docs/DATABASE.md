# Database

## Initialization

Apply migrations with:

```bash
supabase db reset
```

The migration `20261202000000_generic_platform.sql` reconstructs the application contract. It does not import or imply the existence of any production institution or records.

## Core Tables

- Organizations and hierarchy: `organizations`, `organizational_levels`, `organizational_units`
- Authorization: `user_profiles`
- Education entities: `schools`, `teachers`, `students`
- Events: `attendance_events`, `enrollment_events`, `academic_outcome_events`, `resource_events`, `teacher_assignment_events`
- Quality: `data_quality_scores`
- ML: `model_registry`, `model_metrics`, `model_drift_logs`
- Governance: `ai_recommendations`, `ai_decision_logs`

## Role and Scope

Role and hierarchy scope are separate. Profile fields are:

- `role`: what the user may do
- `organization_id`: organization-wide scope
- `unit_id`: hierarchical root scope
- `school_id`: institution scope

RLS policies should be reviewed whenever a new table or function is introduced.

## Storage

Bucket: `education-documents` (private, 10 MB limit). Accepted MIME types are PDF, JPEG, PNG, WebP, Excel, CSV, and Word.

## Migration Safety

The migration is additive and intended for a fresh project. It does not convert existing fixed-zone schemas automatically. Migrating an existing database requires a reviewed, reversible compatibility migration that preserves existing IDs and records.

# Database

## Initialization

Apply migrations with:

```bash
supabase db reset
```

The migrations reconstruct the application contract and the ML feature views. They do not import or imply the existence of any production institution or records.

## Core Tables

- Organizations and hierarchy: `organizations`, `organizational_levels`, `organizational_units`
- Authorization: `user_profiles`
- Education entities: `schools`, `teachers`, `students`
- Events: `attendance_events`, `enrollment_events`, `academic_outcome_events`, `resource_events`, `teacher_assignment_events`
- Quality: `data_quality_scores`
- ML: `model_registry`, `model_metrics`, `model_drift_logs`, `ai_recommendations`
- Governance: `ai_recommendations`, `ai_decision_logs`

## ML Feature Views

Migration `20261204000000_ml_feature_views.sql` creates `mv_dropout_risk_features` and `mv_school_aggregate_features` as regular, security-invoker SQL views over the education tables. The `mv_` prefix is retained for compatibility with existing application and training queries; these are not materialized views and do not need refreshing. Existing row-level security on the underlying tables applies when authenticated users query them.

The same migration adds `model_registry.artifact_path` for the local/offline inference runner and `ai_recommendations.raw_output` for storing model-specific raw predictions. Follow-up migration `20261205000000_model_registry_data_mode.sql` makes model versions unique per data mode so demo and operational registrations remain isolated. Keep model files available at their registered paths in whichever environment runs inference.

Migration `20261229000000_consistency_governance_and_aggregates.sql` adds `student_feature_base` (which includes dropped-out students), `feature_anchor_dates`, recommendation review metadata, the atomic `decide_recommendations()` function, enrollment and assignment history triggers, and aggregation RPCs used by the dashboards.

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

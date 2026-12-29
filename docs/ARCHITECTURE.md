# Architecture

## Application

The Next.js App Router serves server components and server actions. Domain features live under `src/features`; UI shells live under `src/components`; Supabase access is isolated in `src/lib/supabase`.

Authentication is handled by Supabase SSR. `src/proxy.ts` redirects unauthenticated requests to `/sign-in` and returns 401 for API routes. The database remains the authorization authority through Row Level Security.

## Hierarchy

`organizations` owns configurable `organizational_levels` and `organizational_units`. Units form an arbitrary-depth parent-child tree. Institutions reference a unit. User profiles carry role, organization, unit, and institution scope independently.

The recursive `unit_is_within_scope(root_unit_id, candidate_unit_id)` function is used to determine whether a candidate unit is below a user's root unit. `visible_school_ids()` centralizes institution visibility for RLS.

## Data Modes

Every mutable operational entity includes `data_mode` where it carries records. `NEXT_PUBLIC_DATA_MODE` selects the application filter. Synthetic reset operations target only demo rows or demo organization codes.

## AI and Governance

Model registrations, recommendations, recommendation decisions, drift logs, and metrics are separate tables. AI recommendations remain advisory. Decisions go through `decide_recommendations()`, which updates the status and writes the audit log in one transaction. Only watch and urgent items are queued for review.

## Storage

Documents are stored as `schools/{school_id}/{filename}` in the private `education-documents` bucket. Storage policies derive institution scope from the path and `visible_school_ids()`.

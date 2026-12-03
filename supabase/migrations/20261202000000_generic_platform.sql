-- Generic education platform base schema
-- Reconstructed from the application typed contract. No production records are seeded.

create type data_mode as enum ('demo', 'operational');
create type user_role as enum ('super_admin', 'organization_admin', 'unit_admin', 'institution_admin', 'teacher', 'analyst', 'auditor');
create type school_type as enum ('primary', 'secondary', 'preparatory', 'tvet', 'special_needs', 'informal');
create type operational_status as enum ('active', 'inactive', 'under_construction', 'merged', 'closed');
create type gender as enum ('male', 'female', 'not_specified');
create type qualification_level as enum ('certificate', 'diploma', 'degree', 'masters', 'phd');
create type employment_status as enum ('permanent', 'contract', 'volunteer', 'on_leave', 'terminated');
create type enrollment_status as enum ('enrolled', 'transferred_in', 'transferred_out', 'dropped_out', 'graduated', 'deceased');
create type attendance_status as enum ('present', 'absent', 'late', 'excused');
create type resource_event_type as enum ('delivery', 'issue', 'transfer', 'maintenance', 'loss', 'return');
create type recommendation_status as enum ('pending_review', 'approved', 'overridden', 'dismissed', 'expired');
create type decision_type as enum ('approved', 'overridden', 'dismissed');
create type training_source as enum ('synthetic', 'proxy', 'real');

create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table organizational_levels (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  name text not null,
  label text not null,
  sort_order integer not null,
  is_active boolean not null default true,
  unique (organization_id, sort_order),
  unique (organization_id, name)
);

create table organizational_units (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  parent_unit_id uuid references organizational_units(id),
  level_id uuid not null references organizational_levels(id),
  name text not null,
  code text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, code)
);

create table user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role user_role not null,
  organization_id uuid references organizations(id),
  unit_id uuid references organizational_units(id),
  school_id uuid,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table schools (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references organizational_units(id),
  name text not null,
  alternate_name text,
  school_type school_type not null default 'primary',
  operational_status operational_status not null default 'active',
  emis_code text,
  latitude double precision,
  longitude double precision,
  established_year integer,
  total_classrooms integer,
  has_electricity boolean,
  has_water boolean,
  has_latrine boolean,
  data_mode data_mode not null default 'demo',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table user_profiles add constraint user_profiles_school_id_fkey foreign key (school_id) references schools(id) on delete set null;

create table teachers (
  id uuid primary key default gen_random_uuid(),
  user_profile_id uuid references user_profiles(id),
  assigned_school_id uuid not null references schools(id),
  full_name text not null,
  gender gender not null default 'not_specified',
  birth_year integer,
  qualification_level qualification_level,
  subject_specialization text,
  secondary_subjects text[],
  employment_status employment_status not null default 'permanent',
  years_of_experience integer,
  is_active boolean not null default true,
  data_mode data_mode not null default 'demo',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id),
  full_name text not null,
  gender gender not null default 'not_specified',
  birth_year integer,
  grade_level integer not null,
  enrollment_status enrollment_status not null default 'enrolled',
  enrollment_date date not null,
  distance_to_school_km double precision,
  data_mode data_mode not null default 'demo',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table attendance_events (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id),
  school_id uuid not null references schools(id),
  event_date date not null,
  status attendance_status not null,
  recorded_by uuid references user_profiles(id),
  source text not null default 'manual',
  notes text,
  data_mode data_mode not null default 'demo',
  created_at timestamptz not null default now(),
  unique (student_id, event_date)
);

create table enrollment_events (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id),
  school_id uuid not null references schools(id),
  event_type text not null,
  event_date date not null,
  previous_school_id uuid references schools(id),
  new_school_id uuid references schools(id),
  grade_level integer,
  recorded_by uuid references user_profiles(id),
  data_mode data_mode not null default 'demo',
  created_at timestamptz not null default now()
);

create table academic_outcome_events (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id),
  school_id uuid not null references schools(id),
  term_id text not null,
  subject_id text not null,
  grade text,
  score double precision,
  is_absent boolean not null default false,
  recorded_by uuid references user_profiles(id),
  data_mode data_mode not null default 'demo',
  created_at timestamptz not null default now()
);

create table resource_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id),
  resource_type text not null,
  event_type resource_event_type not null,
  quantity integer not null,
  unit text,
  event_date date not null,
  notes text,
  recorded_by uuid references user_profiles(id),
  data_mode data_mode not null default 'demo',
  created_at timestamptz not null default now()
);

create table teacher_assignment_events (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references teachers(id),
  school_id uuid not null references schools(id),
  effective_date date not null,
  end_date date,
  assignment_type text,
  data_mode data_mode not null default 'demo',
  created_at timestamptz not null default now()
);

create type quality_trigger as enum ('scheduled', 'manual', 'ingestion', 'model');

create table data_quality_scores (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id uuid not null,
  completeness_score double precision not null,
  freshness_score double precision not null,
  consistency_score double precision not null,
  composite_score double precision,
  missing_fields text[],
  staleness_days integer,
  flags jsonb,
  trigger quality_trigger not null default 'scheduled',
  scored_at timestamptz not null default now(),
  data_mode data_mode not null default 'demo'
);

create table model_registry (
  id uuid primary key default gen_random_uuid(),
  model_name text not null,
  model_version text not null,
  description text,
  training_source training_source not null,
  data_mode data_mode not null,
  feature_columns text[] not null default '{}',
  target_variable text not null,
  algorithm text not null,
  accuracy_score double precision,
  f1_score double precision,
  roc_auc double precision,
  is_active boolean not null default true,
  training_rows integer,
  training_date timestamptz not null default now(),
  deployed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (model_name, model_version)
);

create table ai_recommendations (
  id uuid primary key default gen_random_uuid(),
  model_id uuid not null references model_registry(id),
  entity_type text not null,
  entity_id uuid not null,
  score double precision not null,
  confidence double precision not null,
  confidence_band_low double precision,
  confidence_band_high double precision,
  shap_drivers jsonb not null default '[]',
  data_sufficiency_note text,
  completeness_at_inference double precision,
  status recommendation_status not null default 'pending_review',
  generated_at timestamptz not null default now(),
  expires_at timestamptz,
  data_mode data_mode not null default 'demo'
);

create table ai_decision_logs (
  id uuid primary key default gen_random_uuid(),
  recommendation_id uuid not null references ai_recommendations(id),
  decided_by uuid not null references user_profiles(id),
  decision decision_type not null,
  justification text not null,
  override_reason text,
  decided_at timestamptz not null default now()
);

create table model_drift_logs (
  id uuid primary key default gen_random_uuid(),
  model_id uuid not null references model_registry(id),
  detected_at timestamptz not null default now(),
  metric_name text not null,
  baseline_value double precision,
  observed_value double precision,
  drift_score double precision,
  severity text,
  details jsonb not null default '{}',
  data_mode data_mode not null default 'demo'
);

create table model_metrics (
  id uuid primary key default gen_random_uuid(),
  model_id uuid not null references model_registry(id),
  metric_name text not null,
  metric_value double precision not null,
  measured_at timestamptz not null default now(),
  data_mode data_mode not null default 'demo'
);

create or replace function current_user_profile() returns user_profiles language sql stable security definer set search_path = public as $$
  select p from user_profiles p where p.id = auth.uid()
$$;

create or replace function unit_is_within_scope(root_unit_id uuid, candidate_unit_id uuid) returns boolean language sql stable security definer set search_path = public as $$
  with recursive tree as (
    select id, parent_unit_id from organizational_units where id = root_unit_id
    union all
    select u.id, u.parent_unit_id from organizational_units u join tree t on u.parent_unit_id = t.id
  )
  select exists(select 1 from tree where id = candidate_unit_id)
$$;

create or replace function visible_school_ids() returns uuid[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(s.id), '{}')
  from schools s
  join user_profiles p on p.id = auth.uid()
  where p.role = 'super_admin'
     or (p.role = 'organization_admin' and s.unit_id in (select id from organizational_units u where u.organization_id = p.organization_id))
     or (p.unit_id is not null and unit_is_within_scope(p.unit_id, s.unit_id))
     or (p.role = 'institution_admin' and s.id = p.school_id)
     or (p.role = 'teacher' and s.id = p.school_id)
$$;

alter table organizations enable row level security;
alter table organizational_levels enable row level security;
alter table organizational_units enable row level security;
alter table user_profiles enable row level security;
alter table schools enable row level security;
alter table teachers enable row level security;
alter table students enable row level security;
alter table attendance_events enable row level security;
alter table enrollment_events enable row level security;
alter table academic_outcome_events enable row level security;
alter table resource_events enable row level security;
alter table teacher_assignment_events enable row level security;
alter table data_quality_scores enable row level security;
alter table model_registry enable row level security;
alter table ai_recommendations enable row level security;
alter table ai_decision_logs enable row level security;
alter table model_drift_logs enable row level security;
alter table model_metrics enable row level security;

create policy user_profile_self on user_profiles for select using (id = auth.uid());
create policy organizations_read on organizations for select using (auth.uid() is not null);
create policy levels_read on organizational_levels for select using (auth.uid() is not null);
create policy units_read on organizational_units for select using (auth.uid() is not null);

create policy schools_scope on schools for select using (id = any(visible_school_ids()));
create policy teachers_scope on teachers for select using (assigned_school_id = any(visible_school_ids()));
create policy students_scope on students for select using (school_id = any(visible_school_ids()));
create policy attendance_scope on attendance_events for select using (school_id = any(visible_school_ids()));
create policy enrollment_scope on enrollment_events for select using (school_id = any(visible_school_ids()));
create policy academic_scope on academic_outcome_events for select using (school_id = any(visible_school_ids()));
create policy resource_scope on resource_events for select using (school_id = any(visible_school_ids()));
create policy assignment_scope on teacher_assignment_events for select using (school_id = any(visible_school_ids()));
create policy quality_scope on data_quality_scores for select using (
  (entity_type = 'school' and entity_id = any(visible_school_ids()))
  or entity_type <> 'school'
);

create policy model_read on model_registry for select using (auth.uid() is not null);
create policy drift_read on model_drift_logs for select using (auth.uid() is not null);
create policy metrics_read on model_metrics for select using (auth.uid() is not null);
create policy recommendations_read on ai_recommendations for select using (auth.uid() is not null);
create policy decision_read on ai_decision_logs for select using (auth.uid() is not null);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('education-documents', 'education-documents', false, 10485760,
  array['application/pdf','image/jpeg','image/png','image/webp','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.ms-excel','text/csv','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/msword'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy education_documents_read on storage.objects for select using (
  bucket_id = 'education-documents'
  and split_part(name, '/', 1) = 'schools'
  and split_part(name, '/', 2)::uuid = any(visible_school_ids())
);
create policy education_documents_insert on storage.objects for insert with check (
  bucket_id = 'education-documents'
  and split_part(name, '/', 1) = 'schools'
  and split_part(name, '/', 2)::uuid = any(visible_school_ids())
);
create policy education_documents_update on storage.objects for update using (
  bucket_id = 'education-documents'
  and split_part(name, '/', 1) = 'schools'
  and split_part(name, '/', 2)::uuid = any(visible_school_ids())
);
create policy education_documents_delete on storage.objects for delete using (
  bucket_id = 'education-documents'
  and split_part(name, '/', 1) = 'schools'
  and split_part(name, '/', 2)::uuid = any(visible_school_ids())
);

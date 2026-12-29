-- Reproducible RLS, Multi-Branch Scope, Data Mode Isolation, Storage, Model Ownership,
-- Audit Immutability, and Transactional Demo Reset Verification
-- Run against a local Supabase instance (`supabase start` + `supabase db reset`)
-- via `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/verify_rls.sql`.

begin;

do $$
declare
  v_org1 uuid;
  v_org2 uuid;
  v_org_demo_conflict uuid;
  v_org_demo_clean uuid;
  v_lvl_region uuid;
  v_lvl_zone uuid;
  v_reg1 uuid;
  v_reg2 uuid;
  v_zone1a uuid;
  v_zone2a uuid;
  v_sch1a_demo uuid;
  v_sch1a_op uuid;
  v_sch2a_demo uuid;
  v_org2_unit uuid;
  v_demo_clean_unit uuid;
  v_demo_conflict_unit uuid;
  v_demo_clean_school uuid;
  v_demo_conflict_op_school uuid;
  v_admin_zone1a uuid := gen_random_uuid();
  v_org2_admin uuid := gen_random_uuid();
  v_org2_analyst uuid := gen_random_uuid();
  v_teacher_sch1a uuid := gen_random_uuid();
  v_demo_user uuid := gen_random_uuid();
  v_model_shared uuid;
  v_model_org1 uuid;
  v_model_org2 uuid;
  v_model_op uuid;
  v_reco_id uuid;
  v_log_id uuid;
  v_visible_count integer;
  v_org_count integer;
  v_unit_count integer;
  v_model_count integer;
  v_storage_count integer;
  v_rejected boolean;
  v_reset_result jsonb;
begin
  insert into organizations (name, code) values ('RLS Test Org 1', 'rls-test-org-1') returning id into v_org1;
  insert into organizations (name, code) values ('RLS Test Org 2', 'rls-test-org-2') returning id into v_org2;

  insert into organizational_levels (organization_id, name, label, sort_order)
  values (v_org1, 'region', 'Region', 0) returning id into v_lvl_region;
  insert into organizational_levels (organization_id, name, label, sort_order)
  values (v_org1, 'zone', 'Zone', 1) returning id into v_lvl_zone;

  declare v_org2_lvl uuid;
  begin
    insert into organizational_levels (organization_id, name, label, sort_order)
    values (v_org2, 'region', 'Region', 0) returning id into v_org2_lvl;
    insert into organizational_units (organization_id, level_id, name, code)
    values (v_org2, v_org2_lvl, 'Org 2 Root', 'ORG2-R') returning id into v_org2_unit;
  end;

  insert into organizational_units (organization_id, level_id, name, code)
  values (v_org1, v_lvl_region, 'Region 1', 'R1') returning id into v_reg1;
  insert into organizational_units (organization_id, level_id, name, code)
  values (v_org1, v_lvl_region, 'Region 2', 'R2') returning id into v_reg2;

  insert into organizational_units (organization_id, parent_unit_id, level_id, name, code)
  values (v_org1, v_reg1, v_lvl_zone, 'Zone 1A', 'Z1A') returning id into v_zone1a;
  insert into organizational_units (organization_id, parent_unit_id, level_id, name, code)
  values (v_org1, v_reg2, v_lvl_zone, 'Zone 2A', 'Z2A') returning id into v_zone2a;

  insert into schools (unit_id, name, data_mode) values (v_zone1a, 'School 1A Demo', 'demo') returning id into v_sch1a_demo;
  insert into schools (unit_id, name, data_mode) values (v_zone1a, 'School 1A Op', 'operational') returning id into v_sch1a_op;
  insert into schools (unit_id, name, data_mode) values (v_zone2a, 'School 2A Demo', 'demo') returning id into v_sch2a_demo;

  insert into auth.users (id, email) values (v_admin_zone1a, 'zone1a@example.test');
  insert into auth.users (id, email) values (v_org2_admin, 'org2admin@example.test');
  insert into auth.users (id, email) values (v_org2_analyst, 'org2analyst@example.test');
  insert into auth.users (id, email) values (v_teacher_sch1a, 'teacher1a@example.test');
  insert into auth.users (id, email) values (v_demo_user, 'demouser@example.test');

  insert into user_profiles (id, full_name, role, organization_id, unit_id, capability_grants, is_active)
  values (v_admin_zone1a, 'Zone 1A Admin', 'unit_admin', v_org1, v_zone1a, array['documents:view', 'documents:write'], true);
  insert into user_profiles (id, full_name, role, organization_id, is_active)
  values (v_org2_admin, 'Org 2 Admin', 'organization_admin', v_org2, true);
  insert into user_profiles (id, full_name, role, organization_id, is_active)
  values (v_org2_analyst, 'Org 2 Analyst', 'analyst', v_org2, true);
  insert into user_profiles (id, full_name, role, organization_id, unit_id, school_id, is_active)
  values (v_teacher_sch1a, 'Teacher 1A', 'teacher', v_org1, v_zone1a, v_sch1a_demo, true);

  -- Storage seed objects across modes & branches
  insert into storage.objects (bucket_id, name) values
    ('education-documents', format('schools/%s/demo-doc.pdf', v_sch1a_demo)),
    ('education-documents', format('schools/%s/op-secret.pdf', v_sch1a_op)),
    ('education-documents', format('schools/%s/sibling-doc.pdf', v_sch2a_demo));

  -- Shared baseline model + organization-scoped models
  insert into model_registry (model_name, model_version, training_source, data_mode, target_variable, algorithm, organization_id)
  values ('dropout_indicator', 'test-rls-shared', 'synthetic', 'demo', 'dropped_out', 'xgboost', null)
  returning id into v_model_shared;

  insert into model_registry (model_name, model_version, training_source, data_mode, target_variable, algorithm, organization_id)
  values ('dropout_indicator', 'test-rls-org1', 'real', 'demo', 'dropped_out', 'xgboost', v_org1)
  returning id into v_model_org1;

  insert into model_registry (model_name, model_version, training_source, data_mode, target_variable, algorithm, organization_id)
  values ('dropout_indicator', 'test-rls-org2', 'real', 'demo', 'dropped_out', 'xgboost', v_org2)
  returning id into v_model_org2;

  insert into model_registry (model_name, model_version, training_source, data_mode, target_variable, algorithm, organization_id)
  values ('dropout_indicator', 'test-rls-op', 'real', 'operational', 'dropped_out', 'xgboost', v_org1)
  returning id into v_model_op;

  insert into model_metrics (model_id, metric_name, metric_value, data_mode) values
    (v_model_org1, 'roc_auc', 0.91, 'demo'),
    (v_model_org2, 'roc_auc', 0.88, 'demo');

  insert into model_drift_logs (model_id, metric_name, baseline_value, observed_value, drift_score, severity, data_mode) values
    (v_model_org1, 'attendance_rate', 0.85, 0.80, 0.12, 'low', 'demo'),
    (v_model_org2, 'attendance_rate', 0.86, 0.72, 0.31, 'high', 'demo');

  insert into ai_recommendations (model_id, entity_type, entity_id, score, confidence, data_mode)
  values (v_model_shared, 'school', v_sch1a_demo, 75, 0.9, 'demo')
  returning id into v_reco_id;

  insert into ai_decision_logs (recommendation_id, decided_by, decision, justification)
  values (v_reco_id, v_admin_zone1a, 'approved', 'Initial RLS verification log entry.')
  returning id into v_log_id;

  -- Verify audit log immutability trigger rejects direct UPDATE & DELETE
  v_rejected := false;
  begin
    update ai_decision_logs set justification = 'tampered' where id = v_log_id;
  exception
    when raise_exception then
      v_rejected := true;
  end;
  if not v_rejected then
    raise exception 'Expected immutability trigger to reject UPDATE on ai_decision_logs';
  end if;

  v_rejected := false;
  begin
    delete from ai_decision_logs where id = v_log_id;
  exception
    when raise_exception then
      v_rejected := true;
  end;
  if not v_rejected then
    raise exception 'Expected immutability trigger to reject direct DELETE on ai_decision_logs';
  end if;

  -- Impersonate Zone 1A admin under authenticated role (demo runtime mode active)
  perform set_config('request.jwt.claim.sub', v_admin_zone1a::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;

  -- 1. Must see ONLY School 1A Demo (NOT School 1A Op across data_mode, NOT School 2A Demo across branches)
  select count(*) into v_visible_count from schools where id in (v_sch1a_demo, v_sch1a_op, v_sch2a_demo);
  if v_visible_count <> 1 then
    raise exception 'Expected Zone 1A admin to see 1 demo school in scope, saw %', v_visible_count;
  end if;

  if can_manage_unit(v_zone2a) then
    raise exception 'Zone 1A admin must not manage sibling Zone 2A';
  end if;

  -- 2. Tenant organization & sibling unit isolation
  select count(*) into v_org_count from organizations where id in (v_org1, v_org2);
  if v_org_count <> 1 then
    raise exception 'Expected Zone 1A admin to see only own organization, saw %', v_org_count;
  end if;

  select count(*) into v_unit_count from organizational_units where id in (v_reg1, v_zone1a, v_reg2, v_zone2a, v_org2_unit);
  if v_unit_count <> 2 then
    raise exception 'Expected Zone 1A admin to see ancestor Region 1 + Zone 1A only (2 units), saw %', v_unit_count;
  end if;

  -- 3. Default unit_admin does not hold monitoring:view
  select count(*) into v_model_count from model_drift_logs;
  if v_model_count <> 0 or has_capability('monitoring:view') then
    raise exception 'Default unit_admin must not have monitoring:view capability';
  end if;

  -- 4. Storage RLS enforces data_mode, school visibility, and safe UUID path validation
  select count(*) into v_storage_count
  from storage.objects
  where bucket_id = 'education-documents'
    and name in (
      format('schools/%s/demo-doc.pdf', v_sch1a_demo),
      format('schools/%s/op-secret.pdf', v_sch1a_op),
      format('schools/%s/sibling-doc.pdf', v_sch2a_demo)
    );
  if v_storage_count <> 1 then
    raise exception 'Expected Zone 1A admin to read only 1 storage object in demo scope, saw %', v_storage_count;
  end if;

  v_rejected := false;
  begin
    insert into storage.objects (bucket_id, name)
    values ('education-documents', format('schools/%s/cross-mode.pdf', v_sch1a_op));
  exception
    when insufficient_privilege then
      v_rejected := true;
  end;
  if not v_rejected then
    raise exception 'Expected Storage RLS to reject upload to operational school while active mode is demo';
  end if;

  v_rejected := false;
  begin
    insert into storage.objects (bucket_id, name)
    values ('education-documents', 'schools/not-a-uuid/bad.pdf');
  exception
    when insufficient_privilege then
      v_rejected := true;
  end;
  if not v_rejected then
    raise exception 'Expected Storage RLS to reject malformed non-UUID path cleanly without cast error';
  end if;

  v_rejected := false;
  begin
    update storage.objects
    set name = format('schools/%s/moved.pdf', v_sch1a_op)
    where bucket_id = 'education-documents'
      and name = format('schools/%s/demo-doc.pdf', v_sch1a_demo);
  exception
    when insufficient_privilege then
      v_rejected := true;
  end;
  if not v_rejected then
    raise exception 'Expected Storage UPDATE WITH CHECK to prevent moving demo object to operational school path';
  end if;

  -- 4b. Atomic decisions and history triggers
  insert into students (school_id, full_name, grade_level, enrollment_date, data_mode)
  values (v_sch1a_demo, 'RLS Student', 3, current_date, 'demo');
  if not exists (select 1 from enrollment_events where school_id = v_sch1a_demo and event_type = 'initial_enrollment') then
    raise exception 'Expected enrollment history to be written with the student';
  end if;

  v_rejected := false;
  begin
    update ai_recommendations set score = 1 where id = v_reco_id;
  exception
    when insufficient_privilege then v_rejected := true;
  end;
  if not v_rejected then
    raise exception 'Reviewers must not be able to edit recommendation scores';
  end if;

  reset role;
  perform set_config('request.jwt.claim.sub', '', true);
  declare v_reco2 uuid;
  begin
    insert into ai_recommendations (model_id, entity_type, entity_id, score, confidence, data_mode)
    values (v_model_shared, 'school', v_sch1a_demo, 80, 0.9, 'demo') returning id into v_reco2;
    perform set_config('request.jwt.claim.sub', v_org2_admin::text, true);
    set local role authenticated;
    v_rejected := false;
    begin
      perform decide_recommendations(array[v_reco2], 'approved', 'Cross tenant decision attempt');
    exception when raise_exception then v_rejected := true;
    end;
    if not v_rejected then raise exception 'Out-of-scope decisions must be rejected'; end if;
    if exists (select 1 from ai_decision_logs where id = v_log_id) then
      raise exception 'Decision logs must not be visible across tenants';
    end if;

    perform set_config('request.jwt.claim.sub', v_admin_zone1a::text, true);
    perform decide_recommendations(array[v_reco2], 'approved', 'Verified atomic decision');
    set constraints all immediate;
    if not exists (select 1 from ai_recommendations where id = v_reco2 and status = 'approved')
       or not exists (select 1 from ai_decision_logs where recommendation_id = v_reco2) then
      raise exception 'Expected atomic decision to update status and log';
    end if;
    set constraints all deferred;
  end;

  -- 5. Model registry & monitoring organization_id ownership isolation
  perform set_config('request.jwt.claim.sub', v_org2_admin::text, true);
  select count(*) into v_model_count from model_registry where id in (v_model_shared, v_model_org1, v_model_org2);
  if v_model_count <> 2 then
    raise exception 'Expected Org 2 admin to see shared baseline + own Org 2 model (2), saw %', v_model_count;
  end if;

  -- Impersonate Org 2 Analyst (holds monitoring:view capability)
  perform set_config('request.jwt.claim.sub', v_org2_analyst::text, true);
  select count(*) into v_model_count from model_metrics where model_id in (v_model_org1, v_model_org2);
  if v_model_count <> 1 then
    raise exception 'Expected Org 2 analyst to see only Org 2 model_metrics (1), saw %', v_model_count;
  end if;

  select count(*) into v_model_count from model_drift_logs where model_id in (v_model_org1, v_model_org2);
  if v_model_count <> 1 then
    raise exception 'Expected Org 2 analyst to see only Org 2 model_drift_logs (1), saw %', v_model_count;
  end if;

  -- 6. Impersonate School 1A teacher
  perform set_config('request.jwt.claim.sub', v_teacher_sch1a::text, true);
  select count(*) into v_visible_count from schools where id in (v_sch1a_demo, v_sch1a_op, v_sch2a_demo);
  if v_visible_count <> 1 then
    raise exception 'Expected Teacher 1A to see 1 school, saw %', v_visible_count;
  end if;

  if has_capability('students:write') or has_capability('governance:decide') then
    raise exception 'Default teacher must not hold students:write or governance:decide';
  end if;

  select count(*) into v_model_count from model_registry where id in (v_model_shared, v_model_org1);
  if v_model_count <> 0 then
    raise exception 'Teacher must not be able to read model_registry directly';
  end if;

  if exists (select 1 from ai_recommendations where id = v_reco_id)
     or exists (select 1 from ai_decision_logs where id = v_log_id) then
    raise exception 'Teacher must not read AI recommendations or decision logs';
  end if;

  -- 7. Atomic reset_demo_data(): reset privileges back to owner and test both abort and clean reset
  reset role;
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.role', '', true);

  -- Create mixed demo-* organization containing an operational school
  insert into organizations (name, code) values ('Demo Mixed Org', 'demo-mixed-test') returning id into v_org_demo_conflict;
  declare v_lvl_conflict uuid;
  begin
    insert into organizational_levels (organization_id, name, label, sort_order)
    values (v_org_demo_conflict, 'district', 'District', 0) returning id into v_lvl_conflict;
    insert into organizational_units (organization_id, level_id, name, code)
    values (v_org_demo_conflict, v_lvl_conflict, 'Mixed Unit', 'MIX-1') returning id into v_demo_conflict_unit;
  end;
  insert into schools (unit_id, name, data_mode)
  values (v_demo_conflict_unit, 'Mixed Operational School', 'operational')
  returning id into v_demo_conflict_op_school;

  v_rejected := false;
  begin
    perform public.reset_demo_data();
  exception
    when raise_exception then
      v_rejected := true;
  end;
  if not v_rejected then
    raise exception 'Expected reset_demo_data() to abort when a demo-* organization contains operational schools';
  end if;

  -- Verify ZERO partial deletions occurred during aborted reset
  if not exists (select 1 from schools where id = v_sch1a_demo)
     or not exists (select 1 from ai_recommendations where id = v_reco_id)
     or not exists (select 1 from ai_decision_logs where id = v_log_id) then
    raise exception 'Expected zero partial demo deletions after aborted reset_demo_data()';
  end if;

  -- Remove conflicting demo-* mixed org and test clean reset on demo-clean org + preserved operational school
  delete from schools where id = v_demo_conflict_op_school;
  delete from organizations where id = v_org_demo_conflict;

  insert into organizations (name, code) values ('Demo Clean Org', 'demo-clean-test') returning id into v_org_demo_clean;
  declare v_lvl_clean uuid;
  begin
    insert into organizational_levels (organization_id, name, label, sort_order)
    values (v_org_demo_clean, 'district', 'District', 0) returning id into v_lvl_clean;
    insert into organizational_units (organization_id, level_id, name, code)
    values (v_org_demo_clean, v_lvl_clean, 'Clean Unit', 'CLN-1') returning id into v_demo_clean_unit;
  end;
  insert into schools (unit_id, name, data_mode)
  values (v_demo_clean_unit, 'Clean Demo School', 'demo')
  returning id into v_demo_clean_school;

  insert into user_profiles (id, full_name, role, organization_id, unit_id, school_id, is_active)
  values (v_demo_user, 'Demo Assigned User', 'unit_admin', v_org_demo_clean, v_demo_clean_unit, v_demo_clean_school, true);

  v_reset_result := public.reset_demo_data();

  if exists (select 1 from schools where data_mode = 'demo')
     or exists (select 1 from model_registry where data_mode = 'demo')
     or exists (select 1 from organizations where id = v_org_demo_clean)
     or exists (select 1 from ai_decision_logs where id = v_log_id) then
    raise exception 'Expected clean reset_demo_data() to delete demo data, demo models, and demo-* orgs cleanly';
  end if;

  if not exists (select 1 from schools where id = v_sch1a_op)
     or not exists (select 1 from model_registry where id = v_model_op)
     or not exists (select 1 from organizations where id = v_org1)
     or not exists (select 1 from organizations where id = v_org2) then
    raise exception 'Expected operational schools, operational models, and unrelated organizations to remain intact after reset_demo_data()';
  end if;

  if not exists (
    select 1 from user_profiles
    where id = v_demo_user
      and organization_id is null
      and unit_id is null
      and school_id is null
  ) then
    raise exception 'Expected user_profiles referencing deleted demo org/unit/school to be preserved and safely detached';
  end if;
end $$;

rollback;

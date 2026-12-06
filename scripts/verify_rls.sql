-- Reproducible RLS, Multi-Branch Scope, Data Mode Isolation, Capability & Immutability Verification
-- Run against a local Supabase instance (`supabase start` + `supabase db reset`)
-- via `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/verify_rls.sql`.

begin;

do $$
declare
  v_org1 uuid;
  v_org2 uuid;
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
  v_admin_zone1a uuid := gen_random_uuid();
  v_teacher_sch1a uuid := gen_random_uuid();
  v_model_id uuid;
  v_reco_id uuid;
  v_log_id uuid;
  v_visible_count integer;
  v_org_count integer;
  v_unit_count integer;
  v_model_count integer;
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
  insert into auth.users (id, email) values (v_teacher_sch1a, 'teacher1a@example.test');

  insert into user_profiles (id, full_name, role, organization_id, unit_id, is_active)
  values (v_admin_zone1a, 'Zone 1A Admin', 'unit_admin', v_org1, v_zone1a, true);
  insert into user_profiles (id, full_name, role, organization_id, unit_id, school_id, is_active)
  values (v_teacher_sch1a, 'Teacher 1A', 'teacher', v_org1, v_zone1a, v_sch1a_demo, true);

  insert into model_registry (model_name, model_version, training_source, data_mode, target_variable, algorithm)
  values ('dropout_indicator', 'test-rls-1', 'synthetic', 'demo', 'dropped_out', 'xgboost')
  returning id into v_model_id;

  insert into ai_recommendations (model_id, entity_type, entity_id, score, confidence, data_mode)
  values (v_model_id, 'school', v_sch1a_demo, 75, 0.9, 'demo')
  returning id into v_reco_id;

  insert into ai_decision_logs (recommendation_id, decided_by, decision, justification)
  values (v_reco_id, v_admin_zone1a, 'approved', 'Initial RLS verification log entry.')
  returning id into v_log_id;

  -- Verify audit log immutability trigger rejects updates/deletes
  declare v_rejected boolean := false;
  begin
    begin
      update ai_decision_logs set justification = 'tampered' where id = v_log_id;
    exception
      when raise_exception then
        v_rejected := true;
    end;
    if not v_rejected then
      raise exception 'Expected immutability trigger to reject UPDATE on ai_decision_logs';
    end if;
  end;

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

  -- Impersonate School 1A teacher
  perform set_config('request.jwt.claim.sub', v_teacher_sch1a::text, true);
  select count(*) into v_visible_count from schools where id in (v_sch1a_demo, v_sch1a_op, v_sch2a_demo);
  if v_visible_count <> 1 then
    raise exception 'Expected Teacher 1A to see 1 school, saw %', v_visible_count;
  end if;

  if has_capability('students:write') or has_capability('governance:decide') then
    raise exception 'Default teacher must not hold students:write or governance:decide';
  end if;

  -- Teacher lacks ai:view/governance:view/monitoring:view so model_registry is hidden
  select count(*) into v_model_count from model_registry where id = v_model_id;
  if v_model_count <> 0 then
    raise exception 'Teacher must not be able to read model_registry directly';
  end if;
end $$;

rollback;

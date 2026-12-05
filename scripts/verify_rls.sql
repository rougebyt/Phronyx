-- Reproducible RLS & Multi-Branch Scope Verification Script
-- Run against a local Supabase instance (`supabase start` + `supabase db reset`)
-- via `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/verify_rls.sql`.

begin;

do $$
declare
  v_org_id uuid;
  v_lvl_region uuid;
  v_lvl_zone uuid;
  v_reg1 uuid;
  v_reg2 uuid;
  v_zone1a uuid;
  v_zone2a uuid;
  v_sch1a uuid;
  v_sch2a uuid;
  v_admin_zone1a uuid := gen_random_uuid();
  v_teacher_sch1a uuid := gen_random_uuid();
  v_visible_count integer;
begin
  insert into organizations (name, code) values ('RLS Test Org', 'rls-test-org') returning id into v_org_id;
  insert into organizational_levels (organization_id, name, label, sort_order)
  values (v_org_id, 'region', 'Region', 0) returning id into v_lvl_region;
  insert into organizational_levels (organization_id, name, label, sort_order)
  values (v_org_id, 'zone', 'Zone', 1) returning id into v_lvl_zone;

  insert into organizational_units (organization_id, level_id, name, code)
  values (v_org_id, v_lvl_region, 'Region 1', 'R1') returning id into v_reg1;
  insert into organizational_units (organization_id, level_id, name, code)
  values (v_org_id, v_lvl_region, 'Region 2', 'R2') returning id into v_reg2;

  insert into organizational_units (organization_id, parent_unit_id, level_id, name, code)
  values (v_org_id, v_reg1, v_lvl_zone, 'Zone 1A', 'Z1A') returning id into v_zone1a;
  insert into organizational_units (organization_id, parent_unit_id, level_id, name, code)
  values (v_org_id, v_reg2, v_lvl_zone, 'Zone 2A', 'Z2A') returning id into v_zone2a;

  insert into schools (unit_id, name, data_mode) values (v_zone1a, 'School 1A', 'demo') returning id into v_sch1a;
  insert into schools (unit_id, name, data_mode) values (v_zone2a, 'School 2A', 'demo') returning id into v_sch2a;

  insert into auth.users (id, email) values (v_admin_zone1a, 'zone1a@example.test');
  insert into auth.users (id, email) values (v_teacher_sch1a, 'teacher1a@example.test');

  insert into user_profiles (id, full_name, role, organization_id, unit_id, is_active)
  values (v_admin_zone1a, 'Zone 1A Admin', 'unit_admin', v_org_id, v_zone1a, true);
  insert into user_profiles (id, full_name, role, organization_id, unit_id, school_id, is_active)
  values (v_teacher_sch1a, 'Teacher 1A', 'teacher', v_org_id, v_zone1a, v_sch1a, true);

  -- Impersonate Zone 1A admin under authenticated role
  perform set_config('request.jwt.claim.sub', v_admin_zone1a::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;

  select count(*) into v_visible_count from schools where id in (v_sch1a, v_sch2a);
  if v_visible_count <> 1 then
    raise exception 'Expected Zone 1A admin to see exactly 1 school, saw %', v_visible_count;
  end if;

  if can_manage_unit(v_zone2a) then
    raise exception 'Zone 1A admin must not manage sibling Zone 2A';
  end if;

  -- Impersonate School 1A teacher
  perform set_config('request.jwt.claim.sub', v_teacher_sch1a::text, true);
  select count(*) into v_visible_count from schools where id in (v_sch1a, v_sch2a);
  if v_visible_count <> 1 then
    raise exception 'Expected Teacher 1A to see exactly 1 school, saw %', v_visible_count;
  end if;
end $$;

rollback;

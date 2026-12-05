-- Multi-branch hierarchy scoping, generalized user setup, self-service profile updates,
-- and write policies for organizational units, academic outcomes, and data quality scores.

create or replace function complete_credential_setup(p_full_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  profile_record user_profiles%rowtype;
begin
  select * into profile_record
  from user_profiles
  where id = auth.uid();

  if not found then
    raise exception 'Authenticated profile not found';
  end if;

  if not profile_record.is_active then
    raise exception 'Account is inactive';
  end if;

  if not profile_record.must_change_credentials then
    raise exception 'Credential setup is already complete';
  end if;

  if btrim(p_full_name) = '' then
    raise exception 'Full name is required';
  end if;

  update user_profiles
  set full_name = btrim(p_full_name),
      must_change_credentials = false,
      updated_at = now()
  where id = auth.uid();
end;
$$;

revoke all on function complete_credential_setup(text) from public;
grant execute on function complete_credential_setup(text) to authenticated;

-- Allow authenticated users to update only their own display name
create or replace function guard_user_profile_self_update()
returns trigger
language plpgsql
as $$
begin
  if current_user = 'authenticated' then
    if new.role is distinct from old.role
       or new.organization_id is distinct from old.organization_id
       or new.unit_id is distinct from old.unit_id
       or new.school_id is distinct from old.school_id
       or new.is_active is distinct from old.is_active
       or new.must_change_credentials is distinct from old.must_change_credentials then
      raise exception 'Self-service profile updates cannot alter role, scope, or status';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_user_profile_self_update on user_profiles;
create trigger trg_guard_user_profile_self_update
  before update on user_profiles
  for each row execute function guard_user_profile_self_update();

drop policy if exists user_profile_self_update on user_profiles;
create policy user_profile_self_update on user_profiles
  for update using (id = auth.uid())
  with check (id = auth.uid());

-- Organizational unit & level management for super_admin / organization_admin
create or replace function can_manage_organization(target_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from user_profiles p
    where p.id = auth.uid()
      and p.is_active
      and (
        p.role = 'super_admin'
        or (p.role = 'organization_admin' and p.organization_id = target_org_id)
      )
  )
$$;

drop policy if exists levels_insert on organizational_levels;
create policy levels_insert on organizational_levels
  for insert with check (can_manage_organization(organization_id));

drop policy if exists levels_update on organizational_levels;
create policy levels_update on organizational_levels
  for update using (can_manage_organization(organization_id))
  with check (can_manage_organization(organization_id));

drop policy if exists units_insert on organizational_units;
create policy units_insert on organizational_units
  for insert with check (can_manage_organization(organization_id));

drop policy if exists units_update on organizational_units;
create policy units_update on organizational_units
  for update using (can_manage_organization(organization_id))
  with check (can_manage_organization(organization_id));

-- Academic outcomes & data quality write policies
drop policy if exists academic_insert on academic_outcome_events;
create policy academic_insert on academic_outcome_events
  for insert with check (can_manage_school(school_id, true));

drop policy if exists quality_insert on data_quality_scores;
create policy quality_insert on data_quality_scores
  for insert with check (
    entity_type = 'school' and can_manage_school(entity_id, false)
  );

-- Scope AI recommendations & decision logs to visible schools / students / teachers
create or replace function recommendation_is_visible(p_entity_type text, p_entity_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from user_profiles p
    where p.id = auth.uid()
      and p.is_active
      and (
        p.role = 'super_admin'
        or (p_entity_type = 'school' and p_entity_id = any(visible_school_ids()))
        or (
          p_entity_type = 'student'
          and exists (
            select 1 from students st
            where st.id = p_entity_id and st.school_id = any(visible_school_ids())
          )
        )
        or (
          p_entity_type = 'teacher'
          and exists (
            select 1 from teachers t
            where t.id = p_entity_id and t.assigned_school_id = any(visible_school_ids())
          )
        )
      )
  )
$$;

drop policy if exists recommendations_read on ai_recommendations;
create policy recommendations_read on ai_recommendations
  for select using (recommendation_is_visible(entity_type, entity_id));

drop policy if exists decision_read on ai_decision_logs;
create policy decision_read on ai_decision_logs
  for select using (
    exists (
      select 1
      from ai_recommendations r
      where r.id = recommendation_id
        and recommendation_is_visible(r.entity_type, r.entity_id)
    )
  );

notify pgrst, 'reload schema';

-- Add scoped write RLS policies for operational tables and governance decisions

create or replace function visible_school_ids() returns uuid[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(s.id), '{}')
  from schools s
  join user_profiles p on p.id = auth.uid()
  where p.is_active
    and (
      p.role = 'super_admin'
      or (
        p.role in ('organization_admin', 'analyst', 'auditor')
        and p.organization_id is not null
        and s.unit_id in (select id from organizational_units u where u.organization_id = p.organization_id)
      )
      or (p.unit_id is not null and unit_is_within_scope(p.unit_id, s.unit_id))
      or (p.role in ('institution_admin', 'teacher') and s.id = p.school_id)
    )
$$;

create or replace function can_manage_unit(target_unit_id uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from user_profiles p
    join organizational_units u on u.id = target_unit_id
    where p.id = auth.uid()
      and p.is_active
      and (
        p.role = 'super_admin'
        or (p.role = 'organization_admin' and p.organization_id = u.organization_id)
        or (p.role = 'unit_admin' and p.unit_id is not null and unit_is_within_scope(p.unit_id, target_unit_id))
      )
  )
$$;

create or replace function can_manage_school(target_school_id uuid, allow_teacher boolean default false) returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from user_profiles p
    where p.id = auth.uid()
      and p.is_active
      and target_school_id = any(visible_school_ids())
      and (
        p.role in ('super_admin', 'organization_admin', 'unit_admin', 'institution_admin')
        or (allow_teacher and p.role = 'teacher')
      )
  )
$$;

-- Schools
drop policy if exists schools_insert on schools;
create policy schools_insert on schools
  for insert with check (can_manage_unit(unit_id));

drop policy if exists schools_update on schools;
create policy schools_update on schools
  for update using (can_manage_school(id, false))
  with check (can_manage_unit(unit_id) or can_manage_school(id, false));

-- Teachers
drop policy if exists teachers_insert on teachers;
create policy teachers_insert on teachers
  for insert with check (can_manage_school(assigned_school_id, false));

drop policy if exists teachers_update on teachers;
create policy teachers_update on teachers
  for update using (can_manage_school(assigned_school_id, false))
  with check (can_manage_school(assigned_school_id, false));

-- Students
drop policy if exists students_insert on students;
create policy students_insert on students
  for insert with check (can_manage_school(school_id, false));

drop policy if exists students_update on students;
create policy students_update on students
  for update using (can_manage_school(school_id, false))
  with check (can_manage_school(school_id, false));

-- Attendance events (teachers + admins in scope)
drop policy if exists attendance_insert on attendance_events;
create policy attendance_insert on attendance_events
  for insert with check (can_manage_school(school_id, true));

drop policy if exists attendance_update on attendance_events;
create policy attendance_update on attendance_events
  for update using (can_manage_school(school_id, true))
  with check (can_manage_school(school_id, true));

-- Enrollment events
drop policy if exists enrollment_insert on enrollment_events;
create policy enrollment_insert on enrollment_events
  for insert with check (can_manage_school(school_id, false));

-- Teacher assignment events
drop policy if exists assignment_insert on teacher_assignment_events;
create policy assignment_insert on teacher_assignment_events
  for insert with check (can_manage_school(school_id, false));

-- Resource events
drop policy if exists resource_insert on resource_events;
create policy resource_insert on resource_events
  for insert with check (can_manage_school(school_id, false));

-- Governance decision logs & recommendation status updates
drop policy if exists decision_insert on ai_decision_logs;
create policy decision_insert on ai_decision_logs
  for insert with check (
    decided_by = auth.uid()
    and exists (
      select 1 from user_profiles p
      where p.id = auth.uid()
        and p.is_active
        and p.role in ('super_admin', 'organization_admin', 'unit_admin', 'institution_admin', 'analyst', 'auditor')
    )
  );

drop policy if exists recommendations_decision_update on ai_recommendations;
create policy recommendations_decision_update on ai_recommendations
  for update using (
    exists (
      select 1 from user_profiles p
      where p.id = auth.uid()
        and p.is_active
        and p.role in ('super_admin', 'organization_admin', 'unit_admin', 'institution_admin', 'analyst', 'auditor')
    )
  )
  with check (
    status in ('pending_review', 'approved', 'overridden', 'dismissed', 'expired')
  );

notify pgrst, 'reload schema';

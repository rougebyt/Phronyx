-- Optimize RLS scope evaluation (InitPlan caching + O(1) school-role check + single recursive CTE)
-- Add missing FK/filter indexes and server-side attendance trend aggregation RPC

-- 1. Core B-tree indexes for RLS scope joins and dashboard queries
CREATE INDEX IF NOT EXISTS idx_org_units_parent
  ON public.organizational_units (parent_unit_id);

CREATE INDEX IF NOT EXISTS idx_org_units_org
  ON public.organizational_units (organization_id);

CREATE INDEX IF NOT EXISTS idx_schools_unit_mode
  ON public.schools (unit_id, data_mode, operational_status);

CREATE INDEX IF NOT EXISTS idx_teachers_school_mode_active
  ON public.teachers (assigned_school_id, data_mode, is_active);

CREATE INDEX IF NOT EXISTS idx_students_school_mode_status
  ON public.students (school_id, data_mode, enrollment_status);

CREATE INDEX IF NOT EXISTS idx_attendance_mode_date_school
  ON public.attendance_events (data_mode, event_date, school_id);

CREATE INDEX IF NOT EXISTS idx_attendance_school_date
  ON public.attendance_events (school_id, event_date);

-- 2. Fast visible_school_ids() computed once per statement (single CTE traversal, O(1) for school-level roles)
CREATE OR REPLACE FUNCTION public.visible_school_ids()
RETURNS uuid[]
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.user_profiles%rowtype;
  v_result uuid[];
BEGIN
  SELECT * INTO v_profile
  FROM public.user_profiles
  WHERE id = auth.uid();

  IF NOT FOUND OR NOT v_profile.is_active THEN
    RETURN '{}'::uuid[];
  END IF;

  IF v_profile.role = 'super_admin' THEN
    SELECT coalesce(array_agg(s.id), '{}'::uuid[])
    INTO v_result
    FROM public.schools s;
    RETURN v_result;
  END IF;

  IF v_profile.role IN ('institution_admin', 'teacher') THEN
    IF v_profile.school_id IS NULL THEN
      RETURN '{}'::uuid[];
    END IF;
    RETURN ARRAY[v_profile.school_id];
  END IF;

  IF v_profile.school_id IS NOT NULL AND v_profile.role IN ('analyst', 'auditor') THEN
    RETURN ARRAY[v_profile.school_id];
  END IF;

  IF v_profile.unit_id IS NOT NULL THEN
    WITH RECURSIVE tree AS (
      SELECT id
      FROM public.organizational_units
      WHERE id = v_profile.unit_id
      UNION ALL
      SELECT u.id
      FROM public.organizational_units u
      JOIN tree t ON u.parent_unit_id = t.id
    )
    SELECT coalesce(array_agg(s.id), '{}'::uuid[])
    INTO v_result
    FROM public.schools s
    WHERE s.unit_id IN (SELECT id FROM tree);
    RETURN v_result;
  END IF;

  IF v_profile.organization_id IS NOT NULL THEN
    SELECT coalesce(array_agg(s.id), '{}'::uuid[])
    INTO v_result
    FROM public.schools s
    JOIN public.organizational_units u ON u.id = s.unit_id
    WHERE u.organization_id = v_profile.organization_id;
    RETURN v_result;
  END IF;

  IF v_profile.role IN ('analyst', 'auditor') THEN
    SELECT coalesce(array_agg(s.id), '{}'::uuid[])
    INTO v_result
    FROM public.schools s;
    RETURN v_result;
  END IF;

  RETURN '{}'::uuid[];
END;
$$;

-- 3. Wrap visible_school_ids() & auth.uid() in scalar subqueries (InitPlan) across all SELECT policies
DROP POLICY IF EXISTS schools_scope ON public.schools;
CREATE POLICY schools_scope ON public.schools
  FOR SELECT USING (id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[])));

DROP POLICY IF EXISTS teachers_scope ON public.teachers;
CREATE POLICY teachers_scope ON public.teachers
  FOR SELECT USING (assigned_school_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[])));

DROP POLICY IF EXISTS students_scope ON public.students;
CREATE POLICY students_scope ON public.students
  FOR SELECT USING (school_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[])));

DROP POLICY IF EXISTS attendance_scope ON public.attendance_events;
CREATE POLICY attendance_scope ON public.attendance_events
  FOR SELECT USING (school_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[])));

DROP POLICY IF EXISTS enrollment_scope ON public.enrollment_events;
CREATE POLICY enrollment_scope ON public.enrollment_events
  FOR SELECT USING (school_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[])));

DROP POLICY IF EXISTS academic_scope ON public.academic_outcome_events;
CREATE POLICY academic_scope ON public.academic_outcome_events
  FOR SELECT USING (school_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[])));

DROP POLICY IF EXISTS resource_scope ON public.resource_events;
CREATE POLICY resource_scope ON public.resource_events
  FOR SELECT USING (school_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[])));

DROP POLICY IF EXISTS assignment_scope ON public.teacher_assignment_events;
CREATE POLICY assignment_scope ON public.teacher_assignment_events
  FOR SELECT USING (school_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[])));

DROP POLICY IF EXISTS quality_scope ON public.data_quality_scores;
CREATE POLICY quality_scope ON public.data_quality_scores
  FOR SELECT USING (
    (entity_type = 'school' AND entity_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[])))
    OR entity_type <> 'school'
  );

-- Avoid calling a per-row PL/pgSQL function across thousands of AI recommendations
DROP POLICY IF EXISTS recommendations_read ON public.ai_recommendations;
CREATE POLICY recommendations_read ON public.ai_recommendations
  FOR SELECT USING (
    EXISTS (
      SELECT 1
      FROM public.user_profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.is_active
        AND (
          p.role = 'super_admin'
          OR (entity_type = 'school' AND entity_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[])))
          OR (
            entity_type = 'student'
            AND EXISTS (
              SELECT 1
              FROM public.students st
              WHERE st.id = entity_id
                AND st.school_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[]))
            )
          )
          OR (
            entity_type = 'teacher'
            AND EXISTS (
              SELECT 1
              FROM public.teachers t
              WHERE t.id = entity_id
                AND t.assigned_school_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[]))
            )
          )
        )
    )
  );

DROP POLICY IF EXISTS decision_read ON public.ai_decision_logs;
CREATE POLICY decision_read ON public.ai_decision_logs
  FOR SELECT USING ((SELECT auth.uid()) IS NOT NULL);

-- 4. RLS-enforced RPC for Dashboard 30-day attendance trend aggregation (avoids downloading 10k+ raw rows)
CREATE OR REPLACE FUNCTION public.get_dashboard_attendance_trend(
  p_data_mode public.data_mode,
  p_since_date date
)
RETURNS TABLE (
  event_date date,
  present_count bigint,
  total_count bigint
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    ae.event_date,
    count(*) FILTER (WHERE ae.status IN ('present', 'late')) AS present_count,
    count(*) FILTER (WHERE ae.status <> 'excused') AS total_count
  FROM public.attendance_events ae
  WHERE ae.data_mode = p_data_mode
    AND ae.event_date >= p_since_date
  GROUP BY ae.event_date
  ORDER BY ae.event_date ASC;
$$;

REVOKE ALL ON FUNCTION public.get_dashboard_attendance_trend(public.data_mode, date) FROM public;
GRANT EXECUTE ON FUNCTION public.get_dashboard_attendance_trend(public.data_mode, date) TO authenticated;

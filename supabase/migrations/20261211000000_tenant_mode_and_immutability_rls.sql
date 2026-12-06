-- Hardening pass:
-- 1. Enforce data_mode isolation in PostgreSQL RLS (RESTRICTIVE policies)
-- 2. Scope organizations, levels, units, and role templates reads to caller's tenant/branch
-- 3. Gate model_registry, model_drift_logs, and model_metrics reads by caller capabilities
-- 4. Enforce append-only immutability on ai_decision_logs with a database trigger

-- ── 1. Runtime Data Mode Guard ───────────────────────────────
CREATE TABLE IF NOT EXISTS public.platform_runtime_config (
  id boolean PRIMARY KEY DEFAULT true CHECK (id = true),
  active_data_mode public.data_mode NOT NULL DEFAULT 'demo',
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.platform_runtime_config (id, active_data_mode)
VALUES (true, 'demo')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.platform_runtime_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS platform_runtime_config_read ON public.platform_runtime_config;
CREATE POLICY platform_runtime_config_read ON public.platform_runtime_config
  FOR SELECT USING ((SELECT auth.uid()) IS NOT NULL);

CREATE OR REPLACE FUNCTION public.current_data_mode()
RETURNS public.data_mode
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT active_data_mode FROM public.platform_runtime_config WHERE id = true LIMIT 1),
    'demo'::public.data_mode
  )
$$;

-- Restrictive policies apply via AND across every mode-isolated table,
-- preventing direct authenticated Supabase clients from crossing demo/operational modes.
DROP POLICY IF EXISTS schools_mode_guard ON public.schools;
CREATE POLICY schools_mode_guard ON public.schools
  AS RESTRICTIVE FOR ALL
  USING (data_mode = (SELECT public.current_data_mode()))
  WITH CHECK (data_mode = (SELECT public.current_data_mode()));

DROP POLICY IF EXISTS teachers_mode_guard ON public.teachers;
CREATE POLICY teachers_mode_guard ON public.teachers
  AS RESTRICTIVE FOR ALL
  USING (data_mode = (SELECT public.current_data_mode()))
  WITH CHECK (data_mode = (SELECT public.current_data_mode()));

DROP POLICY IF EXISTS students_mode_guard ON public.students;
CREATE POLICY students_mode_guard ON public.students
  AS RESTRICTIVE FOR ALL
  USING (data_mode = (SELECT public.current_data_mode()))
  WITH CHECK (data_mode = (SELECT public.current_data_mode()));

DROP POLICY IF EXISTS attendance_mode_guard ON public.attendance_events;
CREATE POLICY attendance_mode_guard ON public.attendance_events
  AS RESTRICTIVE FOR ALL
  USING (data_mode = (SELECT public.current_data_mode()))
  WITH CHECK (data_mode = (SELECT public.current_data_mode()));

DROP POLICY IF EXISTS enrollment_mode_guard ON public.enrollment_events;
CREATE POLICY enrollment_mode_guard ON public.enrollment_events
  AS RESTRICTIVE FOR ALL
  USING (data_mode = (SELECT public.current_data_mode()))
  WITH CHECK (data_mode = (SELECT public.current_data_mode()));

DROP POLICY IF EXISTS academic_mode_guard ON public.academic_outcome_events;
CREATE POLICY academic_mode_guard ON public.academic_outcome_events
  AS RESTRICTIVE FOR ALL
  USING (data_mode = (SELECT public.current_data_mode()))
  WITH CHECK (data_mode = (SELECT public.current_data_mode()));

DROP POLICY IF EXISTS resource_mode_guard ON public.resource_events;
CREATE POLICY resource_mode_guard ON public.resource_events
  AS RESTRICTIVE FOR ALL
  USING (data_mode = (SELECT public.current_data_mode()))
  WITH CHECK (data_mode = (SELECT public.current_data_mode()));

DROP POLICY IF EXISTS assignment_mode_guard ON public.teacher_assignment_events;
CREATE POLICY assignment_mode_guard ON public.teacher_assignment_events
  AS RESTRICTIVE FOR ALL
  USING (data_mode = (SELECT public.current_data_mode()))
  WITH CHECK (data_mode = (SELECT public.current_data_mode()));

DROP POLICY IF EXISTS quality_mode_guard ON public.data_quality_scores;
CREATE POLICY quality_mode_guard ON public.data_quality_scores
  AS RESTRICTIVE FOR ALL
  USING (data_mode = (SELECT public.current_data_mode()))
  WITH CHECK (data_mode = (SELECT public.current_data_mode()));

DROP POLICY IF EXISTS model_registry_mode_guard ON public.model_registry;
CREATE POLICY model_registry_mode_guard ON public.model_registry
  AS RESTRICTIVE FOR ALL
  USING (data_mode = (SELECT public.current_data_mode()))
  WITH CHECK (data_mode = (SELECT public.current_data_mode()));

DROP POLICY IF EXISTS ai_recommendations_mode_guard ON public.ai_recommendations;
CREATE POLICY ai_recommendations_mode_guard ON public.ai_recommendations
  AS RESTRICTIVE FOR ALL
  USING (data_mode = (SELECT public.current_data_mode()))
  WITH CHECK (data_mode = (SELECT public.current_data_mode()));

DROP POLICY IF EXISTS model_drift_mode_guard ON public.model_drift_logs;
CREATE POLICY model_drift_mode_guard ON public.model_drift_logs
  AS RESTRICTIVE FOR ALL
  USING (data_mode = (SELECT public.current_data_mode()))
  WITH CHECK (data_mode = (SELECT public.current_data_mode()));

DROP POLICY IF EXISTS model_metrics_mode_guard ON public.model_metrics;
CREATE POLICY model_metrics_mode_guard ON public.model_metrics
  AS RESTRICTIVE FOR ALL
  USING (data_mode = (SELECT public.current_data_mode()))
  WITH CHECK (data_mode = (SELECT public.current_data_mode()));

DROP POLICY IF EXISTS ai_decision_logs_mode_guard ON public.ai_decision_logs;
CREATE POLICY ai_decision_logs_mode_guard ON public.ai_decision_logs
  AS RESTRICTIVE FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.ai_recommendations r
      WHERE r.id = recommendation_id
        AND r.data_mode = (SELECT public.current_data_mode())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.ai_recommendations r
      WHERE r.id = recommendation_id
        AND r.data_mode = (SELECT public.current_data_mode())
    )
  );

-- ── 2. Tenant-Scoped Organization & Hierarchy Metadata ───────
CREATE OR REPLACE FUNCTION public.caller_organization_id()
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.user_profiles%rowtype;
  v_org_id uuid;
BEGIN
  SELECT * INTO v_profile FROM public.user_profiles WHERE id = auth.uid();
  IF NOT FOUND OR NOT v_profile.is_active THEN
    RETURN NULL;
  END IF;

  IF v_profile.organization_id IS NOT NULL THEN
    RETURN v_profile.organization_id;
  END IF;

  IF v_profile.unit_id IS NOT NULL THEN
    SELECT u.organization_id INTO v_org_id
    FROM public.organizational_units u
    WHERE u.id = v_profile.unit_id;
    RETURN v_org_id;
  END IF;

  IF v_profile.school_id IS NOT NULL THEN
    SELECT u.organization_id INTO v_org_id
    FROM public.schools s
    JOIN public.organizational_units u ON u.id = s.unit_id
    WHERE s.id = v_profile.school_id;
    RETURN v_org_id;
  END IF;

  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.can_access_organization(target_org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_profiles p
    WHERE p.id = auth.uid()
      AND p.is_active
      AND (
        p.role = 'super_admin'
        OR target_org_id = public.caller_organization_id()
      )
  )
$$;

CREATE OR REPLACE FUNCTION public.can_access_unit_node(target_unit_id uuid, target_org_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.user_profiles%rowtype;
  v_school_unit_id uuid;
BEGIN
  SELECT * INTO v_profile FROM public.user_profiles WHERE id = auth.uid();
  IF NOT FOUND OR NOT v_profile.is_active THEN
    RETURN false;
  END IF;

  IF v_profile.role = 'super_admin' THEN
    RETURN true;
  END IF;

  IF target_org_id IS DISTINCT FROM public.caller_organization_id() THEN
    RETURN false;
  END IF;

  IF v_profile.role = 'organization_admin' THEN
    RETURN true;
  END IF;

  IF v_profile.school_id IS NOT NULL AND v_profile.role IN ('institution_admin', 'teacher', 'analyst', 'auditor') THEN
    SELECT s.unit_id INTO v_school_unit_id FROM public.schools s WHERE s.id = v_profile.school_id;
    IF v_school_unit_id IS NOT NULL THEN
      -- School-level user sees their unit's ancestor path for UI context, never sibling subtrees
      RETURN public.unit_is_within_scope(target_unit_id, v_school_unit_id);
    END IF;
  END IF;

  IF v_profile.unit_id IS NOT NULL THEN
    -- Unit-level users see their own descendants plus their ancestor breadcrumb chain
    RETURN public.unit_is_within_scope(v_profile.unit_id, target_unit_id)
        OR public.unit_is_within_scope(target_unit_id, v_profile.unit_id);
  END IF;

  -- Organization-wide analyst/auditor without unit_id sees all units inside their organization
  RETURN v_profile.organization_id IS NOT NULL AND v_profile.organization_id = target_org_id;
END;
$$;

DROP POLICY IF EXISTS organizations_read ON public.organizations;
CREATE POLICY organizations_read ON public.organizations
  FOR SELECT USING ((SELECT public.can_access_organization(id)));

DROP POLICY IF EXISTS levels_read ON public.organizational_levels;
CREATE POLICY levels_read ON public.organizational_levels
  FOR SELECT USING ((SELECT public.can_access_organization(organization_id)));

DROP POLICY IF EXISTS units_read ON public.organizational_units;
CREATE POLICY units_read ON public.organizational_units
  FOR SELECT USING ((SELECT public.can_access_unit_node(id, organization_id)));

DROP POLICY IF EXISTS org_role_templates_read ON public.organization_role_templates;
CREATE POLICY org_role_templates_read ON public.organization_role_templates
  FOR SELECT USING ((SELECT public.can_access_organization(organization_id)));

-- ── 3. Capability-Gated ML Registry & Monitoring Reads ───────
DROP POLICY IF EXISTS model_read ON public.model_registry;
CREATE POLICY model_read ON public.model_registry
  FOR SELECT USING (
    (SELECT public.has_capability('ai:view'))
    OR (SELECT public.has_capability('governance:view'))
    OR (SELECT public.has_capability('monitoring:view'))
    OR (SELECT public.has_capability('simulation:run'))
  );

DROP POLICY IF EXISTS drift_read ON public.model_drift_logs;
CREATE POLICY drift_read ON public.model_drift_logs
  FOR SELECT USING ((SELECT public.has_capability('monitoring:view')));

DROP POLICY IF EXISTS metrics_read ON public.model_metrics;
CREATE POLICY metrics_read ON public.model_metrics
  FOR SELECT USING ((SELECT public.has_capability('monitoring:view')));

-- ── 4. Append-Only Immutability Trigger on Audit Trail ───────
CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'ai_decision_logs is an append-only immutable audit trail';
END;
$$;

DROP TRIGGER IF EXISTS trg_immutable_ai_decision_logs ON public.ai_decision_logs;
CREATE TRIGGER trg_immutable_ai_decision_logs
  BEFORE UPDATE OR DELETE ON public.ai_decision_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_log_mutation();

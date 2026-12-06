-- Final pre-release hardening:
-- 1. Storage data_mode isolation and safe path validation
-- 2. Preflight-first, atomic transactional demo reset RPC (service_role only)
-- 3. Organization ownership column and tenant-scoped RLS for model_registry, model_drift_logs, and model_metrics

-- ── 1. Storage Data-Mode & Hierarchy Isolation ───────────────
CREATE OR REPLACE FUNCTION public.storage_school_accessible(object_name text, required_capability text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_school_id uuid;
BEGIN
  IF object_name IS NULL OR split_part(object_name, '/', 1) <> 'schools' THEN
    RETURN false;
  END IF;

  IF split_part(object_name, '/', 2) !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN false;
  END IF;

  IF coalesce(split_part(object_name, '/', 3), '') = '' THEN
    RETURN false;
  END IF;

  IF NOT public.has_capability(required_capability) THEN
    RETURN false;
  END IF;

  v_school_id := split_part(object_name, '/', 2)::uuid;

  RETURN EXISTS (
    SELECT 1
    FROM public.schools s
    WHERE s.id = v_school_id
      AND s.data_mode = public.current_data_mode()
      AND s.id = ANY(coalesce(public.visible_school_ids(), '{}'::uuid[]))
  );
END;
$$;

DROP POLICY IF EXISTS education_documents_read ON storage.objects;
CREATE POLICY education_documents_read ON storage.objects
  FOR SELECT USING (
    bucket_id = 'education-documents'
    AND (SELECT public.storage_school_accessible(name, 'documents:view'))
  );

DROP POLICY IF EXISTS education_documents_insert ON storage.objects;
CREATE POLICY education_documents_insert ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'education-documents'
    AND (SELECT public.storage_school_accessible(name, 'documents:write'))
  );

DROP POLICY IF EXISTS education_documents_update ON storage.objects;
CREATE POLICY education_documents_update ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'education-documents'
    AND (SELECT public.storage_school_accessible(name, 'documents:write'))
  )
  WITH CHECK (
    bucket_id = 'education-documents'
    AND (SELECT public.storage_school_accessible(name, 'documents:write'))
  );

DROP POLICY IF EXISTS education_documents_delete ON storage.objects;
CREATE POLICY education_documents_delete ON storage.objects
  FOR DELETE USING (
    bucket_id = 'education-documents'
    AND (SELECT public.storage_school_accessible(name, 'documents:write'))
  );

-- ── 2. Atomic Transactional Demo Reset RPC ───────────────────
CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  -- Permit controlled transactional deletion of demo decision logs ONLY from reset_demo_data()
  IF TG_OP = 'DELETE'
     AND current_setting('phronyx.allow_demo_reset_delete', true) = 'on'
     AND auth.uid() IS NULL
     AND EXISTS (
       SELECT 1
       FROM public.ai_recommendations rec
       WHERE rec.id = OLD.recommendation_id
         AND rec.data_mode = 'demo'
     ) THEN
    RETURN OLD;
  END IF;

  RAISE EXCEPTION 'ai_decision_logs is an append-only immutable audit trail';
END;
$$;

CREATE OR REPLACE FUNCTION public.reset_demo_data()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_demo_org_ids uuid[];
  v_conflict_org_id uuid;
  v_conflict_school_name text;
  v_conflict_model_name text;
  v_deleted_decisions integer := 0;
  v_deleted_recos integer := 0;
  v_deleted_models integer := 0;
  v_deleted_schools integer := 0;
  v_deleted_orgs integer := 0;
BEGIN
  SELECT coalesce(array_agg(o.id), '{}'::uuid[])
  INTO v_demo_org_ids
  FROM public.organizations o
  WHERE o.code LIKE 'demo-%';

  -- Preflight checks before any destructive write/delete:
  IF coalesce(array_length(v_demo_org_ids, 1), 0) > 0 THEN
    SELECT u.organization_id, s.name
    INTO v_conflict_org_id, v_conflict_school_name
    FROM public.schools s
    JOIN public.organizational_units u ON u.id = s.unit_id
    WHERE u.organization_id = ANY(v_demo_org_ids)
      AND s.data_mode = 'operational'
    LIMIT 1;

    IF v_conflict_org_id IS NOT NULL THEN
      RAISE EXCEPTION 'Refusing reset_demo_data: organization % contains operational school "%"', v_conflict_org_id, v_conflict_school_name;
    END IF;

    SELECT mr.organization_id, mr.model_name
    INTO v_conflict_org_id, v_conflict_model_name
    FROM public.model_registry mr
    WHERE mr.organization_id = ANY(v_demo_org_ids)
      AND mr.data_mode = 'operational'
    LIMIT 1;

    IF v_conflict_org_id IS NOT NULL THEN
      RAISE EXCEPTION 'Refusing reset_demo_data: organization % contains operational model registry entry "%"', v_conflict_org_id, v_conflict_model_name;
    END IF;
  END IF;

  -- Single atomic transaction: delete synthetic/demo records without touching operational data
  PERFORM set_config('phronyx.allow_demo_reset_delete', 'on', true);
  DELETE FROM public.ai_decision_logs d
  USING public.ai_recommendations r
  WHERE d.recommendation_id = r.id
    AND r.data_mode = 'demo';
  GET DIAGNOSTICS v_deleted_decisions = ROW_COUNT;
  PERFORM set_config('phronyx.allow_demo_reset_delete', 'off', true);

  DELETE FROM public.ai_recommendations WHERE data_mode = 'demo';
  GET DIAGNOSTICS v_deleted_recos = ROW_COUNT;

  DELETE FROM public.model_drift_logs WHERE data_mode = 'demo';
  DELETE FROM public.model_metrics WHERE data_mode = 'demo';
  DELETE FROM public.model_registry WHERE data_mode = 'demo';
  GET DIAGNOSTICS v_deleted_models = ROW_COUNT;

  DELETE FROM public.data_quality_scores WHERE data_mode = 'demo';
  DELETE FROM public.academic_outcome_events WHERE data_mode = 'demo';
  DELETE FROM public.attendance_events WHERE data_mode = 'demo';
  DELETE FROM public.enrollment_events WHERE data_mode = 'demo';
  DELETE FROM public.resource_events WHERE data_mode = 'demo';
  DELETE FROM public.teacher_assignment_events WHERE data_mode = 'demo';
  DELETE FROM public.students WHERE data_mode = 'demo';
  DELETE FROM public.teachers WHERE data_mode = 'demo';

  DELETE FROM public.schools WHERE data_mode = 'demo';
  GET DIAGNOSTICS v_deleted_schools = ROW_COUNT;

  IF coalesce(array_length(v_demo_org_ids, 1), 0) > 0 THEN
    -- Ensure no non-demo schools remain anchored under any demo organization's units
    SELECT u.organization_id, s.name
    INTO v_conflict_org_id, v_conflict_school_name
    FROM public.schools s
    JOIN public.organizational_units u ON u.id = s.unit_id
    WHERE u.organization_id = ANY(v_demo_org_ids)
    LIMIT 1;

    IF v_conflict_org_id IS NOT NULL THEN
      RAISE EXCEPTION 'Refusing reset_demo_data: non-demo school "%" still references demo organization %', v_conflict_school_name, v_conflict_org_id;
    END IF;

    UPDATE public.user_profiles
    SET organization_id = NULL
    WHERE organization_id = ANY(v_demo_org_ids);

    UPDATE public.user_profiles
    SET unit_id = NULL
    WHERE unit_id IN (
      SELECT u.id FROM public.organizational_units u
      WHERE u.organization_id = ANY(v_demo_org_ids)
    );

    UPDATE public.organizational_units
    SET parent_unit_id = NULL
    WHERE organization_id = ANY(v_demo_org_ids);

    DELETE FROM public.organizational_units WHERE organization_id = ANY(v_demo_org_ids);
    DELETE FROM public.organizational_levels WHERE organization_id = ANY(v_demo_org_ids);
    DELETE FROM public.organizations WHERE id = ANY(v_demo_org_ids);
    GET DIAGNOSTICS v_deleted_orgs = ROW_COUNT;
  END IF;

  RETURN jsonb_build_object(
    'deleted_demo_decision_logs', v_deleted_decisions,
    'deleted_demo_recommendations', v_deleted_recos,
    'deleted_demo_models', v_deleted_models,
    'deleted_demo_schools', v_deleted_schools,
    'deleted_demo_organizations', v_deleted_orgs
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reset_demo_data() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reset_demo_data() TO service_role;

-- ── 3. Model Registry Ownership & Tenant Scoping ─────────────
-- Shared baseline/synthetic models keep organization_id = NULL (deployment-wide visibility
-- within the active data_mode). Organization-specific models set organization_id and are
-- strictly isolated to authorized users within that organization.
ALTER TABLE public.model_registry
  ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_model_registry_organization_id
  ON public.model_registry (organization_id);

CREATE OR REPLACE FUNCTION public.model_is_accessible(target_org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT target_org_id IS NULL OR public.can_access_organization(target_org_id);
$$;

DROP POLICY IF EXISTS model_read ON public.model_registry;
CREATE POLICY model_read ON public.model_registry
  FOR SELECT USING (
    (
      (SELECT public.has_capability('ai:view'))
      OR (SELECT public.has_capability('governance:view'))
      OR (SELECT public.has_capability('monitoring:view'))
      OR (SELECT public.has_capability('simulation:run'))
    )
    AND (SELECT public.model_is_accessible(organization_id))
  );

DROP POLICY IF EXISTS drift_read ON public.model_drift_logs;
CREATE POLICY drift_read ON public.model_drift_logs
  FOR SELECT USING (
    (SELECT public.has_capability('monitoring:view'))
    AND EXISTS (
      SELECT 1
      FROM public.model_registry mr
      WHERE mr.id = model_drift_logs.model_id
        AND (SELECT public.model_is_accessible(mr.organization_id))
    )
  );

DROP POLICY IF EXISTS metrics_read ON public.model_metrics;
CREATE POLICY metrics_read ON public.model_metrics
  FOR SELECT USING (
    (SELECT public.has_capability('monitoring:view'))
    AND EXISTS (
      SELECT 1
      FROM public.model_registry mr
      WHERE mr.id = model_metrics.model_id
        AND (SELECT public.model_is_accessible(mr.organization_id))
    )
  );

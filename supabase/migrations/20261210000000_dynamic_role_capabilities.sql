-- Dynamic organization role policy templates + per-user capability grants/revokes + strict RLS enforcement

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS capability_grants text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS capability_revokes text[] NOT NULL DEFAULT '{}'::text[];

CREATE TABLE IF NOT EXISTS public.organization_role_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  role public.user_role NOT NULL,
  capabilities text[] NOT NULL DEFAULT '{}'::text[],
  updated_by uuid REFERENCES public.user_profiles(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, role)
);

ALTER TABLE public.organization_role_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS org_role_templates_read ON public.organization_role_templates;
CREATE POLICY org_role_templates_read ON public.organization_role_templates
  FOR SELECT USING ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS org_role_templates_write ON public.organization_role_templates;
CREATE POLICY org_role_templates_write ON public.organization_role_templates
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.is_active
        AND (
          p.role = 'super_admin'
          OR (p.role = 'organization_admin' AND p.organization_id = organization_role_templates.organization_id)
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.is_active
        AND (
          p.role = 'super_admin'
          OR (p.role = 'organization_admin' AND p.organization_id = organization_role_templates.organization_id)
        )
    )
  );

-- Prevent users from modifying their own capability grants/revokes via direct SQL/REST
CREATE OR REPLACE FUNCTION public.guard_user_profile_self_update()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_user = 'authenticated' THEN
    IF new.role IS DISTINCT FROM old.role
       OR new.organization_id IS DISTINCT FROM old.organization_id
       OR new.unit_id IS DISTINCT FROM old.unit_id
       OR new.school_id IS DISTINCT FROM old.school_id
       OR new.is_active IS DISTINCT FROM old.is_active
       OR new.must_change_credentials IS DISTINCT FROM old.must_change_credentials
       OR new.capability_grants IS DISTINCT FROM old.capability_grants
       OR new.capability_revokes IS DISTINCT FROM old.capability_revokes THEN
      RAISE EXCEPTION 'Self-service profile updates cannot alter role, scope, permissions, or status';
    END IF;
  END IF;
  RETURN new;
END;
$$;

CREATE OR REPLACE FUNCTION public.default_capabilities_for_role(p_role public.user_role)
RETURNS text[]
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE p_role
    WHEN 'super_admin' THEN ARRAY[
      'schools:view','schools:create','schools:edit','quality:recalculate',
      'teachers:view','teachers:write','students:view','students:write','academics:write',
      'attendance:view','attendance:record','inventory:view','inventory:write',
      'documents:view','documents:write','analytics:view','reports:export',
      'ai:view','simulation:run','monitoring:view','governance:view','governance:decide',
      'users:manage','hierarchy:manage'
    ]
    WHEN 'organization_admin' THEN ARRAY[
      'schools:view','schools:create','schools:edit','quality:recalculate',
      'teachers:view','teachers:write','students:view','students:write','academics:write',
      'attendance:view','attendance:record','inventory:view','inventory:write',
      'documents:view','documents:write','analytics:view','reports:export',
      'ai:view','simulation:run','governance:view','governance:decide',
      'users:manage','hierarchy:manage'
    ]
    WHEN 'unit_admin' THEN ARRAY[
      'schools:view','schools:create','schools:edit','quality:recalculate',
      'teachers:view','teachers:write','students:view','students:write','academics:write',
      'attendance:view','attendance:record','inventory:view','inventory:write',
      'documents:view','documents:write','analytics:view','reports:export',
      'ai:view','simulation:run','governance:view','governance:decide',
      'users:manage'
    ]
    WHEN 'institution_admin' THEN ARRAY[
      'schools:view','schools:edit','quality:recalculate',
      'inventory:view','inventory:write','teachers:view','teachers:write',
      'students:view','students:write','academics:write',
      'attendance:view','attendance:record','documents:view','documents:write',
      'reports:export','users:manage'
    ]
    WHEN 'teacher' THEN ARRAY[
      'students:view','academics:write','attendance:view','attendance:record'
    ]
    WHEN 'analyst' THEN ARRAY[
      'schools:view','teachers:view','students:view','inventory:view',
      'analytics:view','reports:export','ai:view','simulation:run','monitoring:view'
    ]
    WHEN 'auditor' THEN ARRAY[
      'schools:view','teachers:view','students:view','inventory:view',
      'analytics:view','reports:export','governance:view'
    ]
    ELSE '{}'::text[]
  END;
$$;

CREATE OR REPLACE FUNCTION public.has_capability(p_capability text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.user_profiles%rowtype;
  v_template text[];
  v_base text[];
BEGIN
  SELECT * INTO v_profile
  FROM public.user_profiles
  WHERE id = auth.uid();

  IF NOT FOUND OR NOT v_profile.is_active THEN
    RETURN false;
  END IF;

  IF v_profile.role = 'super_admin' THEN
    RETURN true;
  END IF;

  IF v_profile.organization_id IS NOT NULL THEN
    SELECT ort.capabilities INTO v_template
    FROM public.organization_role_templates ort
    WHERE ort.organization_id = v_profile.organization_id
      AND ort.role = v_profile.role;
  END IF;

  IF v_template IS NOT NULL AND cardinality(v_template) > 0 THEN
    v_base := v_template;
  ELSE
    v_base := public.default_capabilities_for_role(v_profile.role);
  END IF;

  IF p_capability = ANY(coalesce(v_profile.capability_revokes, '{}'::text[])) THEN
    RETURN false;
  END IF;

  RETURN (p_capability = ANY(v_base))
      OR (p_capability = ANY(coalesce(v_profile.capability_grants, '{}'::text[])));
END;
$$;

-- Enforce capability + scope on all write & governance RLS policies
CREATE OR REPLACE FUNCTION public.can_manage_school(target_school_id uuid, required_cap text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_profiles p
    WHERE p.id = auth.uid()
      AND p.is_active
      AND target_school_id = ANY(public.visible_school_ids())
      AND (
        required_cap IS NULL
        OR public.has_capability(required_cap)
      )
  )
$$;

-- Maintain backwards-compatible boolean signature as thin wrapper if anything calls old 2-arg form
CREATE OR REPLACE FUNCTION public.can_manage_school(target_school_id uuid, allow_teacher boolean DEFAULT false)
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
      AND target_school_id = ANY(public.visible_school_ids())
      AND (
        p.role IN ('super_admin', 'organization_admin', 'unit_admin', 'institution_admin')
        OR (allow_teacher AND p.role = 'teacher')
      )
  )
$$;

-- Schools
DROP POLICY IF EXISTS schools_insert ON public.schools;
CREATE POLICY schools_insert ON public.schools
  FOR INSERT WITH CHECK (
    public.has_capability('schools:create')
    AND public.can_manage_unit(unit_id)
  );

DROP POLICY IF EXISTS schools_update ON public.schools;
CREATE POLICY schools_update ON public.schools
  FOR UPDATE USING (
    public.has_capability('schools:edit')
    AND id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[]))
  )
  WITH CHECK (
    public.has_capability('schools:edit')
    AND (public.can_manage_unit(unit_id) OR id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[])))
  );

-- Teachers
DROP POLICY IF EXISTS teachers_insert ON public.teachers;
CREATE POLICY teachers_insert ON public.teachers
  FOR INSERT WITH CHECK (
    public.has_capability('teachers:write')
    AND assigned_school_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[]))
  );

DROP POLICY IF EXISTS teachers_update ON public.teachers;
CREATE POLICY teachers_update ON public.teachers
  FOR UPDATE USING (
    public.has_capability('teachers:write')
    AND assigned_school_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[]))
  )
  WITH CHECK (
    public.has_capability('teachers:write')
    AND assigned_school_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[]))
  );

-- Students
DROP POLICY IF EXISTS students_insert ON public.students;
CREATE POLICY students_insert ON public.students
  FOR INSERT WITH CHECK (
    public.has_capability('students:write')
    AND school_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[]))
  );

DROP POLICY IF EXISTS students_update ON public.students;
CREATE POLICY students_update ON public.students
  FOR UPDATE USING (
    public.has_capability('students:write')
    AND school_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[]))
  )
  WITH CHECK (
    public.has_capability('students:write')
    AND school_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[]))
  );

-- Attendance
DROP POLICY IF EXISTS attendance_insert ON public.attendance_events;
CREATE POLICY attendance_insert ON public.attendance_events
  FOR INSERT WITH CHECK (
    public.has_capability('attendance:record')
    AND school_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[]))
  );

DROP POLICY IF EXISTS attendance_update ON public.attendance_events;
CREATE POLICY attendance_update ON public.attendance_events
  FOR UPDATE USING (
    public.has_capability('attendance:record')
    AND school_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[]))
  )
  WITH CHECK (
    public.has_capability('attendance:record')
    AND school_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[]))
  );

-- Enrollment & Teacher Assignments
DROP POLICY IF EXISTS enrollment_insert ON public.enrollment_events;
CREATE POLICY enrollment_insert ON public.enrollment_events
  FOR INSERT WITH CHECK (
    public.has_capability('students:write')
    AND school_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[]))
  );

DROP POLICY IF EXISTS assignment_insert ON public.teacher_assignment_events;
CREATE POLICY assignment_insert ON public.teacher_assignment_events
  FOR INSERT WITH CHECK (
    public.has_capability('teachers:write')
    AND school_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[]))
  );

-- Academic Outcomes & Resource Inventory & Data Quality
DROP POLICY IF EXISTS academic_insert ON public.academic_outcome_events;
CREATE POLICY academic_insert ON public.academic_outcome_events
  FOR INSERT WITH CHECK (
    public.has_capability('academics:write')
    AND school_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[]))
  );

DROP POLICY IF EXISTS resource_insert ON public.resource_events;
CREATE POLICY resource_insert ON public.resource_events
  FOR INSERT WITH CHECK (
    public.has_capability('inventory:write')
    AND school_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[]))
  );

DROP POLICY IF EXISTS quality_insert ON public.data_quality_scores;
CREATE POLICY quality_insert ON public.data_quality_scores
  FOR INSERT WITH CHECK (
    entity_type = 'school'
    AND public.has_capability('quality:recalculate')
    AND entity_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[]))
  );

-- Hierarchy units & levels (requires hierarchy:manage)
DROP POLICY IF EXISTS levels_insert ON public.organizational_levels;
CREATE POLICY levels_insert ON public.organizational_levels
  FOR INSERT WITH CHECK (
    public.has_capability('hierarchy:manage')
    AND public.can_manage_organization(organization_id)
  );

DROP POLICY IF EXISTS levels_update ON public.organizational_levels;
CREATE POLICY levels_update ON public.organizational_levels
  FOR UPDATE USING (
    public.has_capability('hierarchy:manage')
    AND public.can_manage_organization(organization_id)
  )
  WITH CHECK (
    public.has_capability('hierarchy:manage')
    AND public.can_manage_organization(organization_id)
  );

DROP POLICY IF EXISTS units_insert ON public.organizational_units;
CREATE POLICY units_insert ON public.organizational_units
  FOR INSERT WITH CHECK (
    public.has_capability('hierarchy:manage')
    AND public.can_manage_organization(organization_id)
  );

DROP POLICY IF EXISTS units_update ON public.organizational_units;
CREATE POLICY units_update ON public.organizational_units
  FOR UPDATE USING (
    public.has_capability('hierarchy:manage')
    AND public.can_manage_organization(organization_id)
  )
  WITH CHECK (
    public.has_capability('hierarchy:manage')
    AND public.can_manage_organization(organization_id)
  );

-- Governance decision logs & recommendation status updates (requires governance:decide + visibility)
DROP POLICY IF EXISTS decision_insert ON public.ai_decision_logs;
CREATE POLICY decision_insert ON public.ai_decision_logs
  FOR INSERT WITH CHECK (
    decided_by = (SELECT auth.uid())
    AND public.has_capability('governance:decide')
    AND EXISTS (
      SELECT 1 FROM public.ai_recommendations rec
      WHERE rec.id = recommendation_id
        AND public.recommendation_is_visible(rec.entity_type, rec.entity_id)
    )
  );

DROP POLICY IF EXISTS recommendations_decision_update ON public.ai_recommendations;
CREATE POLICY recommendations_decision_update ON public.ai_recommendations
  FOR UPDATE USING (
    public.has_capability('governance:decide')
  )
  WITH CHECK (
    public.has_capability('governance:decide')
    AND status IN ('pending_review', 'approved', 'overridden', 'dismissed', 'expired')
  );

-- Storage: education-documents strictly gated by documents:view / documents:write
DROP POLICY IF EXISTS education_documents_read ON storage.objects;
CREATE POLICY education_documents_read ON storage.objects
  FOR SELECT USING (
    bucket_id = 'education-documents'
    AND public.has_capability('documents:view')
    AND split_part(name, '/', 1) = 'schools'
    AND split_part(name, '/', 2)::uuid = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[]))
  );

DROP POLICY IF EXISTS education_documents_insert ON storage.objects;
CREATE POLICY education_documents_insert ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'education-documents'
    AND public.has_capability('documents:write')
    AND split_part(name, '/', 1) = 'schools'
    AND split_part(name, '/', 2)::uuid = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[]))
  );

DROP POLICY IF EXISTS education_documents_update ON storage.objects;
CREATE POLICY education_documents_update ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'education-documents'
    AND public.has_capability('documents:write')
    AND split_part(name, '/', 1) = 'schools'
    AND split_part(name, '/', 2)::uuid = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[]))
  );

DROP POLICY IF EXISTS education_documents_delete ON storage.objects;
CREATE POLICY education_documents_delete ON storage.objects
  FOR DELETE USING (
    bucket_id = 'education-documents'
    AND public.has_capability('documents:write')
    AND split_part(name, '/', 1) = 'schools'
    AND split_part(name, '/', 2)::uuid = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[]))
  );

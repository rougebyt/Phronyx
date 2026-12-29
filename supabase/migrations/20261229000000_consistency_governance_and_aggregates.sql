-- 1. Scope and governance RLS
-- 2. Recommendation metadata (school, urgency, review flag, expiry)
-- 3. Atomic history triggers and decision RPC
-- 4. Feature view fixes
-- 5. Server-side aggregation RPCs

-- ── 1. Scope ─────────────────────────────────────────────────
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
  SELECT * INTO v_profile FROM public.user_profiles WHERE id = auth.uid();
  IF NOT FOUND OR NOT v_profile.is_active THEN
    RETURN '{}'::uuid[];
  END IF;

  IF v_profile.role = 'super_admin' THEN
    SELECT coalesce(array_agg(s.id), '{}'::uuid[]) INTO v_result FROM public.schools s;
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
      SELECT id FROM public.organizational_units WHERE id = v_profile.unit_id
      UNION
      SELECT u.id FROM public.organizational_units u JOIN tree t ON u.parent_unit_id = t.id
    )
    SELECT coalesce(array_agg(s.id), '{}'::uuid[]) INTO v_result
    FROM public.schools s
    WHERE s.unit_id IN (SELECT id FROM tree);
    RETURN v_result;
  END IF;

  -- A unit_admin without a unit has no scope.
  IF v_profile.role = 'unit_admin' THEN
    RETURN '{}'::uuid[];
  END IF;

  IF v_profile.organization_id IS NOT NULL THEN
    SELECT coalesce(array_agg(s.id), '{}'::uuid[]) INTO v_result
    FROM public.schools s
    JOIN public.organizational_units u ON u.id = s.unit_id
    WHERE u.organization_id = v_profile.organization_id;
    RETURN v_result;
  END IF;

  -- Unscoped profiles (including analysts detached by a demo reset) see nothing.
  RETURN '{}'::uuid[];
END;
$$;

CREATE OR REPLACE FUNCTION public.unit_is_within_scope(root_unit_id uuid, candidate_unit_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH RECURSIVE tree AS (
    SELECT id FROM organizational_units WHERE id = root_unit_id
    UNION
    SELECT u.id FROM organizational_units u JOIN tree t ON u.parent_unit_id = t.id
  )
  SELECT EXISTS (SELECT 1 FROM tree WHERE id = candidate_unit_id)
$$;

DROP FUNCTION IF EXISTS public.can_manage_school(uuid, boolean);

CREATE OR REPLACE FUNCTION public.guard_school_unit_change()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user = 'authenticated'
     AND NEW.unit_id IS DISTINCT FROM OLD.unit_id
     AND NOT public.can_manage_unit(NEW.unit_id) THEN
    RAISE EXCEPTION 'Cannot move a school to an organizational unit outside your scope';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_school_unit_change ON public.schools;
CREATE TRIGGER trg_guard_school_unit_change
  BEFORE UPDATE ON public.schools
  FOR EACH ROW EXECUTE FUNCTION public.guard_school_unit_change();

DROP POLICY IF EXISTS quality_scope ON public.data_quality_scores;
CREATE POLICY quality_scope ON public.data_quality_scores
  FOR SELECT TO authenticated USING (
    entity_type = 'school'
    AND entity_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[]))
  );

-- Attendance and academic events must reference a student of that school.
CREATE OR REPLACE FUNCTION public.guard_student_event_school()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user = 'authenticated' AND NOT EXISTS (
    SELECT 1 FROM public.students st
    WHERE st.id = NEW.student_id AND st.school_id = NEW.school_id AND st.data_mode = NEW.data_mode
  ) THEN
    RAISE EXCEPTION 'Student does not belong to the selected school';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_attendance_school ON public.attendance_events;
CREATE TRIGGER trg_guard_attendance_school
  BEFORE INSERT OR UPDATE ON public.attendance_events
  FOR EACH ROW EXECUTE FUNCTION public.guard_student_event_school();

DROP TRIGGER IF EXISTS trg_guard_outcome_school ON public.academic_outcome_events;
CREATE TRIGGER trg_guard_outcome_school
  BEFORE INSERT ON public.academic_outcome_events
  FOR EACH ROW EXECUTE FUNCTION public.guard_student_event_school();

-- ── 2. Model and recommendation metadata ─────────────────────
ALTER TABLE public.model_registry
  ADD COLUMN IF NOT EXISTS metrics jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Regressors previously stored R² in accuracy_score.
UPDATE public.model_registry
SET metrics = metrics || jsonb_build_object('r2', accuracy_score),
    accuracy_score = NULL
WHERE algorithm ILIKE '%regressor%' AND accuracy_score IS NOT NULL;

ALTER TABLE public.ai_recommendations
  ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS urgency_score double precision NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS requires_review boolean NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION public.fill_recommendation_metadata()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_model text;
  v_clamped double precision;
BEGIN
  SELECT model_name INTO v_model FROM public.model_registry WHERE id = NEW.model_id;
  v_clamped := greatest(0, least(100, NEW.score));
  NEW.urgency_score := CASE WHEN v_model = 'school_performance' THEN 100 - v_clamped ELSE v_clamped END;

  IF NEW.school_id IS NULL THEN
    NEW.school_id := CASE NEW.entity_type
      WHEN 'school' THEN (SELECT id FROM public.schools WHERE id = NEW.entity_id)
      WHEN 'student' THEN (SELECT school_id FROM public.students WHERE id = NEW.entity_id)
      WHEN 'teacher' THEN (SELECT assigned_school_id FROM public.teachers WHERE id = NEW.entity_id)
      ELSE NULL
    END;
  END IF;

  IF TG_OP = 'INSERT' THEN
    -- Only watch and urgent items enter the human review queue.
    NEW.requires_review := CASE
      WHEN v_model = 'school_performance' THEN v_clamped < 70
      ELSE v_clamped >= 50
    END;
  END IF;
  RETURN NEW;
END;
$$;

UPDATE public.ai_recommendations r
SET school_id = CASE r.entity_type
      WHEN 'school' THEN (SELECT s.id FROM public.schools s WHERE s.id = r.entity_id)
      WHEN 'student' THEN (SELECT st.school_id FROM public.students st WHERE st.id = r.entity_id)
      WHEN 'teacher' THEN (SELECT t.assigned_school_id FROM public.teachers t WHERE t.id = r.entity_id)
      ELSE NULL
    END,
    urgency_score = CASE WHEN m.model_name = 'school_performance'
      THEN 100 - greatest(0, least(100, r.score)) ELSE greatest(0, least(100, r.score)) END,
    requires_review = CASE WHEN m.model_name = 'school_performance' THEN r.score < 70 ELSE r.score >= 50 END
FROM public.model_registry m
WHERE m.id = r.model_id;

-- Demo snapshots are refreshed manually, so they do not expire.
UPDATE public.ai_recommendations SET expires_at = NULL WHERE data_mode = 'demo' AND expires_at IS NOT NULL;

DROP TRIGGER IF EXISTS trg_fill_recommendation_metadata ON public.ai_recommendations;
CREATE TRIGGER trg_fill_recommendation_metadata
  BEFORE INSERT ON public.ai_recommendations
  FOR EACH ROW EXECUTE FUNCTION public.fill_recommendation_metadata();

CREATE INDEX IF NOT EXISTS idx_ai_recommendations_school ON public.ai_recommendations (school_id);
CREATE INDEX IF NOT EXISTS idx_ai_recommendations_entity ON public.ai_recommendations (entity_id, model_id, generated_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_recommendations_review
  ON public.ai_recommendations (data_mode, urgency_score DESC)
  WHERE status = 'pending_review' AND requires_review;
CREATE INDEX IF NOT EXISTS idx_ai_decision_logs_reco ON public.ai_decision_logs (recommendation_id);
CREATE INDEX IF NOT EXISTS idx_enrollment_events_student ON public.enrollment_events (student_id, event_type);
CREATE INDEX IF NOT EXISTS idx_academic_outcomes_student ON public.academic_outcome_events (student_id);
CREATE INDEX IF NOT EXISTS idx_academic_outcomes_school ON public.academic_outcome_events (school_id);
CREATE INDEX IF NOT EXISTS idx_resource_events_school ON public.resource_events (school_id);
CREATE INDEX IF NOT EXISTS idx_assignment_events_teacher ON public.teacher_assignment_events (teacher_id);
CREATE INDEX IF NOT EXISTS idx_quality_scores_entity ON public.data_quality_scores (entity_id, scored_at DESC);
CREATE INDEX IF NOT EXISTS idx_drift_logs_model ON public.model_drift_logs (model_id);
CREATE INDEX IF NOT EXISTS idx_model_metrics_model ON public.model_metrics (model_id);

DROP POLICY IF EXISTS recommendations_read ON public.ai_recommendations;
CREATE POLICY recommendations_read ON public.ai_recommendations
  FOR SELECT TO authenticated USING (
    (
      (SELECT public.has_capability('ai:view'))
      OR (SELECT public.has_capability('governance:view'))
      OR (SELECT public.has_capability('governance:decide'))
      OR (SELECT public.has_capability('simulation:run'))
      OR (SELECT public.has_capability('monitoring:view'))
      OR (SELECT public.has_capability('analytics:view'))
    )
    AND (
      school_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[]))
      OR (school_id IS NULL AND public.recommendation_is_visible(entity_type, entity_id))
    )
  );

DROP POLICY IF EXISTS decision_read ON public.ai_decision_logs;
CREATE POLICY decision_read ON public.ai_decision_logs
  FOR SELECT TO authenticated USING (
    (
      (SELECT public.has_capability('governance:view'))
      OR (SELECT public.has_capability('governance:decide'))
      OR (SELECT public.has_capability('ai:view'))
    )
    AND EXISTS (SELECT 1 FROM public.ai_recommendations r WHERE r.id = recommendation_id)
  );

DROP POLICY IF EXISTS decision_insert ON public.ai_decision_logs;
CREATE POLICY decision_insert ON public.ai_decision_logs
  FOR INSERT TO authenticated WITH CHECK (
    decided_by = (SELECT auth.uid())
    AND (SELECT public.has_capability('governance:decide'))
    AND EXISTS (
      SELECT 1 FROM public.ai_recommendations rec
      WHERE rec.id = recommendation_id
        AND rec.status::text = decision::text
    )
  );

CREATE OR REPLACE FUNCTION public.guard_single_decision()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user = 'authenticated' AND EXISTS (
    SELECT 1 FROM public.ai_decision_logs d WHERE d.recommendation_id = NEW.recommendation_id
  ) THEN
    RAISE EXCEPTION 'This recommendation already has a recorded decision';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_single_decision ON public.ai_decision_logs;
CREATE TRIGGER trg_guard_single_decision
  BEFORE INSERT ON public.ai_decision_logs
  FOR EACH ROW EXECUTE FUNCTION public.guard_single_decision();

DROP POLICY IF EXISTS recommendations_decision_update ON public.ai_recommendations;
CREATE POLICY recommendations_decision_update ON public.ai_recommendations
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.has_capability('governance:decide'))
    AND status = 'pending_review'
    AND (expires_at IS NULL OR expires_at > now())
    AND (
      school_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[]))
      OR (school_id IS NULL AND public.recommendation_is_visible(entity_type, entity_id))
    )
  )
  WITH CHECK (
    (SELECT public.has_capability('governance:decide'))
    AND status IN ('approved', 'overridden', 'dismissed')
  );

-- Reviewers may only change the status column.
REVOKE UPDATE ON public.ai_recommendations FROM anon, authenticated;
GRANT UPDATE (status) ON public.ai_recommendations TO authenticated;

-- A status change must be accompanied by its audit log in the same transaction.
CREATE OR REPLACE FUNCTION public.require_decision_log()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user = 'authenticated' AND NEW.status IS DISTINCT FROM OLD.status AND NOT EXISTS (
    SELECT 1 FROM public.ai_decision_logs d
    WHERE d.recommendation_id = NEW.id AND d.decision::text = NEW.status::text
  ) THEN
    RAISE EXCEPTION 'Recommendation decisions must be recorded through decide_recommendations()';
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_require_decision_log ON public.ai_recommendations;
CREATE CONSTRAINT TRIGGER trg_require_decision_log
  AFTER UPDATE OF status ON public.ai_recommendations
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION public.require_decision_log();

CREATE OR REPLACE FUNCTION public.decide_recommendations(
  p_ids uuid[],
  p_decision public.decision_type,
  p_justification text,
  p_override_reason text DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  IF coalesce(cardinality(p_ids), 0) = 0 OR cardinality(p_ids) > 50 THEN
    RAISE EXCEPTION 'Provide between 1 and 50 recommendations';
  END IF;
  IF length(btrim(coalesce(p_justification, ''))) < 10 THEN
    RAISE EXCEPTION 'Justification must be at least 10 characters';
  END IF;
  IF p_decision = 'overridden' AND length(btrim(coalesce(p_override_reason, ''))) = 0 THEN
    RAISE EXCEPTION 'Override reason is required when overriding a recommendation';
  END IF;

  UPDATE public.ai_recommendations
  SET status = p_decision::text::public.recommendation_status
  WHERE id = ANY(p_ids) AND status = 'pending_review';
  GET DIAGNOSTICS v_count = ROW_COUNT;

  IF v_count <> (SELECT count(DISTINCT x) FROM unnest(p_ids) x) THEN
    RAISE EXCEPTION 'Some recommendations are already resolved, expired, or outside your scope';
  END IF;

  INSERT INTO public.ai_decision_logs (recommendation_id, decided_by, decision, justification, override_reason)
  SELECT DISTINCT x, auth.uid(), p_decision, btrim(p_justification), nullif(btrim(coalesce(p_override_reason, '')), '')
  FROM unnest(p_ids) x;

  RETURN v_count;
END;
$$;

-- Expose reviewer names only for decisions the caller can already see.
CREATE OR REPLACE FUNCTION public.get_decision_reviewers(p_ids uuid[])
RETURNS TABLE (id uuid, full_name text, role public.user_role)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, p.full_name, p.role
  FROM public.user_profiles p
  WHERE p.id = ANY(p_ids)
    AND auth.uid() IS NOT NULL
    AND (public.has_capability('governance:view') OR public.has_capability('ai:view'))
    AND EXISTS (
      SELECT 1
      FROM public.ai_decision_logs d
      JOIN public.ai_recommendations r ON r.id = d.recommendation_id
      WHERE d.decided_by = p.id
        AND r.data_mode = public.current_data_mode()
        AND public.recommendation_is_visible(r.entity_type, r.entity_id)
    );
$$;

-- ── 3. Atomic history ────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.log_student_enrollment()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_actor uuid := auth.uid();
BEGIN
  -- Bulk/service writes record their own history.
  IF v_actor IS NULL THEN RETURN NULL; END IF;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.enrollment_events (student_id, school_id, event_type, event_date, grade_level, recorded_by, data_mode)
    VALUES (NEW.id, NEW.school_id,
      CASE WHEN NEW.enrollment_status = 'transferred_in' THEN 'transfer_in' ELSE 'initial_enrollment' END,
      NEW.enrollment_date, NEW.grade_level, v_actor, NEW.data_mode);
    RETURN NULL;
  END IF;

  IF NEW.school_id IS DISTINCT FROM OLD.school_id THEN
    INSERT INTO public.enrollment_events (student_id, school_id, event_type, event_date, previous_school_id, new_school_id, grade_level, recorded_by, data_mode)
    VALUES (NEW.id, NEW.school_id, 'transfer_in', current_date, OLD.school_id, NEW.school_id, NEW.grade_level, v_actor, NEW.data_mode);
  END IF;
  IF NEW.enrollment_status IS DISTINCT FROM OLD.enrollment_status THEN
    INSERT INTO public.enrollment_events (student_id, school_id, event_type, event_date, grade_level, recorded_by, data_mode)
    VALUES (NEW.id, NEW.school_id,
      CASE NEW.enrollment_status
        WHEN 'dropped_out' THEN 'dropout'
        WHEN 'graduated' THEN 'graduation'
        WHEN 'transferred_out' THEN 'transfer_out'
        WHEN 'enrolled' THEN 'readmission'
        WHEN 'transferred_in' THEN 'transfer_in'
        ELSE NEW.enrollment_status::text
      END,
      current_date, NEW.grade_level, v_actor, NEW.data_mode);
  END IF;
  IF NEW.grade_level IS DISTINCT FROM OLD.grade_level THEN
    INSERT INTO public.enrollment_events (student_id, school_id, event_type, event_date, grade_level, recorded_by, data_mode)
    VALUES (NEW.id, NEW.school_id,
      CASE WHEN NEW.grade_level > OLD.grade_level THEN 'grade_promotion' ELSE 'grade_repetition' END,
      current_date, NEW.grade_level, v_actor, NEW.data_mode);
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_log_student_enrollment ON public.students;
CREATE TRIGGER trg_log_student_enrollment
  AFTER INSERT OR UPDATE ON public.students
  FOR EACH ROW EXECUTE FUNCTION public.log_student_enrollment();

DROP POLICY IF EXISTS assignment_update ON public.teacher_assignment_events;
CREATE POLICY assignment_update ON public.teacher_assignment_events
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.has_capability('teachers:write'))
    AND school_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[]))
  )
  WITH CHECK (
    (SELECT public.has_capability('teachers:write'))
    AND school_id = ANY(coalesce((SELECT public.visible_school_ids()), '{}'::uuid[]))
  );

CREATE OR REPLACE FUNCTION public.log_teacher_assignment()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN NULL; END IF;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.teacher_assignment_events (teacher_id, school_id, effective_date, assignment_type, data_mode)
    VALUES (NEW.id, NEW.assigned_school_id, current_date, 'primary_assignment', NEW.data_mode);
  ELSIF NEW.assigned_school_id IS DISTINCT FROM OLD.assigned_school_id THEN
    UPDATE public.teacher_assignment_events SET end_date = current_date
    WHERE teacher_id = NEW.id AND end_date IS NULL;
    INSERT INTO public.teacher_assignment_events (teacher_id, school_id, effective_date, assignment_type, data_mode)
    VALUES (NEW.id, NEW.assigned_school_id, current_date, 'transfer', NEW.data_mode);
  ELSIF NEW.employment_status = 'terminated' AND OLD.employment_status <> 'terminated' THEN
    UPDATE public.teacher_assignment_events SET end_date = current_date
    WHERE teacher_id = NEW.id AND end_date IS NULL;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_log_teacher_assignment ON public.teachers;
CREATE TRIGGER trg_log_teacher_assignment
  AFTER INSERT OR UPDATE ON public.teachers
  FOR EACH ROW EXECUTE FUNCTION public.log_teacher_assignment();

-- ── 4. Feature views ─────────────────────────────────────────
-- Demo snapshots are anchored to their latest attendance day so they stay usable.
CREATE OR REPLACE VIEW public.feature_anchor_dates
WITH (security_invoker = true) AS
SELECT m.mode AS data_mode,
  CASE WHEN m.mode = 'demo'
    THEN coalesce((SELECT max(a.event_date) FROM public.attendance_events a WHERE a.data_mode = 'demo'), current_date)
    ELSE current_date
  END AS anchor_date
FROM unnest(enum_range(NULL::public.data_mode)) AS m(mode);

CREATE OR REPLACE VIEW public.mv_school_aggregate_features
WITH (security_invoker = true) AS
WITH student_counts AS (
  SELECT s.id AS school_id, s.data_mode,
    count(st.id) FILTER (WHERE st.enrollment_status IN ('enrolled', 'transferred_in'))::integer AS total_enrolled,
    count(st.id) FILTER (WHERE st.enrollment_status IN ('enrolled', 'transferred_in') AND st.gender = 'female')::integer AS enrolled_female,
    count(st.id) FILTER (WHERE st.enrollment_status IN ('enrolled', 'transferred_in') AND st.gender = 'male')::integer AS enrolled_male
  FROM public.schools s
  LEFT JOIN public.students st ON st.school_id = s.id AND st.data_mode = s.data_mode
  GROUP BY s.id, s.data_mode
),
teacher_counts AS (
  SELECT s.id AS school_id, s.data_mode,
    count(t.id) FILTER (WHERE t.is_active AND t.employment_status <> 'terminated')::integer AS total_teachers,
    count(t.id) FILTER (
      WHERE t.is_active AND t.employment_status <> 'terminated'
        AND t.qualification_level IN ('diploma', 'degree', 'masters', 'phd')
    )::integer AS qualified_teachers
  FROM public.schools s
  LEFT JOIN public.teachers t ON t.assigned_school_id = s.id AND t.data_mode = s.data_mode
  GROUP BY s.id, s.data_mode
),
attendance_counts AS (
  SELECT a.school_id, a.data_mode,
    count(*) FILTER (WHERE a.status <> 'excused') AS attendance_events_30d,
    count(*) FILTER (WHERE a.status IN ('present', 'late')) AS attended_events_30d
  FROM public.attendance_events a
  JOIN public.feature_anchor_dates f ON f.data_mode = a.data_mode
  WHERE a.event_date >= f.anchor_date - 30 AND a.event_date <= f.anchor_date
  GROUP BY a.school_id, a.data_mode
),
textbook_stock AS (
  SELECT r.school_id, r.data_mode,
    sum(CASE
      WHEN r.event_type IN ('delivery', 'return') THEN r.quantity
      WHEN r.event_type IN ('issue', 'loss') THEN -r.quantity
      ELSE 0 END)::double precision AS textbook_stock_estimate
  FROM public.resource_events r
  WHERE lower(r.resource_type) LIKE '%textbook%'
  GROUP BY r.school_id, r.data_mode
)
SELECT
  s.id AS school_id,
  s.data_mode,
  sc.total_enrolled,
  sc.enrolled_female,
  tc.total_teachers,
  tc.qualified_teachers,
  sc.total_enrolled::double precision / nullif(tc.total_teachers, 0) AS student_teacher_ratio,
  ac.attended_events_30d::double precision / nullif(ac.attendance_events_30d, 0) AS school_attendance_rate_30d,
  ts.textbook_stock_estimate::double precision AS textbook_stock_estimate,
  sc.enrolled_female::double precision / nullif(sc.enrolled_male, 0) AS gender_parity_index,
  s.has_electricity,
  s.has_water,
  s.has_latrine,
  sc.enrolled_male
FROM public.schools s
JOIN student_counts sc ON sc.school_id = s.id AND sc.data_mode = s.data_mode
JOIN teacher_counts tc ON tc.school_id = s.id AND tc.data_mode = s.data_mode
LEFT JOIN attendance_counts ac ON ac.school_id = s.id AND ac.data_mode = s.data_mode
LEFT JOIN textbook_stock ts ON ts.school_id = s.id AND ts.data_mode = s.data_mode
WHERE s.operational_status = 'active';

-- Shared student feature computation. Dropped-out students are anchored at their dropout date.
CREATE OR REPLACE VIEW public.student_feature_base
WITH (security_invoker = true) AS
WITH dropouts AS (
  SELECT e.student_id, max(e.event_date) AS dropout_date
  FROM public.enrollment_events e
  WHERE e.event_type = 'dropout'
  GROUP BY e.student_id
),
cohort AS MATERIALIZED (
  SELECT st.*,
    (st.enrollment_status = 'dropped_out') AS is_dropout,
    CASE WHEN st.enrollment_status = 'dropped_out'
      THEN coalesce(d.dropout_date, f.anchor_date) ELSE f.anchor_date END AS anchor_date
  FROM public.students st
  JOIN public.feature_anchor_dates f ON f.data_mode = st.data_mode
  LEFT JOIN dropouts d ON d.student_id = st.id
  WHERE st.enrollment_status IN ('enrolled', 'transferred_in', 'dropped_out')
),
att AS MATERIALIZED (
  SELECT a.student_id, a.event_date, a.status, c.anchor_date,
    max(a.event_date) FILTER (WHERE a.status <> 'absent') OVER (PARTITION BY a.student_id) AS last_non_absent_date
  FROM public.attendance_events a
  JOIN cohort c ON c.id = a.student_id AND c.data_mode = a.data_mode
  WHERE a.event_date <= c.anchor_date
),
attendance_base AS MATERIALIZED (
  SELECT student_id,
    count(*) FILTER (WHERE event_date >= anchor_date - 30 AND status <> 'excused') AS events_30d,
    count(*) FILTER (WHERE event_date >= anchor_date - 30 AND status IN ('present', 'late')) AS attended_30d,
    count(*) FILTER (WHERE event_date >= anchor_date - 60 AND status <> 'excused') AS events_60d,
    count(*) FILTER (WHERE event_date >= anchor_date - 60 AND status IN ('present', 'late')) AS attended_60d,
    count(*) FILTER (WHERE event_date >= anchor_date - 90 AND status <> 'excused') AS events_90d,
    count(*) FILTER (WHERE event_date >= anchor_date - 90 AND status IN ('present', 'late')) AS attended_90d,
    count(*) FILTER (WHERE status = 'absent')::integer AS total_absences_all_time,
    count(*) FILTER (WHERE event_date >= anchor_date - 90)::integer AS attendance_records_90d,
    count(*) FILTER (WHERE status = 'absent' AND (last_non_absent_date IS NULL OR event_date > last_non_absent_date))::integer AS consecutive_absences
  FROM att GROUP BY student_id
),
school_features AS MATERIALIZED (
  SELECT school_id, data_mode, student_teacher_ratio, school_attendance_rate_30d, textbook_stock_estimate
  FROM public.mv_school_aggregate_features
),
ranked_outcomes AS (
  SELECT o.student_id, o.data_mode, o.score, o.is_absent,
    dense_rank() OVER (PARTITION BY o.student_id, o.data_mode ORDER BY o.term_id DESC) AS term_rank
  FROM public.academic_outcome_events o
),
outcome_summary AS MATERIALIZED (
  SELECT o.student_id, o.data_mode,
    avg(o.score) FILTER (WHERE o.term_rank = 1) AS avg_score_current_term,
    avg(o.score) FILTER (WHERE o.term_rank = 2) AS avg_score_prev_term,
    count(*) FILTER (WHERE o.term_rank = 1 AND o.score IS NOT NULL AND o.score < 50)::integer AS failing_subjects_count,
    count(*) FILTER (WHERE o.term_rank = 1 AND o.is_absent)::double precision
      / nullif(count(*) FILTER (WHERE o.term_rank = 1), 0) AS exam_absence_rate
  FROM ranked_outcomes o GROUP BY o.student_id, o.data_mode
)
SELECT
  c.id AS student_id,
  c.school_id,
  c.data_mode,
  c.gender,
  c.grade_level,
  c.distance_to_school_km,
  s.has_electricity,
  s.has_water,
  ab.attended_30d::double precision / nullif(ab.events_30d, 0) AS attendance_rate_30d,
  ab.attended_60d::double precision / nullif(ab.events_60d, 0) AS attendance_rate_60d,
  ab.attended_90d::double precision / nullif(ab.events_90d, 0) AS attendance_rate_90d,
  coalesce(ab.consecutive_absences, 0) AS consecutive_absences,
  coalesce(ab.total_absences_all_time, 0) AS total_absences_all_time,
  coalesce(ab.attendance_records_90d, 0) AS attendance_records_90d,
  os.avg_score_current_term,
  os.avg_score_prev_term,
  (os.avg_score_current_term - os.avg_score_prev_term) AS score_trend,
  coalesce(os.failing_subjects_count, 0) AS failing_subjects_count,
  os.exam_absence_rate,
  sf.student_teacher_ratio,
  sf.school_attendance_rate_30d,
  sf.textbook_stock_estimate,
  (
    CASE WHEN coalesce(ab.events_90d, 0) > 0 THEN 1 ELSE 0 END
    + CASE WHEN os.avg_score_current_term IS NOT NULL THEN 1 ELSE 0 END
    + CASE WHEN c.distance_to_school_km IS NOT NULL THEN 1 ELSE 0 END
    + CASE WHEN sf.student_teacher_ratio IS NOT NULL THEN 1 ELSE 0 END
    + CASE WHEN sf.school_attendance_rate_30d IS NOT NULL THEN 1 ELSE 0 END
    + CASE WHEN s.has_electricity IS NOT NULL THEN 1 ELSE 0 END
    + CASE WHEN s.has_water IS NOT NULL THEN 1 ELSE 0 END
    + CASE WHEN sf.textbook_stock_estimate IS NOT NULL THEN 1 ELSE 0 END
  )::double precision / 8.0 AS feature_completeness,
  c.is_dropout,
  c.enrollment_status
FROM cohort c
JOIN public.schools s ON s.id = c.school_id AND s.data_mode = c.data_mode
LEFT JOIN attendance_base ab ON ab.student_id = c.id
LEFT JOIN outcome_summary os ON os.student_id = c.id AND os.data_mode = c.data_mode
LEFT JOIN school_features sf ON sf.school_id = c.school_id AND sf.data_mode = c.data_mode;

CREATE OR REPLACE VIEW public.mv_dropout_risk_features
WITH (security_invoker = true) AS
SELECT student_id, school_id, data_mode, gender, grade_level, distance_to_school_km,
  has_electricity, has_water, attendance_rate_30d, attendance_rate_60d, attendance_rate_90d,
  consecutive_absences, total_absences_all_time, attendance_records_90d,
  avg_score_current_term, avg_score_prev_term, score_trend, failing_subjects_count,
  exam_absence_rate, student_teacher_ratio, school_attendance_rate_30d,
  textbook_stock_estimate, feature_completeness
FROM public.student_feature_base
WHERE NOT is_dropout;

GRANT SELECT ON public.feature_anchor_dates, public.student_feature_base,
  public.mv_school_aggregate_features, public.mv_dropout_risk_features TO authenticated, service_role;
REVOKE ALL ON public.feature_anchor_dates, public.student_feature_base FROM anon;

-- ── 5. Aggregation RPCs (RLS applies) ────────────────────────
CREATE OR REPLACE FUNCTION public.get_school_attendance_history(p_school_id uuid, p_days integer DEFAULT 30)
RETURNS TABLE (event_date date, total bigint, present bigint, absent bigint, late bigint, excused bigint)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT a.event_date, count(*),
    count(*) FILTER (WHERE a.status = 'present'),
    count(*) FILTER (WHERE a.status = 'absent'),
    count(*) FILTER (WHERE a.status = 'late'),
    count(*) FILTER (WHERE a.status = 'excused')
  FROM public.attendance_events a
  JOIN public.feature_anchor_dates f ON f.data_mode = a.data_mode
  WHERE a.school_id = p_school_id AND a.event_date >= f.anchor_date - p_days
  GROUP BY a.event_date
  ORDER BY a.event_date DESC;
$$;

CREATE OR REPLACE FUNCTION public.get_school_grade_levels(p_school_id uuid)
RETURNS TABLE (grade_level integer)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT DISTINCT st.grade_level FROM public.students st
  WHERE st.school_id = p_school_id AND st.enrollment_status IN ('enrolled', 'transferred_in')
  ORDER BY 1;
$$;

CREATE OR REPLACE FUNCTION public.get_inventory_stock(p_school_ids uuid[])
RETURNS TABLE (school_id uuid, resource_type text, current_stock bigint, last_event_date date)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT r.school_id, r.resource_type,
    sum(CASE WHEN r.event_type IN ('delivery', 'return') THEN r.quantity
             WHEN r.event_type IN ('issue', 'loss') THEN -r.quantity ELSE 0 END)::bigint,
    max(r.event_date)
  FROM public.resource_events r
  WHERE r.school_id = ANY(p_school_ids)
  GROUP BY r.school_id, r.resource_type;
$$;

CREATE OR REPLACE FUNCTION public.get_average_data_quality()
RETURNS double precision
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT avg(latest.composite_score) FROM (
    SELECT DISTINCT ON (q.entity_id) q.composite_score
    FROM public.data_quality_scores q
    WHERE q.entity_type = 'school' AND q.composite_score IS NOT NULL
    ORDER BY q.entity_id, q.scored_at DESC
  ) latest;
$$;

CREATE OR REPLACE FUNCTION public.get_analytics_aggregates()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'enrollment', coalesce((
      SELECT jsonb_agg(x) FROM (
        SELECT grade_level, gender, count(*) AS count FROM public.students
        WHERE enrollment_status IN ('enrolled', 'transferred_in')
        GROUP BY grade_level, gender
      ) x), '[]'::jsonb),
    'student_gender', coalesce((
      SELECT jsonb_object_agg(gender, c) FROM (
        SELECT gender, count(*) AS c FROM public.students GROUP BY gender) g), '{}'::jsonb),
    'teacher_gender', coalesce((
      SELECT jsonb_object_agg(gender, c) FROM (
        SELECT gender, count(*) AS c FROM public.teachers GROUP BY gender) g), '{}'::jsonb),
    'subjects', coalesce((
      SELECT jsonb_agg(x) FROM (
        SELECT subject_id, avg(score) AS avg_score,
          avg((score >= 50)::int) AS pass_rate, count(*) AS exams
        FROM public.academic_outcome_events
        WHERE NOT is_absent AND score IS NOT NULL
        GROUP BY subject_id
      ) x), '[]'::jsonb),
    'recommendation_status', coalesce((
      SELECT jsonb_object_agg(status, c) FROM (
        SELECT status, count(*) AS c FROM public.ai_recommendations GROUP BY status) r), '{}'::jsonb)
  );
$$;

CREATE OR REPLACE FUNCTION public.get_recommendation_summary()
RETURNS TABLE (model_name text, pending bigint, review_pending bigint, urgent bigint, watch bigint, routine bigint)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT m.model_name,
    count(*),
    count(*) FILTER (WHERE r.requires_review),
    count(*) FILTER (WHERE CASE WHEN m.model_name = 'school_performance' THEN r.score < 50 ELSE r.score >= 70 END),
    count(*) FILTER (WHERE r.score >= 50 AND r.score < 70),
    count(*) FILTER (WHERE CASE WHEN m.model_name = 'school_performance' THEN r.score >= 70 ELSE r.score < 50 END)
  FROM public.ai_recommendations r
  JOIN public.model_registry m ON m.id = r.model_id
  WHERE r.status = 'pending_review' AND (r.expires_at IS NULL OR r.expires_at > now())
  GROUP BY m.model_name;
$$;

CREATE OR REPLACE FUNCTION public.get_decision_summary()
RETURNS TABLE (decision public.decision_type, total bigint)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT d.decision, count(*) FROM public.ai_decision_logs d GROUP BY d.decision;
$$;

CREATE OR REPLACE FUNCTION public.get_model_gender_breakdown(p_model_id uuid)
RETURNS TABLE (gender public.gender, avg_score double precision, total bigint)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT st.gender, avg(r.score), count(*)
  FROM public.ai_recommendations r
  JOIN public.students st ON st.id = r.entity_id
  WHERE r.model_id = p_model_id AND r.entity_type = 'student' AND r.status = 'pending_review'
  GROUP BY st.gender;
$$;

CREATE OR REPLACE FUNCTION public.expire_recommendations()
RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE v_count integer;
BEGIN
  UPDATE public.ai_recommendations SET status = 'expired'
  WHERE status = 'pending_review' AND expires_at IS NOT NULL AND expires_at <= now();
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

DO $$
DECLARE fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'public.decide_recommendations(uuid[], public.decision_type, text, text)',
    'public.get_decision_reviewers(uuid[])',
    'public.get_school_attendance_history(uuid, integer)',
    'public.get_school_grade_levels(uuid)',
    'public.get_inventory_stock(uuid[])',
    'public.get_average_data_quality()',
    'public.get_analytics_aggregates()',
    'public.get_recommendation_summary()',
    'public.get_decision_summary()',
    'public.get_model_gender_breakdown(uuid)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', fn);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', fn);
  END LOOP;
END $$;

REVOKE ALL ON FUNCTION public.expire_recommendations() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expire_recommendations() TO service_role;

NOTIFY pgrst, 'reload schema';

-- Search acceleration (pg_trgm GIN indexes) and governance queue indexes

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Schools: name, alternate_name, emis_code
CREATE INDEX IF NOT EXISTS idx_schools_name_trgm
  ON public.schools USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_schools_alt_name_trgm
  ON public.schools USING gin (alternate_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_schools_emis_code_trgm
  ON public.schools USING gin (emis_code gin_trgm_ops);

-- Students: full_name
CREATE INDEX IF NOT EXISTS idx_students_full_name_trgm
  ON public.students USING gin (full_name gin_trgm_ops);

-- Teachers: full_name & subject_specialization
CREATE INDEX IF NOT EXISTS idx_teachers_full_name_trgm
  ON public.teachers USING gin (full_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_teachers_subject_trgm
  ON public.teachers USING gin (subject_specialization gin_trgm_ops);

-- Organizational units: name & code
CREATE INDEX IF NOT EXISTS idx_org_units_name_trgm
  ON public.organizational_units USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_org_units_code_trgm
  ON public.organizational_units USING gin (code gin_trgm_ops);

-- Governance pending & audit queries at scale
CREATE INDEX IF NOT EXISTS idx_ai_recommendations_queue
  ON public.ai_recommendations (data_mode, status, model_id, score DESC);

CREATE INDEX IF NOT EXISTS idx_ai_decision_logs_recent
  ON public.ai_decision_logs (decided_at DESC, decision);

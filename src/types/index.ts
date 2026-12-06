// ============================================================
// Education Platform - Global Type Definitions
// Mirrors database enums and core entity shapes exactly
// ============================================================

// ── Data Mode ────────────────────────────────────────────────
export type DataMode = 'demo' | 'operational'

// ── Configurable Organizational Hierarchy ────────────────────
export interface OrganizationalUnit {
  id: string
  organization_id: string
  parent_unit_id: string | null
  name: string
  code: string | null
  level_id: string
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface OrganizationalLevel {
  id: string
  organization_id: string
  name: string
  label: string
  sort_order: number
  is_active: boolean
}

export interface Organization {
  id: string
  name: string
  code: string | null
  is_active: boolean
}

// ── User & Auth ───────────────────────────────────────────────
export type UserRole =
  | 'super_admin'
  | 'organization_admin'
  | 'unit_admin'
  | 'institution_admin'
  | 'teacher'
  | 'analyst'
  | 'auditor'

export interface UserProfile {
  id: string
  full_name: string
  role: UserRole
  organization_id: string | null
  unit_id: string | null
  school_id: string | null
  is_active: boolean
  must_change_credentials: boolean
  capability_grants?: string[]
  capability_revokes?: string[]
  created_at: string
  updated_at: string
}

// ── Schools ───────────────────────────────────────────────────
export type SchoolType =
  | 'primary'
  | 'secondary'
  | 'preparatory'
  | 'tvet'
  | 'special_needs'
  | 'informal'

export type OperationalStatus =
  | 'active'
  | 'inactive'
  | 'under_construction'
  | 'merged'
  | 'closed'

export interface School {
  id: string
  unit_id: string
  name: string
  alternate_name: string | null
  school_type: SchoolType
  operational_status: OperationalStatus
  emis_code: string | null
  latitude: number | null
  longitude: number | null
  established_year: number | null
  total_classrooms: number | null
  has_electricity: boolean | null
  has_water: boolean | null
  has_latrine: boolean | null
  data_mode: DataMode
  created_at: string
  updated_at: string
}

// ── Teachers ──────────────────────────────────────────────────
export type QualificationLevel =
  | 'certificate'
  | 'diploma'
  | 'degree'
  | 'masters'
  | 'phd'

export type EmploymentStatus =
  | 'permanent'
  | 'contract'
  | 'volunteer'
  | 'on_leave'
  | 'terminated'

export type Gender = 'male' | 'female' | 'not_specified'

export interface Teacher {
  id: string
  user_profile_id: string | null
  assigned_school_id: string
  full_name: string
  gender: Gender
  birth_year: number | null
  qualification_level: QualificationLevel
  subject_specialization: string
  secondary_subjects: string[] | null
  employment_status: EmploymentStatus
  years_of_experience: number | null
  is_active: boolean
  data_mode: DataMode
  created_at: string
  updated_at: string
}

// ── Students ──────────────────────────────────────────────────
export type EnrollmentStatus =
  | 'enrolled'
  | 'transferred_in'
  | 'transferred_out'
  | 'dropped_out'
  | 'graduated'
  | 'deceased'

export interface Student {
  id: string
  school_id: string
  full_name: string
  gender: Gender
  birth_year: number | null
  grade_level: number
  enrollment_status: EnrollmentStatus
  enrollment_date: string
  distance_to_school_km: number | null
  data_mode: DataMode
  created_at: string
  updated_at: string
}

// ── Events ────────────────────────────────────────────────────
export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused'

export interface AttendanceEvent {
  id: string
  student_id: string
  school_id: string
  event_date: string
  status: AttendanceStatus
  recorded_by: string | null
  source: string
  notes: string | null
  data_mode: DataMode
  created_at: string
}

// ── AI & Governance ───────────────────────────────────────────
export type RecommendationStatus =
  | 'pending_review'
  | 'approved'
  | 'overridden'
  | 'dismissed'
  | 'expired'

export type DecisionType = 'approved' | 'overridden' | 'dismissed'

export type TrainingSource = 'synthetic' | 'proxy' | 'real'

export interface ModelRegistry {
  id: string
  model_name: string
  model_version: string
  description: string | null
  training_source: TrainingSource
  data_mode: DataMode
  feature_columns: string[]
  target_variable: string
  algorithm: string
  accuracy_score: number | null
  f1_score: number | null
  roc_auc: number | null
  is_active: boolean
  training_date: string
  deployed_at: string | null
  created_at: string
}

export interface ShapDriver {
  feature: string
  value: number
  impact: 'positive' | 'negative'
  display_label: string
}

export interface AiRecommendation {
  id: string
  model_id: string
  entity_type: 'student' | 'teacher' | 'school' | 'zone'
  entity_id: string
  score: number
  confidence: number
  confidence_band_low: number | null
  confidence_band_high: number | null
  shap_drivers: ShapDriver[]
  data_sufficiency_note: string | null
  completeness_at_inference: number | null
  status: RecommendationStatus
  generated_at: string
  expires_at: string | null
  data_mode: DataMode
}

export interface AiDecisionLog {
  id: string
  recommendation_id: string
  decided_by: string
  decision: DecisionType
  justification: string
  override_reason: string | null
  decided_at: string
}

// ── Data Quality ──────────────────────────────────────────────
export interface DataQualityScore {
  id: string
  entity_type: string
  entity_id: string
  completeness_score: number
  freshness_score: number
  consistency_score: number
  composite_score: number
  missing_fields: string[] | null
  staleness_days: number | null
  flags: Record<string, unknown> | null
  data_mode: DataMode
  scored_at: string
}

// ── ML Feature Views ──────────────────────────────────────────
export interface DropoutRiskFeatures {
  student_id: string
  school_id: string
  grade_level: number
  gender: Gender
  distance_to_school_km: number | null
  attendance_rate_30d: number | null
  attendance_rate_60d: number | null
  attendance_rate_90d: number | null
  consecutive_absences: number
  avg_score_current_term: number | null
  score_trend: number | null
  failing_subjects_count: number
  student_teacher_ratio: number | null
  feature_completeness: number
  data_mode: DataMode
  computed_at: string
}

// ── API Response Wrappers ─────────────────────────────────────
export interface ApiResponse<T> {
  data: T | null
  error: string | null
}

export interface PaginatedResponse<T> {
  data: T[]
  count: number
  page: number
  page_size: number
}

// ── Confidence Badge ──────────────────────────────────────────
// Used across all AI-surfacing UI components
export type ConfidenceLevel = 'high' | 'medium' | 'low' | 'insufficient'

export function getConfidenceLevel(
  confidence: number,
  completeness: number | null
): ConfidenceLevel {
  if (completeness !== null && completeness < 0.4) return 'insufficient'
  if (confidence >= 0.75) return 'high'
  if (confidence >= 0.5) return 'medium'
  return 'low'
}
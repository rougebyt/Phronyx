/* eslint-disable @typescript-eslint/no-explicit-any */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

type TableContract = {
  Row: any
  Insert: any
  Update: any
  Relationships: never[]
}

export type Database = {
  __InternalSupabase: { PostgrestVersion: '14.5' }
  public: {
    Tables: {
      organizations: TableContract
      organizational_levels: TableContract
      organizational_units: TableContract
      user_profiles: TableContract
      schools: TableContract
      teachers: TableContract
      students: TableContract
      attendance_events: TableContract
      enrollment_events: TableContract
      academic_outcome_events: TableContract
      resource_events: TableContract
      teacher_assignment_events: TableContract
      data_quality_scores: TableContract
      model_registry: TableContract
      ai_recommendations: TableContract
      ai_decision_logs: TableContract
      model_drift_logs: TableContract
      model_metrics: TableContract
      [key: string]: TableContract
    }
    Views: Record<string, never>
    Functions: {
      visible_school_ids: { Args: never; Returns: string[] }
      unit_is_within_scope: { Args: { root_unit_id: string; candidate_unit_id: string }; Returns: boolean }
    }
    Enums: {
      data_mode: 'demo' | 'operational'
      user_role: 'super_admin' | 'organization_admin' | 'unit_admin' | 'institution_admin' | 'teacher' | 'analyst' | 'auditor'
      school_type: 'primary' | 'secondary' | 'preparatory' | 'tvet' | 'special_needs' | 'informal'
      operational_status: 'active' | 'inactive' | 'under_construction' | 'merged' | 'closed'
      gender: 'male' | 'female' | 'not_specified'
      qualification_level: 'certificate' | 'diploma' | 'degree' | 'masters' | 'phd'
      employment_status: 'permanent' | 'contract' | 'volunteer' | 'on_leave' | 'terminated'
      enrollment_status: 'enrolled' | 'transferred_in' | 'transferred_out' | 'dropped_out' | 'graduated' | 'deceased'
      attendance_status: 'present' | 'absent' | 'late' | 'excused'
      resource_event_type: 'delivery' | 'issue' | 'transfer' | 'maintenance' | 'loss' | 'return'
      recommendation_status: 'pending_review' | 'approved' | 'overridden' | 'dismissed' | 'expired'
      decision_type: 'approved' | 'overridden' | 'dismissed'
      training_source: 'synthetic' | 'proxy' | 'real'
      quality_trigger: 'scheduled' | 'manual' | 'ingestion' | 'model'
    }
    CompositeTypes: Record<string, never>
  }
}

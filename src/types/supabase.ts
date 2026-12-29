export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      academic_outcome_events: {
        Row: {
          created_at: string
          data_mode: Database["public"]["Enums"]["data_mode"]
          grade: string | null
          id: string
          is_absent: boolean
          recorded_by: string | null
          school_id: string
          score: number | null
          student_id: string
          subject_id: string
          term_id: string
        }
        Insert: {
          created_at?: string
          data_mode?: Database["public"]["Enums"]["data_mode"]
          grade?: string | null
          id?: string
          is_absent?: boolean
          recorded_by?: string | null
          school_id: string
          score?: number | null
          student_id: string
          subject_id: string
          term_id: string
        }
        Update: {
          created_at?: string
          data_mode?: Database["public"]["Enums"]["data_mode"]
          grade?: string | null
          id?: string
          is_absent?: boolean
          recorded_by?: string | null
          school_id?: string
          score?: number | null
          student_id?: string
          subject_id?: string
          term_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "academic_outcome_events_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academic_outcome_events_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "mv_school_aggregate_features"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "academic_outcome_events_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academic_outcome_events_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "mv_dropout_risk_features"
            referencedColumns: ["student_id"]
          },
          {
            foreignKeyName: "academic_outcome_events_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "student_feature_base"
            referencedColumns: ["student_id"]
          },
          {
            foreignKeyName: "academic_outcome_events_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_decision_logs: {
        Row: {
          decided_at: string
          decided_by: string
          decision: Database["public"]["Enums"]["decision_type"]
          id: string
          justification: string
          override_reason: string | null
          recommendation_id: string
        }
        Insert: {
          decided_at?: string
          decided_by: string
          decision: Database["public"]["Enums"]["decision_type"]
          id?: string
          justification: string
          override_reason?: string | null
          recommendation_id: string
        }
        Update: {
          decided_at?: string
          decided_by?: string
          decision?: Database["public"]["Enums"]["decision_type"]
          id?: string
          justification?: string
          override_reason?: string | null
          recommendation_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_decision_logs_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_decision_logs_recommendation_id_fkey"
            columns: ["recommendation_id"]
            isOneToOne: false
            referencedRelation: "ai_recommendations"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_recommendations: {
        Row: {
          completeness_at_inference: number | null
          confidence: number
          confidence_band_high: number | null
          confidence_band_low: number | null
          data_mode: Database["public"]["Enums"]["data_mode"]
          data_sufficiency_note: string | null
          entity_id: string
          entity_type: string
          expires_at: string | null
          generated_at: string
          id: string
          model_id: string
          raw_output: Json | null
          requires_review: boolean
          school_id: string | null
          score: number
          shap_drivers: Json
          status: Database["public"]["Enums"]["recommendation_status"]
          urgency_score: number
        }
        Insert: {
          completeness_at_inference?: number | null
          confidence: number
          confidence_band_high?: number | null
          confidence_band_low?: number | null
          data_mode?: Database["public"]["Enums"]["data_mode"]
          data_sufficiency_note?: string | null
          entity_id: string
          entity_type: string
          expires_at?: string | null
          generated_at?: string
          id?: string
          model_id: string
          raw_output?: Json | null
          requires_review?: boolean
          school_id?: string | null
          score: number
          shap_drivers?: Json
          status?: Database["public"]["Enums"]["recommendation_status"]
          urgency_score?: number
        }
        Update: {
          completeness_at_inference?: number | null
          confidence?: number
          confidence_band_high?: number | null
          confidence_band_low?: number | null
          data_mode?: Database["public"]["Enums"]["data_mode"]
          data_sufficiency_note?: string | null
          entity_id?: string
          entity_type?: string
          expires_at?: string | null
          generated_at?: string
          id?: string
          model_id?: string
          raw_output?: Json | null
          requires_review?: boolean
          school_id?: string | null
          score?: number
          shap_drivers?: Json
          status?: Database["public"]["Enums"]["recommendation_status"]
          urgency_score?: number
        }
        Relationships: [
          {
            foreignKeyName: "ai_recommendations_model_id_fkey"
            columns: ["model_id"]
            isOneToOne: false
            referencedRelation: "model_registry"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_recommendations_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "mv_school_aggregate_features"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "ai_recommendations_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_events: {
        Row: {
          created_at: string
          data_mode: Database["public"]["Enums"]["data_mode"]
          event_date: string
          id: string
          notes: string | null
          recorded_by: string | null
          school_id: string
          source: string
          status: Database["public"]["Enums"]["attendance_status"]
          student_id: string
        }
        Insert: {
          created_at?: string
          data_mode?: Database["public"]["Enums"]["data_mode"]
          event_date: string
          id?: string
          notes?: string | null
          recorded_by?: string | null
          school_id: string
          source?: string
          status: Database["public"]["Enums"]["attendance_status"]
          student_id: string
        }
        Update: {
          created_at?: string
          data_mode?: Database["public"]["Enums"]["data_mode"]
          event_date?: string
          id?: string
          notes?: string | null
          recorded_by?: string | null
          school_id?: string
          source?: string
          status?: Database["public"]["Enums"]["attendance_status"]
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_events_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_events_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "mv_school_aggregate_features"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "attendance_events_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_events_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "mv_dropout_risk_features"
            referencedColumns: ["student_id"]
          },
          {
            foreignKeyName: "attendance_events_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "student_feature_base"
            referencedColumns: ["student_id"]
          },
          {
            foreignKeyName: "attendance_events_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      data_quality_scores: {
        Row: {
          completeness_score: number
          composite_score: number | null
          consistency_score: number
          data_mode: Database["public"]["Enums"]["data_mode"]
          entity_id: string
          entity_type: string
          flags: Json | null
          freshness_score: number
          id: string
          missing_fields: string[] | null
          scored_at: string
          staleness_days: number | null
          trigger: Database["public"]["Enums"]["quality_trigger"]
        }
        Insert: {
          completeness_score: number
          composite_score?: number | null
          consistency_score: number
          data_mode?: Database["public"]["Enums"]["data_mode"]
          entity_id: string
          entity_type: string
          flags?: Json | null
          freshness_score: number
          id?: string
          missing_fields?: string[] | null
          scored_at?: string
          staleness_days?: number | null
          trigger?: Database["public"]["Enums"]["quality_trigger"]
        }
        Update: {
          completeness_score?: number
          composite_score?: number | null
          consistency_score?: number
          data_mode?: Database["public"]["Enums"]["data_mode"]
          entity_id?: string
          entity_type?: string
          flags?: Json | null
          freshness_score?: number
          id?: string
          missing_fields?: string[] | null
          scored_at?: string
          staleness_days?: number | null
          trigger?: Database["public"]["Enums"]["quality_trigger"]
        }
        Relationships: []
      }
      enrollment_events: {
        Row: {
          created_at: string
          data_mode: Database["public"]["Enums"]["data_mode"]
          event_date: string
          event_type: string
          grade_level: number | null
          id: string
          new_school_id: string | null
          previous_school_id: string | null
          recorded_by: string | null
          school_id: string
          student_id: string
        }
        Insert: {
          created_at?: string
          data_mode?: Database["public"]["Enums"]["data_mode"]
          event_date: string
          event_type: string
          grade_level?: number | null
          id?: string
          new_school_id?: string | null
          previous_school_id?: string | null
          recorded_by?: string | null
          school_id: string
          student_id: string
        }
        Update: {
          created_at?: string
          data_mode?: Database["public"]["Enums"]["data_mode"]
          event_date?: string
          event_type?: string
          grade_level?: number | null
          id?: string
          new_school_id?: string | null
          previous_school_id?: string | null
          recorded_by?: string | null
          school_id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "enrollment_events_new_school_id_fkey"
            columns: ["new_school_id"]
            isOneToOne: false
            referencedRelation: "mv_school_aggregate_features"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "enrollment_events_new_school_id_fkey"
            columns: ["new_school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrollment_events_previous_school_id_fkey"
            columns: ["previous_school_id"]
            isOneToOne: false
            referencedRelation: "mv_school_aggregate_features"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "enrollment_events_previous_school_id_fkey"
            columns: ["previous_school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrollment_events_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrollment_events_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "mv_school_aggregate_features"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "enrollment_events_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrollment_events_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "mv_dropout_risk_features"
            referencedColumns: ["student_id"]
          },
          {
            foreignKeyName: "enrollment_events_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "student_feature_base"
            referencedColumns: ["student_id"]
          },
          {
            foreignKeyName: "enrollment_events_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      model_drift_logs: {
        Row: {
          baseline_value: number | null
          data_mode: Database["public"]["Enums"]["data_mode"]
          details: Json
          detected_at: string
          drift_score: number | null
          id: string
          metric_name: string
          model_id: string
          observed_value: number | null
          severity: string | null
        }
        Insert: {
          baseline_value?: number | null
          data_mode?: Database["public"]["Enums"]["data_mode"]
          details?: Json
          detected_at?: string
          drift_score?: number | null
          id?: string
          metric_name: string
          model_id: string
          observed_value?: number | null
          severity?: string | null
        }
        Update: {
          baseline_value?: number | null
          data_mode?: Database["public"]["Enums"]["data_mode"]
          details?: Json
          detected_at?: string
          drift_score?: number | null
          id?: string
          metric_name?: string
          model_id?: string
          observed_value?: number | null
          severity?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "model_drift_logs_model_id_fkey"
            columns: ["model_id"]
            isOneToOne: false
            referencedRelation: "model_registry"
            referencedColumns: ["id"]
          },
        ]
      }
      model_metrics: {
        Row: {
          data_mode: Database["public"]["Enums"]["data_mode"]
          id: string
          measured_at: string
          metric_name: string
          metric_value: number
          model_id: string
        }
        Insert: {
          data_mode?: Database["public"]["Enums"]["data_mode"]
          id?: string
          measured_at?: string
          metric_name: string
          metric_value: number
          model_id: string
        }
        Update: {
          data_mode?: Database["public"]["Enums"]["data_mode"]
          id?: string
          measured_at?: string
          metric_name?: string
          metric_value?: number
          model_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "model_metrics_model_id_fkey"
            columns: ["model_id"]
            isOneToOne: false
            referencedRelation: "model_registry"
            referencedColumns: ["id"]
          },
        ]
      }
      model_registry: {
        Row: {
          accuracy_score: number | null
          algorithm: string
          artifact_path: string | null
          created_at: string
          data_mode: Database["public"]["Enums"]["data_mode"]
          deployed_at: string | null
          description: string | null
          f1_score: number | null
          feature_columns: string[]
          id: string
          is_active: boolean
          metrics: Json
          model_name: string
          model_version: string
          organization_id: string | null
          roc_auc: number | null
          target_variable: string
          training_date: string
          training_rows: number | null
          training_source: Database["public"]["Enums"]["training_source"]
        }
        Insert: {
          accuracy_score?: number | null
          algorithm: string
          artifact_path?: string | null
          created_at?: string
          data_mode: Database["public"]["Enums"]["data_mode"]
          deployed_at?: string | null
          description?: string | null
          f1_score?: number | null
          feature_columns?: string[]
          id?: string
          is_active?: boolean
          metrics?: Json
          model_name: string
          model_version: string
          organization_id?: string | null
          roc_auc?: number | null
          target_variable: string
          training_date?: string
          training_rows?: number | null
          training_source: Database["public"]["Enums"]["training_source"]
        }
        Update: {
          accuracy_score?: number | null
          algorithm?: string
          artifact_path?: string | null
          created_at?: string
          data_mode?: Database["public"]["Enums"]["data_mode"]
          deployed_at?: string | null
          description?: string | null
          f1_score?: number | null
          feature_columns?: string[]
          id?: string
          is_active?: boolean
          metrics?: Json
          model_name?: string
          model_version?: string
          organization_id?: string | null
          roc_auc?: number | null
          target_variable?: string
          training_date?: string
          training_rows?: number | null
          training_source?: Database["public"]["Enums"]["training_source"]
        }
        Relationships: [
          {
            foreignKeyName: "model_registry_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_role_templates: {
        Row: {
          capabilities: string[]
          id: string
          organization_id: string
          role: Database["public"]["Enums"]["user_role"]
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          capabilities?: string[]
          id?: string
          organization_id: string
          role: Database["public"]["Enums"]["user_role"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          capabilities?: string[]
          id?: string
          organization_id?: string
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "organization_role_templates_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_role_templates_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organizational_levels: {
        Row: {
          id: string
          is_active: boolean
          label: string
          name: string
          organization_id: string
          sort_order: number
        }
        Insert: {
          id?: string
          is_active?: boolean
          label: string
          name: string
          organization_id: string
          sort_order: number
        }
        Update: {
          id?: string
          is_active?: boolean
          label?: string
          name?: string
          organization_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "organizational_levels_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizational_units: {
        Row: {
          code: string | null
          created_at: string
          id: string
          is_active: boolean
          level_id: string
          name: string
          organization_id: string
          parent_unit_id: string | null
          updated_at: string
        }
        Insert: {
          code?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          level_id: string
          name: string
          organization_id: string
          parent_unit_id?: string | null
          updated_at?: string
        }
        Update: {
          code?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          level_id?: string
          name?: string
          organization_id?: string
          parent_unit_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organizational_units_level_id_fkey"
            columns: ["level_id"]
            isOneToOne: false
            referencedRelation: "organizational_levels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organizational_units_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organizational_units_parent_unit_id_fkey"
            columns: ["parent_unit_id"]
            isOneToOne: false
            referencedRelation: "organizational_units"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          code: string | null
          created_at: string
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        Insert: {
          code?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          code?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      platform_runtime_config: {
        Row: {
          active_data_mode: Database["public"]["Enums"]["data_mode"]
          id: boolean
          updated_at: string
        }
        Insert: {
          active_data_mode?: Database["public"]["Enums"]["data_mode"]
          id?: boolean
          updated_at?: string
        }
        Update: {
          active_data_mode?: Database["public"]["Enums"]["data_mode"]
          id?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      resource_events: {
        Row: {
          created_at: string
          data_mode: Database["public"]["Enums"]["data_mode"]
          event_date: string
          event_type: Database["public"]["Enums"]["resource_event_type"]
          id: string
          notes: string | null
          quantity: number
          recorded_by: string | null
          resource_type: string
          school_id: string
          unit: string | null
        }
        Insert: {
          created_at?: string
          data_mode?: Database["public"]["Enums"]["data_mode"]
          event_date: string
          event_type: Database["public"]["Enums"]["resource_event_type"]
          id?: string
          notes?: string | null
          quantity: number
          recorded_by?: string | null
          resource_type: string
          school_id: string
          unit?: string | null
        }
        Update: {
          created_at?: string
          data_mode?: Database["public"]["Enums"]["data_mode"]
          event_date?: string
          event_type?: Database["public"]["Enums"]["resource_event_type"]
          id?: string
          notes?: string | null
          quantity?: number
          recorded_by?: string | null
          resource_type?: string
          school_id?: string
          unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "resource_events_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resource_events_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "mv_school_aggregate_features"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "resource_events_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      schools: {
        Row: {
          alternate_name: string | null
          created_at: string
          data_mode: Database["public"]["Enums"]["data_mode"]
          emis_code: string | null
          established_year: number | null
          has_electricity: boolean | null
          has_latrine: boolean | null
          has_water: boolean | null
          id: string
          latitude: number | null
          longitude: number | null
          name: string
          operational_status: Database["public"]["Enums"]["operational_status"]
          school_type: Database["public"]["Enums"]["school_type"]
          total_classrooms: number | null
          unit_id: string
          updated_at: string
        }
        Insert: {
          alternate_name?: string | null
          created_at?: string
          data_mode?: Database["public"]["Enums"]["data_mode"]
          emis_code?: string | null
          established_year?: number | null
          has_electricity?: boolean | null
          has_latrine?: boolean | null
          has_water?: boolean | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          name: string
          operational_status?: Database["public"]["Enums"]["operational_status"]
          school_type?: Database["public"]["Enums"]["school_type"]
          total_classrooms?: number | null
          unit_id: string
          updated_at?: string
        }
        Update: {
          alternate_name?: string | null
          created_at?: string
          data_mode?: Database["public"]["Enums"]["data_mode"]
          emis_code?: string | null
          established_year?: number | null
          has_electricity?: boolean | null
          has_latrine?: boolean | null
          has_water?: boolean | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          name?: string
          operational_status?: Database["public"]["Enums"]["operational_status"]
          school_type?: Database["public"]["Enums"]["school_type"]
          total_classrooms?: number | null
          unit_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "schools_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "organizational_units"
            referencedColumns: ["id"]
          },
        ]
      }
      students: {
        Row: {
          birth_year: number | null
          created_at: string
          data_mode: Database["public"]["Enums"]["data_mode"]
          distance_to_school_km: number | null
          enrollment_date: string
          enrollment_status: Database["public"]["Enums"]["enrollment_status"]
          full_name: string
          gender: Database["public"]["Enums"]["gender"]
          grade_level: number
          id: string
          school_id: string
          updated_at: string
        }
        Insert: {
          birth_year?: number | null
          created_at?: string
          data_mode?: Database["public"]["Enums"]["data_mode"]
          distance_to_school_km?: number | null
          enrollment_date: string
          enrollment_status?: Database["public"]["Enums"]["enrollment_status"]
          full_name: string
          gender?: Database["public"]["Enums"]["gender"]
          grade_level: number
          id?: string
          school_id: string
          updated_at?: string
        }
        Update: {
          birth_year?: number | null
          created_at?: string
          data_mode?: Database["public"]["Enums"]["data_mode"]
          distance_to_school_km?: number | null
          enrollment_date?: string
          enrollment_status?: Database["public"]["Enums"]["enrollment_status"]
          full_name?: string
          gender?: Database["public"]["Enums"]["gender"]
          grade_level?: number
          id?: string
          school_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "students_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "mv_school_aggregate_features"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "students_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      teacher_assignment_events: {
        Row: {
          assignment_type: string | null
          created_at: string
          data_mode: Database["public"]["Enums"]["data_mode"]
          effective_date: string
          end_date: string | null
          id: string
          school_id: string
          teacher_id: string
        }
        Insert: {
          assignment_type?: string | null
          created_at?: string
          data_mode?: Database["public"]["Enums"]["data_mode"]
          effective_date: string
          end_date?: string | null
          id?: string
          school_id: string
          teacher_id: string
        }
        Update: {
          assignment_type?: string | null
          created_at?: string
          data_mode?: Database["public"]["Enums"]["data_mode"]
          effective_date?: string
          end_date?: string | null
          id?: string
          school_id?: string
          teacher_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "teacher_assignment_events_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "mv_school_aggregate_features"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "teacher_assignment_events_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_assignment_events_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      teachers: {
        Row: {
          assigned_school_id: string
          birth_year: number | null
          created_at: string
          data_mode: Database["public"]["Enums"]["data_mode"]
          employment_status: Database["public"]["Enums"]["employment_status"]
          full_name: string
          gender: Database["public"]["Enums"]["gender"]
          id: string
          is_active: boolean
          qualification_level:
            | Database["public"]["Enums"]["qualification_level"]
            | null
          secondary_subjects: string[] | null
          subject_specialization: string | null
          updated_at: string
          user_profile_id: string | null
          years_of_experience: number | null
        }
        Insert: {
          assigned_school_id: string
          birth_year?: number | null
          created_at?: string
          data_mode?: Database["public"]["Enums"]["data_mode"]
          employment_status?: Database["public"]["Enums"]["employment_status"]
          full_name: string
          gender?: Database["public"]["Enums"]["gender"]
          id?: string
          is_active?: boolean
          qualification_level?:
            | Database["public"]["Enums"]["qualification_level"]
            | null
          secondary_subjects?: string[] | null
          subject_specialization?: string | null
          updated_at?: string
          user_profile_id?: string | null
          years_of_experience?: number | null
        }
        Update: {
          assigned_school_id?: string
          birth_year?: number | null
          created_at?: string
          data_mode?: Database["public"]["Enums"]["data_mode"]
          employment_status?: Database["public"]["Enums"]["employment_status"]
          full_name?: string
          gender?: Database["public"]["Enums"]["gender"]
          id?: string
          is_active?: boolean
          qualification_level?:
            | Database["public"]["Enums"]["qualification_level"]
            | null
          secondary_subjects?: string[] | null
          subject_specialization?: string | null
          updated_at?: string
          user_profile_id?: string | null
          years_of_experience?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "teachers_assigned_school_id_fkey"
            columns: ["assigned_school_id"]
            isOneToOne: false
            referencedRelation: "mv_school_aggregate_features"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "teachers_assigned_school_id_fkey"
            columns: ["assigned_school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teachers_user_profile_id_fkey"
            columns: ["user_profile_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_profiles: {
        Row: {
          capability_grants: string[]
          capability_revokes: string[]
          created_at: string
          full_name: string
          id: string
          is_active: boolean
          must_change_credentials: boolean
          organization_id: string | null
          role: Database["public"]["Enums"]["user_role"]
          school_id: string | null
          unit_id: string | null
          updated_at: string
        }
        Insert: {
          capability_grants?: string[]
          capability_revokes?: string[]
          created_at?: string
          full_name: string
          id: string
          is_active?: boolean
          must_change_credentials?: boolean
          organization_id?: string | null
          role: Database["public"]["Enums"]["user_role"]
          school_id?: string | null
          unit_id?: string | null
          updated_at?: string
        }
        Update: {
          capability_grants?: string[]
          capability_revokes?: string[]
          created_at?: string
          full_name?: string
          id?: string
          is_active?: boolean
          must_change_credentials?: boolean
          organization_id?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          school_id?: string | null
          unit_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_profiles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_profiles_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "mv_school_aggregate_features"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "user_profiles_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_profiles_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "organizational_units"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      feature_anchor_dates: {
        Row: {
          anchor_date: string | null
          data_mode: Database["public"]["Enums"]["data_mode"] | null
        }
        Relationships: []
      }
      mv_dropout_risk_features: {
        Row: {
          attendance_rate_30d: number | null
          attendance_rate_60d: number | null
          attendance_rate_90d: number | null
          attendance_records_90d: number | null
          avg_score_current_term: number | null
          avg_score_prev_term: number | null
          consecutive_absences: number | null
          data_mode: Database["public"]["Enums"]["data_mode"] | null
          distance_to_school_km: number | null
          exam_absence_rate: number | null
          failing_subjects_count: number | null
          feature_completeness: number | null
          gender: Database["public"]["Enums"]["gender"] | null
          grade_level: number | null
          has_electricity: boolean | null
          has_water: boolean | null
          school_attendance_rate_30d: number | null
          school_id: string | null
          score_trend: number | null
          student_id: string | null
          student_teacher_ratio: number | null
          textbook_stock_estimate: number | null
          total_absences_all_time: number | null
        }
        Relationships: [
          {
            foreignKeyName: "students_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "mv_school_aggregate_features"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "students_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      mv_school_aggregate_features: {
        Row: {
          data_mode: Database["public"]["Enums"]["data_mode"] | null
          enrolled_female: number | null
          enrolled_male: number | null
          gender_parity_index: number | null
          has_electricity: boolean | null
          has_latrine: boolean | null
          has_water: boolean | null
          qualified_teachers: number | null
          school_attendance_rate_30d: number | null
          school_id: string | null
          student_teacher_ratio: number | null
          textbook_stock_estimate: number | null
          total_enrolled: number | null
          total_teachers: number | null
        }
        Relationships: []
      }
      student_feature_base: {
        Row: {
          attendance_rate_30d: number | null
          attendance_rate_60d: number | null
          attendance_rate_90d: number | null
          attendance_records_90d: number | null
          avg_score_current_term: number | null
          avg_score_prev_term: number | null
          consecutive_absences: number | null
          data_mode: Database["public"]["Enums"]["data_mode"] | null
          distance_to_school_km: number | null
          enrollment_status:
            | Database["public"]["Enums"]["enrollment_status"]
            | null
          exam_absence_rate: number | null
          failing_subjects_count: number | null
          feature_completeness: number | null
          gender: Database["public"]["Enums"]["gender"] | null
          grade_level: number | null
          has_electricity: boolean | null
          has_water: boolean | null
          is_dropout: boolean | null
          school_attendance_rate_30d: number | null
          school_id: string | null
          score_trend: number | null
          student_id: string | null
          student_teacher_ratio: number | null
          textbook_stock_estimate: number | null
          total_absences_all_time: number | null
        }
        Relationships: [
          {
            foreignKeyName: "students_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "mv_school_aggregate_features"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "students_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      caller_organization_id: { Args: never; Returns: string }
      can_access_organization: {
        Args: { target_org_id: string }
        Returns: boolean
      }
      can_access_unit_node: {
        Args: { target_org_id: string; target_unit_id: string }
        Returns: boolean
      }
      can_manage_organization: {
        Args: { target_org_id: string }
        Returns: boolean
      }
      can_manage_school: {
        Args: { required_cap: string; target_school_id: string }
        Returns: boolean
      }
      can_manage_unit: { Args: { target_unit_id: string }; Returns: boolean }
      complete_admin_bootstrap: {
        Args: { p_full_name: string }
        Returns: undefined
      }
      complete_credential_setup: {
        Args: { p_full_name: string }
        Returns: undefined
      }
      current_data_mode: {
        Args: never
        Returns: Database["public"]["Enums"]["data_mode"]
      }
      current_user_profile: {
        Args: never
        Returns: {
          capability_grants: string[]
          capability_revokes: string[]
          created_at: string
          full_name: string
          id: string
          is_active: boolean
          must_change_credentials: boolean
          organization_id: string | null
          role: Database["public"]["Enums"]["user_role"]
          school_id: string | null
          unit_id: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "user_profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      decide_recommendations: {
        Args: {
          p_decision: Database["public"]["Enums"]["decision_type"]
          p_ids: string[]
          p_justification: string
          p_override_reason?: string
        }
        Returns: number
      }
      default_capabilities_for_role: {
        Args: { p_role: Database["public"]["Enums"]["user_role"] }
        Returns: string[]
      }
      expire_recommendations: { Args: never; Returns: number }
      get_analytics_aggregates: { Args: never; Returns: Json }
      get_average_data_quality: { Args: never; Returns: number }
      get_dashboard_attendance_trend: {
        Args: {
          p_data_mode: Database["public"]["Enums"]["data_mode"]
          p_since_date: string
        }
        Returns: {
          event_date: string
          present_count: number
          total_count: number
        }[]
      }
      get_decision_reviewers: {
        Args: { p_ids: string[] }
        Returns: {
          full_name: string
          id: string
          role: Database["public"]["Enums"]["user_role"]
        }[]
      }
      get_decision_summary: {
        Args: never
        Returns: {
          decision: Database["public"]["Enums"]["decision_type"]
          total: number
        }[]
      }
      get_inventory_stock: {
        Args: { p_school_ids: string[] }
        Returns: {
          current_stock: number
          last_event_date: string
          resource_type: string
          school_id: string
        }[]
      }
      get_model_gender_breakdown: {
        Args: { p_model_id: string }
        Returns: {
          avg_score: number
          gender: Database["public"]["Enums"]["gender"]
          total: number
        }[]
      }
      get_recommendation_summary: {
        Args: never
        Returns: {
          model_name: string
          pending: number
          review_pending: number
          routine: number
          urgent: number
          watch: number
        }[]
      }
      get_school_attendance_history: {
        Args: { p_days?: number; p_school_id: string }
        Returns: {
          absent: number
          event_date: string
          excused: number
          late: number
          present: number
          total: number
        }[]
      }
      get_school_grade_levels: {
        Args: { p_school_id: string }
        Returns: {
          grade_level: number
        }[]
      }
      has_capability: { Args: { p_capability: string }; Returns: boolean }
      model_is_accessible: { Args: { target_org_id: string }; Returns: boolean }
      recommendation_is_visible: {
        Args: { p_entity_id: string; p_entity_type: string }
        Returns: boolean
      }
      reset_demo_data: { Args: never; Returns: Json }
      show_limit: { Args: never; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      storage_school_accessible: {
        Args: { object_name: string; required_capability: string }
        Returns: boolean
      }
      unit_is_within_scope: {
        Args: { candidate_unit_id: string; root_unit_id: string }
        Returns: boolean
      }
      visible_school_ids: { Args: never; Returns: string[] }
    }
    Enums: {
      attendance_status: "present" | "absent" | "late" | "excused"
      data_mode: "demo" | "operational"
      decision_type: "approved" | "overridden" | "dismissed"
      employment_status:
        | "permanent"
        | "contract"
        | "volunteer"
        | "on_leave"
        | "terminated"
      enrollment_status:
        | "enrolled"
        | "transferred_in"
        | "transferred_out"
        | "dropped_out"
        | "graduated"
        | "deceased"
      gender: "male" | "female" | "not_specified"
      operational_status:
        | "active"
        | "inactive"
        | "under_construction"
        | "merged"
        | "closed"
      qualification_level:
        | "certificate"
        | "diploma"
        | "degree"
        | "masters"
        | "phd"
      quality_trigger: "scheduled" | "manual" | "ingestion" | "model"
      recommendation_status:
        | "pending_review"
        | "approved"
        | "overridden"
        | "dismissed"
        | "expired"
      resource_event_type:
        | "delivery"
        | "issue"
        | "transfer"
        | "maintenance"
        | "loss"
        | "return"
      school_type:
        | "primary"
        | "secondary"
        | "preparatory"
        | "tvet"
        | "special_needs"
        | "informal"
      training_source: "synthetic" | "proxy" | "real"
      user_role:
        | "super_admin"
        | "organization_admin"
        | "unit_admin"
        | "institution_admin"
        | "teacher"
        | "analyst"
        | "auditor"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      attendance_status: ["present", "absent", "late", "excused"],
      data_mode: ["demo", "operational"],
      decision_type: ["approved", "overridden", "dismissed"],
      employment_status: [
        "permanent",
        "contract",
        "volunteer",
        "on_leave",
        "terminated",
      ],
      enrollment_status: [
        "enrolled",
        "transferred_in",
        "transferred_out",
        "dropped_out",
        "graduated",
        "deceased",
      ],
      gender: ["male", "female", "not_specified"],
      operational_status: [
        "active",
        "inactive",
        "under_construction",
        "merged",
        "closed",
      ],
      qualification_level: [
        "certificate",
        "diploma",
        "degree",
        "masters",
        "phd",
      ],
      quality_trigger: ["scheduled", "manual", "ingestion", "model"],
      recommendation_status: [
        "pending_review",
        "approved",
        "overridden",
        "dismissed",
        "expired",
      ],
      resource_event_type: [
        "delivery",
        "issue",
        "transfer",
        "maintenance",
        "loss",
        "return",
      ],
      school_type: [
        "primary",
        "secondary",
        "preparatory",
        "tvet",
        "special_needs",
        "informal",
      ],
      training_source: ["synthetic", "proxy", "real"],
      user_role: [
        "super_admin",
        "organization_admin",
        "unit_admin",
        "institution_admin",
        "teacher",
        "analyst",
        "auditor",
      ],
    },
  },
} as const


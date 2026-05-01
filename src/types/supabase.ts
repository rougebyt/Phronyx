export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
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
            referencedRelation: "mv_student_academic_features"
            referencedColumns: ["student_id"]
          },
          {
            foreignKeyName: "academic_outcome_events_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "mv_student_attendance_features"
            referencedColumns: ["student_id"]
          },
          {
            foreignKeyName: "academic_outcome_events_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academic_outcome_events_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academic_outcome_events_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "terms"
            referencedColumns: ["id"]
          },
        ]
      }
      administrative_zones: {
        Row: {
          afan_oromo_name: string | null
          code: string | null
          created_at: string
          id: string
          is_active: boolean
          name: string
          parent_zone_id: string | null
          updated_at: string
          zone_level: Database["public"]["Enums"]["zone_level"]
        }
        Insert: {
          afan_oromo_name?: string | null
          code?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          parent_zone_id?: string | null
          updated_at?: string
          zone_level: Database["public"]["Enums"]["zone_level"]
        }
        Update: {
          afan_oromo_name?: string | null
          code?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          parent_zone_id?: string | null
          updated_at?: string
          zone_level?: Database["public"]["Enums"]["zone_level"]
        }
        Relationships: [
          {
            foreignKeyName: "administrative_zones_parent_zone_id_fkey"
            columns: ["parent_zone_id"]
            isOneToOne: false
            referencedRelation: "administrative_zones"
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
            isOneToOne: true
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
          score: number
          shap_drivers: Json
          status: Database["public"]["Enums"]["recommendation_status"]
        }
        Insert: {
          completeness_at_inference?: number | null
          confidence: number
          confidence_band_high?: number | null
          confidence_band_low?: number | null
          data_mode: Database["public"]["Enums"]["data_mode"]
          data_sufficiency_note?: string | null
          entity_id: string
          entity_type: string
          expires_at?: string | null
          generated_at?: string
          id?: string
          model_id: string
          raw_output?: Json | null
          score: number
          shap_drivers: Json
          status?: Database["public"]["Enums"]["recommendation_status"]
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
          score?: number
          shap_drivers?: Json
          status?: Database["public"]["Enums"]["recommendation_status"]
        }
        Relationships: [
          {
            foreignKeyName: "ai_recommendations_model_id_fkey"
            columns: ["model_id"]
            isOneToOne: false
            referencedRelation: "model_registry"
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
            referencedRelation: "mv_student_academic_features"
            referencedColumns: ["student_id"]
          },
          {
            foreignKeyName: "attendance_events_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "mv_student_attendance_features"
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
          data_mode: Database["public"]["Enums"]["data_mode"]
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
          event_type: Database["public"]["Enums"]["enrollment_event_type"]
          from_school_id: string | null
          grade_level: number | null
          id: string
          reason: string | null
          recorded_by: string | null
          school_id: string
          student_id: string
          to_school_id: string | null
        }
        Insert: {
          created_at?: string
          data_mode?: Database["public"]["Enums"]["data_mode"]
          event_date: string
          event_type: Database["public"]["Enums"]["enrollment_event_type"]
          from_school_id?: string | null
          grade_level?: number | null
          id?: string
          reason?: string | null
          recorded_by?: string | null
          school_id: string
          student_id: string
          to_school_id?: string | null
        }
        Update: {
          created_at?: string
          data_mode?: Database["public"]["Enums"]["data_mode"]
          event_date?: string
          event_type?: Database["public"]["Enums"]["enrollment_event_type"]
          from_school_id?: string | null
          grade_level?: number | null
          id?: string
          reason?: string | null
          recorded_by?: string | null
          school_id?: string
          student_id?: string
          to_school_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "enrollment_events_from_school_id_fkey"
            columns: ["from_school_id"]
            isOneToOne: false
            referencedRelation: "mv_school_aggregate_features"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "enrollment_events_from_school_id_fkey"
            columns: ["from_school_id"]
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
            referencedRelation: "mv_student_academic_features"
            referencedColumns: ["student_id"]
          },
          {
            foreignKeyName: "enrollment_events_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "mv_student_attendance_features"
            referencedColumns: ["student_id"]
          },
          {
            foreignKeyName: "enrollment_events_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrollment_events_to_school_id_fkey"
            columns: ["to_school_id"]
            isOneToOne: false
            referencedRelation: "mv_school_aggregate_features"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "enrollment_events_to_school_id_fkey"
            columns: ["to_school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      entity_influence_paths: {
        Row: {
          computed_at: string
          data_mode: Database["public"]["Enums"]["data_mode"]
          id: string
          influence_depth: number
          path_type: string
          source_id: string
          source_type: string
          target_id: string
          target_type: string
        }
        Insert: {
          computed_at?: string
          data_mode: Database["public"]["Enums"]["data_mode"]
          id?: string
          influence_depth: number
          path_type: string
          source_id: string
          source_type: string
          target_id: string
          target_type: string
        }
        Update: {
          computed_at?: string
          data_mode?: Database["public"]["Enums"]["data_mode"]
          id?: string
          influence_depth?: number
          path_type?: string
          source_id?: string
          source_type?: string
          target_id?: string
          target_type?: string
        }
        Relationships: []
      }
      model_drift_logs: {
        Row: {
          alert_threshold: number | null
          alert_triggered: boolean
          data_mode: Database["public"]["Enums"]["data_mode"]
          detected_at: string
          feature_name: string
          id: string
          kl_divergence: number | null
          mean_shift: number | null
          model_id: string
          psi_score: number | null
          retraining_recommended: boolean
        }
        Insert: {
          alert_threshold?: number | null
          alert_triggered?: boolean
          data_mode: Database["public"]["Enums"]["data_mode"]
          detected_at?: string
          feature_name: string
          id?: string
          kl_divergence?: number | null
          mean_shift?: number | null
          model_id: string
          psi_score?: number | null
          retraining_recommended?: boolean
        }
        Update: {
          alert_threshold?: number | null
          alert_triggered?: boolean
          data_mode?: Database["public"]["Enums"]["data_mode"]
          detected_at?: string
          feature_name?: string
          id?: string
          kl_divergence?: number | null
          mean_shift?: number | null
          model_id?: string
          psi_score?: number | null
          retraining_recommended?: boolean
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
          disaggregation: string | null
          evaluation_set: string
          id: string
          metric_name: string
          metric_value: number
          model_id: string
          recorded_at: string
          sample_size: number | null
        }
        Insert: {
          disaggregation?: string | null
          evaluation_set?: string
          id?: string
          metric_name: string
          metric_value: number
          model_id: string
          recorded_at?: string
          sample_size?: number | null
        }
        Update: {
          disaggregation?: string | null
          evaluation_set?: string
          id?: string
          metric_name?: string
          metric_value?: number
          model_id?: string
          recorded_at?: string
          sample_size?: number | null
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
          hyperparameters: Json | null
          id: string
          is_active: boolean
          model_name: string
          model_version: string
          notes: string | null
          retired_at: string | null
          roc_auc: number | null
          target_variable: string
          training_date: string
          training_rows: number | null
          training_source: Database["public"]["Enums"]["training_source"]
          updated_at: string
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
          feature_columns: string[]
          hyperparameters?: Json | null
          id?: string
          is_active?: boolean
          model_name: string
          model_version: string
          notes?: string | null
          retired_at?: string | null
          roc_auc?: number | null
          target_variable: string
          training_date: string
          training_rows?: number | null
          training_source: Database["public"]["Enums"]["training_source"]
          updated_at?: string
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
          hyperparameters?: Json | null
          id?: string
          is_active?: boolean
          model_name?: string
          model_version?: string
          notes?: string | null
          retired_at?: string | null
          roc_auc?: number | null
          target_variable?: string
          training_date?: string
          training_rows?: number | null
          training_source?: Database["public"]["Enums"]["training_source"]
          updated_at?: string
        }
        Relationships: []
      }
      policy_interventions: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          completed_at: string | null
          created_at: string
          created_by: string
          data_mode: Database["public"]["Enums"]["data_mode"]
          decision_log_id: string | null
          description: string | null
          expected_outcome: string | null
          id: string
          intervention_type: string
          parameters: Json
          recommendation_id: string | null
          status: Database["public"]["Enums"]["intervention_status"]
          submitted_at: string | null
          target_entity_id: string | null
          target_entity_type: string | null
          title: string
          updated_at: string
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          completed_at?: string | null
          created_at?: string
          created_by: string
          data_mode: Database["public"]["Enums"]["data_mode"]
          decision_log_id?: string | null
          description?: string | null
          expected_outcome?: string | null
          id?: string
          intervention_type: string
          parameters?: Json
          recommendation_id?: string | null
          status?: Database["public"]["Enums"]["intervention_status"]
          submitted_at?: string | null
          target_entity_id?: string | null
          target_entity_type?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string
          data_mode?: Database["public"]["Enums"]["data_mode"]
          decision_log_id?: string | null
          description?: string | null
          expected_outcome?: string | null
          id?: string
          intervention_type?: string
          parameters?: Json
          recommendation_id?: string | null
          status?: Database["public"]["Enums"]["intervention_status"]
          submitted_at?: string | null
          target_entity_id?: string | null
          target_entity_type?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "policy_interventions_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "policy_interventions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "policy_interventions_decision_log_id_fkey"
            columns: ["decision_log_id"]
            isOneToOne: false
            referencedRelation: "ai_decision_logs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "policy_interventions_recommendation_id_fkey"
            columns: ["recommendation_id"]
            isOneToOne: false
            referencedRelation: "ai_recommendations"
            referencedColumns: ["id"]
          },
        ]
      }
      resource_events: {
        Row: {
          created_at: string
          data_mode: Database["public"]["Enums"]["data_mode"]
          event_date: string
          event_type: string
          grade_level: number | null
          id: string
          notes: string | null
          quantity: number
          recorded_by: string | null
          resource_type: string
          school_id: string
          source: string | null
          subject_id: string | null
        }
        Insert: {
          created_at?: string
          data_mode?: Database["public"]["Enums"]["data_mode"]
          event_date: string
          event_type: string
          grade_level?: number | null
          id?: string
          notes?: string | null
          quantity: number
          recorded_by?: string | null
          resource_type: string
          school_id: string
          source?: string | null
          subject_id?: string | null
        }
        Update: {
          created_at?: string
          data_mode?: Database["public"]["Enums"]["data_mode"]
          event_date?: string
          event_type?: string
          grade_level?: number | null
          id?: string
          notes?: string | null
          quantity?: number
          recorded_by?: string | null
          resource_type?: string
          school_id?: string
          source?: string | null
          subject_id?: string | null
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
          {
            foreignKeyName: "resource_events_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      schools: {
        Row: {
          afan_oromo_name: string | null
          created_at: string
          data_mode: Database["public"]["Enums"]["data_mode"]
          emis_code: string | null
          established_year: number | null
          has_electricity: boolean | null
          has_latrine: boolean | null
          has_water: boolean | null
          id: string
          kebele_id: string
          latitude: number | null
          location_point: unknown
          longitude: number | null
          name: string
          operational_status: Database["public"]["Enums"]["operational_status"]
          school_type: Database["public"]["Enums"]["school_type"]
          total_classrooms: number | null
          updated_at: string
        }
        Insert: {
          afan_oromo_name?: string | null
          created_at?: string
          data_mode?: Database["public"]["Enums"]["data_mode"]
          emis_code?: string | null
          established_year?: number | null
          has_electricity?: boolean | null
          has_latrine?: boolean | null
          has_water?: boolean | null
          id?: string
          kebele_id: string
          latitude?: number | null
          location_point?: unknown
          longitude?: number | null
          name: string
          operational_status?: Database["public"]["Enums"]["operational_status"]
          school_type: Database["public"]["Enums"]["school_type"]
          total_classrooms?: number | null
          updated_at?: string
        }
        Update: {
          afan_oromo_name?: string | null
          created_at?: string
          data_mode?: Database["public"]["Enums"]["data_mode"]
          emis_code?: string | null
          established_year?: number | null
          has_electricity?: boolean | null
          has_latrine?: boolean | null
          has_water?: boolean | null
          id?: string
          kebele_id?: string
          latitude?: number | null
          location_point?: unknown
          longitude?: number | null
          name?: string
          operational_status?: Database["public"]["Enums"]["operational_status"]
          school_type?: Database["public"]["Enums"]["school_type"]
          total_classrooms?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "schools_kebele_id_fkey"
            columns: ["kebele_id"]
            isOneToOne: false
            referencedRelation: "administrative_zones"
            referencedColumns: ["id"]
          },
        ]
      }
      spatial_ref_sys: {
        Row: {
          auth_name: string | null
          auth_srid: number | null
          proj4text: string | null
          srid: number
          srtext: string | null
        }
        Insert: {
          auth_name?: string | null
          auth_srid?: number | null
          proj4text?: string | null
          srid: number
          srtext?: string | null
        }
        Update: {
          auth_name?: string | null
          auth_srid?: number | null
          proj4text?: string | null
          srid?: number
          srtext?: string | null
        }
        Relationships: []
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
          guardian_contact: string | null
          id: string
          national_id: string | null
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
          guardian_contact?: string | null
          id?: string
          national_id?: string | null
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
          guardian_contact?: string | null
          id?: string
          national_id?: string | null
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
      subjects: {
        Row: {
          afan_oromo_name: string | null
          created_at: string
          grade_band: string
          id: string
          is_core: boolean
          name: string
        }
        Insert: {
          afan_oromo_name?: string | null
          created_at?: string
          grade_band: string
          id?: string
          is_core?: boolean
          name: string
        }
        Update: {
          afan_oromo_name?: string | null
          created_at?: string
          grade_band?: string
          id?: string
          is_core?: boolean
          name?: string
        }
        Relationships: []
      }
      teacher_assignment_events: {
        Row: {
          assignment_type: Database["public"]["Enums"]["assignment_type"]
          created_at: string
          data_mode: Database["public"]["Enums"]["data_mode"]
          effective_date: string
          end_date: string | null
          id: string
          previous_school_id: string | null
          reason: string | null
          recorded_by: string | null
          school_id: string
          teacher_id: string
        }
        Insert: {
          assignment_type: Database["public"]["Enums"]["assignment_type"]
          created_at?: string
          data_mode?: Database["public"]["Enums"]["data_mode"]
          effective_date: string
          end_date?: string | null
          id?: string
          previous_school_id?: string | null
          reason?: string | null
          recorded_by?: string | null
          school_id: string
          teacher_id: string
        }
        Update: {
          assignment_type?: Database["public"]["Enums"]["assignment_type"]
          created_at?: string
          data_mode?: Database["public"]["Enums"]["data_mode"]
          effective_date?: string
          end_date?: string | null
          id?: string
          previous_school_id?: string | null
          reason?: string | null
          recorded_by?: string | null
          school_id?: string
          teacher_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "teacher_assignment_events_previous_school_id_fkey"
            columns: ["previous_school_id"]
            isOneToOne: false
            referencedRelation: "mv_school_aggregate_features"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "teacher_assignment_events_previous_school_id_fkey"
            columns: ["previous_school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_assignment_events_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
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
          national_id: string | null
          qualification_level: Database["public"]["Enums"]["qualification_level"]
          secondary_subjects: string[] | null
          subject_specialization: string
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
          national_id?: string | null
          qualification_level: Database["public"]["Enums"]["qualification_level"]
          secondary_subjects?: string[] | null
          subject_specialization: string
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
          national_id?: string | null
          qualification_level?: Database["public"]["Enums"]["qualification_level"]
          secondary_subjects?: string[] | null
          subject_specialization?: string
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
      terms: {
        Row: {
          academic_year: number
          created_at: string
          end_date: string
          id: string
          is_current: boolean
          name: string
          start_date: string
          term_number: number
        }
        Insert: {
          academic_year: number
          created_at?: string
          end_date: string
          id?: string
          is_current?: boolean
          name: string
          start_date: string
          term_number: number
        }
        Update: {
          academic_year?: number
          created_at?: string
          end_date?: string
          id?: string
          is_current?: boolean
          name?: string
          start_date?: string
          term_number?: number
        }
        Relationships: []
      }
      user_profiles: {
        Row: {
          created_at: string
          full_name: string
          id: string
          is_active: boolean
          preferred_lang: string
          role: Database["public"]["Enums"]["user_role"]
          school_id: string | null
          updated_at: string
          zone_id: string | null
        }
        Insert: {
          created_at?: string
          full_name: string
          id: string
          is_active?: boolean
          preferred_lang?: string
          role?: Database["public"]["Enums"]["user_role"]
          school_id?: string | null
          updated_at?: string
          zone_id?: string | null
        }
        Update: {
          created_at?: string
          full_name?: string
          id?: string
          is_active?: boolean
          preferred_lang?: string
          role?: Database["public"]["Enums"]["user_role"]
          school_id?: string | null
          updated_at?: string
          zone_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_user_school"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "mv_school_aggregate_features"
            referencedColumns: ["school_id"]
          },
          {
            foreignKeyName: "fk_user_school"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_user_zone"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "administrative_zones"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      geography_columns: {
        Row: {
          coord_dimension: number | null
          f_geography_column: unknown
          f_table_catalog: unknown
          f_table_name: unknown
          f_table_schema: unknown
          srid: number | null
          type: string | null
        }
        Relationships: []
      }
      geometry_columns: {
        Row: {
          coord_dimension: number | null
          f_geometry_column: unknown
          f_table_catalog: string | null
          f_table_name: unknown
          f_table_schema: unknown
          srid: number | null
          type: string | null
        }
        Insert: {
          coord_dimension?: number | null
          f_geometry_column?: unknown
          f_table_catalog?: string | null
          f_table_name?: unknown
          f_table_schema?: unknown
          srid?: number | null
          type?: string | null
        }
        Update: {
          coord_dimension?: number | null
          f_geometry_column?: unknown
          f_table_catalog?: string | null
          f_table_name?: unknown
          f_table_schema?: unknown
          srid?: number | null
          type?: string | null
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
          computed_at: string | null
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
          school_type: Database["public"]["Enums"]["school_type"] | null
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
          computed_at: string | null
          data_mode: Database["public"]["Enums"]["data_mode"] | null
          enrolled_female: number | null
          enrolled_male: number | null
          gender_parity_index: number | null
          has_electricity: boolean | null
          has_latrine: boolean | null
          has_water: boolean | null
          kebele_id: string | null
          qualified_teachers: number | null
          school_attendance_rate_30d: number | null
          school_id: string | null
          school_type: Database["public"]["Enums"]["school_type"] | null
          student_teacher_ratio: number | null
          textbook_stock_estimate: number | null
          total_enrolled: number | null
          total_teachers: number | null
        }
        Relationships: [
          {
            foreignKeyName: "schools_kebele_id_fkey"
            columns: ["kebele_id"]
            isOneToOne: false
            referencedRelation: "administrative_zones"
            referencedColumns: ["id"]
          },
        ]
      }
      mv_student_academic_features: {
        Row: {
          avg_score_current_term: number | null
          avg_score_prev_term: number | null
          computed_at: string | null
          data_mode: Database["public"]["Enums"]["data_mode"] | null
          exam_absence_rate: number | null
          failing_subjects_count: number | null
          grade_level: number | null
          school_id: string | null
          score_trend: number | null
          student_id: string | null
          total_exam_records: number | null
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
      mv_student_attendance_features: {
        Row: {
          attendance_rate_30d: number | null
          attendance_rate_60d: number | null
          attendance_rate_90d: number | null
          attendance_records_90d: number | null
          computed_at: string | null
          consecutive_absences: number | null
          data_mode: Database["public"]["Enums"]["data_mode"] | null
          distance_to_school_km: number | null
          gender: Database["public"]["Enums"]["gender"] | null
          grade_level: number | null
          school_id: string | null
          student_id: string | null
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
      _postgis_deprecate: {
        Args: { newname: string; oldname: string; version: string }
        Returns: undefined
      }
      _postgis_index_extent: {
        Args: { col: string; tbl: unknown }
        Returns: unknown
      }
      _postgis_pgsql_version: { Args: never; Returns: string }
      _postgis_scripts_pgsql_version: { Args: never; Returns: string }
      _postgis_selectivity: {
        Args: { att_name: string; geom: unknown; mode?: string; tbl: unknown }
        Returns: number
      }
      _postgis_stats: {
        Args: { ""?: string; att_name: string; tbl: unknown }
        Returns: string
      }
      _st_3dintersects: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_contains: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_containsproperly: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_coveredby:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      _st_covers:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      _st_crosses: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_dwithin: {
        Args: {
          geog1: unknown
          geog2: unknown
          tolerance: number
          use_spheroid?: boolean
        }
        Returns: boolean
      }
      _st_equals: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      _st_intersects: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_linecrossingdirection: {
        Args: { line1: unknown; line2: unknown }
        Returns: number
      }
      _st_longestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      _st_maxdistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      _st_orderingequals: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_overlaps: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_sortablehash: { Args: { geom: unknown }; Returns: number }
      _st_touches: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_voronoi: {
        Args: {
          clip?: unknown
          g1: unknown
          return_polygons?: boolean
          tolerance?: number
        }
        Returns: unknown
      }
      _st_within: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      addauth: { Args: { "": string }; Returns: boolean }
      addgeometrycolumn:
        | {
            Args: {
              catalog_name: string
              column_name: string
              new_dim: number
              new_srid_in: number
              new_type: string
              schema_name: string
              table_name: string
              use_typmod?: boolean
            }
            Returns: string
          }
        | {
            Args: {
              column_name: string
              new_dim: number
              new_srid: number
              new_type: string
              schema_name: string
              table_name: string
              use_typmod?: boolean
            }
            Returns: string
          }
        | {
            Args: {
              column_name: string
              new_dim: number
              new_srid: number
              new_type: string
              table_name: string
              use_typmod?: boolean
            }
            Returns: string
          }
      disablelongtransactions: { Args: never; Returns: string }
      dropgeometrycolumn:
        | {
            Args: {
              catalog_name: string
              column_name: string
              schema_name: string
              table_name: string
            }
            Returns: string
          }
        | {
            Args: {
              column_name: string
              schema_name: string
              table_name: string
            }
            Returns: string
          }
        | { Args: { column_name: string; table_name: string }; Returns: string }
      dropgeometrytable:
        | {
            Args: {
              catalog_name: string
              schema_name: string
              table_name: string
            }
            Returns: string
          }
        | { Args: { schema_name: string; table_name: string }; Returns: string }
        | { Args: { table_name: string }; Returns: string }
      enablelongtransactions: { Args: never; Returns: string }
      equals: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      fn_current_user_role: {
        Args: never
        Returns: Database["public"]["Enums"]["user_role"]
      }
      fn_current_user_school_id: { Args: never; Returns: string }
      fn_current_user_zone_id: { Args: never; Returns: string }
      fn_has_role_at_least: {
        Args: { minimum_role: Database["public"]["Enums"]["user_role"] }
        Returns: boolean
      }
      fn_rebuild_influence_paths: {
        Args: { p_data_mode: Database["public"]["Enums"]["data_mode"] }
        Returns: undefined
      }
      fn_refresh_all_feature_views: { Args: never; Returns: undefined }
      fn_visible_school_ids: { Args: never; Returns: string[] }
      fn_zone_descendants: { Args: { root_zone_id: string }; Returns: string[] }
      geometry: { Args: { "": string }; Returns: unknown }
      geometry_above: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_below: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_cmp: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      geometry_contained_3d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_contains: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_contains_3d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_distance_box: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      geometry_distance_centroid: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      geometry_eq: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_ge: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_gt: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_le: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_left: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_lt: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overabove: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overbelow: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overlaps: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overlaps_3d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overleft: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overright: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_right: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_same: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_same_3d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_within: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geomfromewkt: { Args: { "": string }; Returns: unknown }
      gettransactionid: { Args: never; Returns: unknown }
      longtransactionsenabled: { Args: never; Returns: boolean }
      populate_geometry_columns:
        | { Args: { tbl_oid: unknown; use_typmod?: boolean }; Returns: number }
        | { Args: { use_typmod?: boolean }; Returns: string }
      postgis_constraint_dims: {
        Args: { geomcolumn: string; geomschema: string; geomtable: string }
        Returns: number
      }
      postgis_constraint_srid: {
        Args: { geomcolumn: string; geomschema: string; geomtable: string }
        Returns: number
      }
      postgis_constraint_type: {
        Args: { geomcolumn: string; geomschema: string; geomtable: string }
        Returns: string
      }
      postgis_extensions_upgrade: { Args: never; Returns: string }
      postgis_full_version: { Args: never; Returns: string }
      postgis_geos_version: { Args: never; Returns: string }
      postgis_lib_build_date: { Args: never; Returns: string }
      postgis_lib_revision: { Args: never; Returns: string }
      postgis_lib_version: { Args: never; Returns: string }
      postgis_libjson_version: { Args: never; Returns: string }
      postgis_liblwgeom_version: { Args: never; Returns: string }
      postgis_libprotobuf_version: { Args: never; Returns: string }
      postgis_libxml_version: { Args: never; Returns: string }
      postgis_proj_version: { Args: never; Returns: string }
      postgis_scripts_build_date: { Args: never; Returns: string }
      postgis_scripts_installed: { Args: never; Returns: string }
      postgis_scripts_released: { Args: never; Returns: string }
      postgis_svn_version: { Args: never; Returns: string }
      postgis_type_name: {
        Args: {
          coord_dimension: number
          geomname: string
          use_new_name?: boolean
        }
        Returns: string
      }
      postgis_version: { Args: never; Returns: string }
      postgis_wagyu_version: { Args: never; Returns: string }
      show_limit: { Args: never; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      st_3dclosestpoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_3ddistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_3dintersects: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_3dlongestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_3dmakebox: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_3dmaxdistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_3dshortestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_addpoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_angle:
        | { Args: { line1: unknown; line2: unknown }; Returns: number }
        | {
            Args: { pt1: unknown; pt2: unknown; pt3: unknown; pt4?: unknown }
            Returns: number
          }
      st_area:
        | { Args: { geog: unknown; use_spheroid?: boolean }; Returns: number }
        | { Args: { "": string }; Returns: number }
      st_asencodedpolyline: {
        Args: { geom: unknown; nprecision?: number }
        Returns: string
      }
      st_asewkt: { Args: { "": string }; Returns: string }
      st_asgeojson:
        | {
            Args: { geog: unknown; maxdecimaldigits?: number; options?: number }
            Returns: string
          }
        | {
            Args: { geom: unknown; maxdecimaldigits?: number; options?: number }
            Returns: string
          }
        | {
            Args: {
              geom_column?: string
              maxdecimaldigits?: number
              pretty_bool?: boolean
              r: Record<string, unknown>
            }
            Returns: string
          }
        | { Args: { "": string }; Returns: string }
      st_asgml:
        | {
            Args: {
              geog: unknown
              id?: string
              maxdecimaldigits?: number
              nprefix?: string
              options?: number
            }
            Returns: string
          }
        | {
            Args: { geom: unknown; maxdecimaldigits?: number; options?: number }
            Returns: string
          }
        | { Args: { "": string }; Returns: string }
        | {
            Args: {
              geog: unknown
              id?: string
              maxdecimaldigits?: number
              nprefix?: string
              options?: number
              version: number
            }
            Returns: string
          }
        | {
            Args: {
              geom: unknown
              id?: string
              maxdecimaldigits?: number
              nprefix?: string
              options?: number
              version: number
            }
            Returns: string
          }
      st_askml:
        | {
            Args: { geog: unknown; maxdecimaldigits?: number; nprefix?: string }
            Returns: string
          }
        | {
            Args: { geom: unknown; maxdecimaldigits?: number; nprefix?: string }
            Returns: string
          }
        | { Args: { "": string }; Returns: string }
      st_aslatlontext: {
        Args: { geom: unknown; tmpl?: string }
        Returns: string
      }
      st_asmarc21: { Args: { format?: string; geom: unknown }; Returns: string }
      st_asmvtgeom: {
        Args: {
          bounds: unknown
          buffer?: number
          clip_geom?: boolean
          extent?: number
          geom: unknown
        }
        Returns: unknown
      }
      st_assvg:
        | {
            Args: { geog: unknown; maxdecimaldigits?: number; rel?: number }
            Returns: string
          }
        | {
            Args: { geom: unknown; maxdecimaldigits?: number; rel?: number }
            Returns: string
          }
        | { Args: { "": string }; Returns: string }
      st_astext: { Args: { "": string }; Returns: string }
      st_astwkb:
        | {
            Args: {
              geom: unknown
              prec?: number
              prec_m?: number
              prec_z?: number
              with_boxes?: boolean
              with_sizes?: boolean
            }
            Returns: string
          }
        | {
            Args: {
              geom: unknown[]
              ids: number[]
              prec?: number
              prec_m?: number
              prec_z?: number
              with_boxes?: boolean
              with_sizes?: boolean
            }
            Returns: string
          }
      st_asx3d: {
        Args: { geom: unknown; maxdecimaldigits?: number; options?: number }
        Returns: string
      }
      st_azimuth:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: number }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: number }
      st_boundingdiagonal: {
        Args: { fits?: boolean; geom: unknown }
        Returns: unknown
      }
      st_buffer:
        | {
            Args: { geom: unknown; options?: string; radius: number }
            Returns: unknown
          }
        | {
            Args: { geom: unknown; quadsegs: number; radius: number }
            Returns: unknown
          }
      st_centroid: { Args: { "": string }; Returns: unknown }
      st_clipbybox2d: {
        Args: { box: unknown; geom: unknown }
        Returns: unknown
      }
      st_closestpoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_collect: { Args: { geom1: unknown; geom2: unknown }; Returns: unknown }
      st_concavehull: {
        Args: {
          param_allow_holes?: boolean
          param_geom: unknown
          param_pctconvex: number
        }
        Returns: unknown
      }
      st_contains: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_containsproperly: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_coorddim: { Args: { geometry: unknown }; Returns: number }
      st_coveredby:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_covers:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_crosses: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_curvetoline: {
        Args: { flags?: number; geom: unknown; tol?: number; toltype?: number }
        Returns: unknown
      }
      st_delaunaytriangles: {
        Args: { flags?: number; g1: unknown; tolerance?: number }
        Returns: unknown
      }
      st_difference: {
        Args: { geom1: unknown; geom2: unknown; gridsize?: number }
        Returns: unknown
      }
      st_disjoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_distance:
        | {
            Args: { geog1: unknown; geog2: unknown; use_spheroid?: boolean }
            Returns: number
          }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: number }
      st_distancesphere:
        | { Args: { geom1: unknown; geom2: unknown }; Returns: number }
        | {
            Args: { geom1: unknown; geom2: unknown; radius: number }
            Returns: number
          }
      st_distancespheroid: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_dwithin: {
        Args: {
          geog1: unknown
          geog2: unknown
          tolerance: number
          use_spheroid?: boolean
        }
        Returns: boolean
      }
      st_equals: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_expand:
        | { Args: { box: unknown; dx: number; dy: number }; Returns: unknown }
        | {
            Args: { box: unknown; dx: number; dy: number; dz?: number }
            Returns: unknown
          }
        | {
            Args: {
              dm?: number
              dx: number
              dy: number
              dz?: number
              geom: unknown
            }
            Returns: unknown
          }
      st_force3d: { Args: { geom: unknown; zvalue?: number }; Returns: unknown }
      st_force3dm: {
        Args: { geom: unknown; mvalue?: number }
        Returns: unknown
      }
      st_force3dz: {
        Args: { geom: unknown; zvalue?: number }
        Returns: unknown
      }
      st_force4d: {
        Args: { geom: unknown; mvalue?: number; zvalue?: number }
        Returns: unknown
      }
      st_generatepoints:
        | { Args: { area: unknown; npoints: number }; Returns: unknown }
        | {
            Args: { area: unknown; npoints: number; seed: number }
            Returns: unknown
          }
      st_geogfromtext: { Args: { "": string }; Returns: unknown }
      st_geographyfromtext: { Args: { "": string }; Returns: unknown }
      st_geohash:
        | { Args: { geog: unknown; maxchars?: number }; Returns: string }
        | { Args: { geom: unknown; maxchars?: number }; Returns: string }
      st_geomcollfromtext: { Args: { "": string }; Returns: unknown }
      st_geometricmedian: {
        Args: {
          fail_if_not_converged?: boolean
          g: unknown
          max_iter?: number
          tolerance?: number
        }
        Returns: unknown
      }
      st_geometryfromtext: { Args: { "": string }; Returns: unknown }
      st_geomfromewkt: { Args: { "": string }; Returns: unknown }
      st_geomfromgeojson:
        | { Args: { "": Json }; Returns: unknown }
        | { Args: { "": Json }; Returns: unknown }
        | { Args: { "": string }; Returns: unknown }
      st_geomfromgml: { Args: { "": string }; Returns: unknown }
      st_geomfromkml: { Args: { "": string }; Returns: unknown }
      st_geomfrommarc21: { Args: { marc21xml: string }; Returns: unknown }
      st_geomfromtext: { Args: { "": string }; Returns: unknown }
      st_gmltosql: { Args: { "": string }; Returns: unknown }
      st_hasarc: { Args: { geometry: unknown }; Returns: boolean }
      st_hausdorffdistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_hexagon: {
        Args: { cell_i: number; cell_j: number; origin?: unknown; size: number }
        Returns: unknown
      }
      st_hexagongrid: {
        Args: { bounds: unknown; size: number }
        Returns: Record<string, unknown>[]
      }
      st_interpolatepoint: {
        Args: { line: unknown; point: unknown }
        Returns: number
      }
      st_intersection: {
        Args: { geom1: unknown; geom2: unknown; gridsize?: number }
        Returns: unknown
      }
      st_intersects:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_isvaliddetail: {
        Args: { flags?: number; geom: unknown }
        Returns: Database["public"]["CompositeTypes"]["valid_detail"]
        SetofOptions: {
          from: "*"
          to: "valid_detail"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      st_length:
        | { Args: { geog: unknown; use_spheroid?: boolean }; Returns: number }
        | { Args: { "": string }; Returns: number }
      st_letters: { Args: { font?: Json; letters: string }; Returns: unknown }
      st_linecrossingdirection: {
        Args: { line1: unknown; line2: unknown }
        Returns: number
      }
      st_linefromencodedpolyline: {
        Args: { nprecision?: number; txtin: string }
        Returns: unknown
      }
      st_linefromtext: { Args: { "": string }; Returns: unknown }
      st_linelocatepoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_linetocurve: { Args: { geometry: unknown }; Returns: unknown }
      st_locatealong: {
        Args: { geometry: unknown; leftrightoffset?: number; measure: number }
        Returns: unknown
      }
      st_locatebetween: {
        Args: {
          frommeasure: number
          geometry: unknown
          leftrightoffset?: number
          tomeasure: number
        }
        Returns: unknown
      }
      st_locatebetweenelevations: {
        Args: { fromelevation: number; geometry: unknown; toelevation: number }
        Returns: unknown
      }
      st_longestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_makebox2d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_makeline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_makevalid: {
        Args: { geom: unknown; params: string }
        Returns: unknown
      }
      st_maxdistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_minimumboundingcircle: {
        Args: { inputgeom: unknown; segs_per_quarter?: number }
        Returns: unknown
      }
      st_mlinefromtext: { Args: { "": string }; Returns: unknown }
      st_mpointfromtext: { Args: { "": string }; Returns: unknown }
      st_mpolyfromtext: { Args: { "": string }; Returns: unknown }
      st_multilinestringfromtext: { Args: { "": string }; Returns: unknown }
      st_multipointfromtext: { Args: { "": string }; Returns: unknown }
      st_multipolygonfromtext: { Args: { "": string }; Returns: unknown }
      st_node: { Args: { g: unknown }; Returns: unknown }
      st_normalize: { Args: { geom: unknown }; Returns: unknown }
      st_offsetcurve: {
        Args: { distance: number; line: unknown; params?: string }
        Returns: unknown
      }
      st_orderingequals: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_overlaps: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_perimeter: {
        Args: { geog: unknown; use_spheroid?: boolean }
        Returns: number
      }
      st_pointfromtext: { Args: { "": string }; Returns: unknown }
      st_pointm: {
        Args: {
          mcoordinate: number
          srid?: number
          xcoordinate: number
          ycoordinate: number
        }
        Returns: unknown
      }
      st_pointz: {
        Args: {
          srid?: number
          xcoordinate: number
          ycoordinate: number
          zcoordinate: number
        }
        Returns: unknown
      }
      st_pointzm: {
        Args: {
          mcoordinate: number
          srid?: number
          xcoordinate: number
          ycoordinate: number
          zcoordinate: number
        }
        Returns: unknown
      }
      st_polyfromtext: { Args: { "": string }; Returns: unknown }
      st_polygonfromtext: { Args: { "": string }; Returns: unknown }
      st_project: {
        Args: { azimuth: number; distance: number; geog: unknown }
        Returns: unknown
      }
      st_quantizecoordinates: {
        Args: {
          g: unknown
          prec_m?: number
          prec_x: number
          prec_y?: number
          prec_z?: number
        }
        Returns: unknown
      }
      st_reduceprecision: {
        Args: { geom: unknown; gridsize: number }
        Returns: unknown
      }
      st_relate: { Args: { geom1: unknown; geom2: unknown }; Returns: string }
      st_removerepeatedpoints: {
        Args: { geom: unknown; tolerance?: number }
        Returns: unknown
      }
      st_segmentize: {
        Args: { geog: unknown; max_segment_length: number }
        Returns: unknown
      }
      st_setsrid:
        | { Args: { geog: unknown; srid: number }; Returns: unknown }
        | { Args: { geom: unknown; srid: number }; Returns: unknown }
      st_sharedpaths: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_shortestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_simplifypolygonhull: {
        Args: { geom: unknown; is_outer?: boolean; vertex_fraction: number }
        Returns: unknown
      }
      st_split: { Args: { geom1: unknown; geom2: unknown }; Returns: unknown }
      st_square: {
        Args: { cell_i: number; cell_j: number; origin?: unknown; size: number }
        Returns: unknown
      }
      st_squaregrid: {
        Args: { bounds: unknown; size: number }
        Returns: Record<string, unknown>[]
      }
      st_srid:
        | { Args: { geog: unknown }; Returns: number }
        | { Args: { geom: unknown }; Returns: number }
      st_subdivide: {
        Args: { geom: unknown; gridsize?: number; maxvertices?: number }
        Returns: unknown[]
      }
      st_swapordinates: {
        Args: { geom: unknown; ords: unknown }
        Returns: unknown
      }
      st_symdifference: {
        Args: { geom1: unknown; geom2: unknown; gridsize?: number }
        Returns: unknown
      }
      st_symmetricdifference: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_tileenvelope: {
        Args: {
          bounds?: unknown
          margin?: number
          x: number
          y: number
          zoom: number
        }
        Returns: unknown
      }
      st_touches: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_transform:
        | {
            Args: { from_proj: string; geom: unknown; to_proj: string }
            Returns: unknown
          }
        | {
            Args: { from_proj: string; geom: unknown; to_srid: number }
            Returns: unknown
          }
        | { Args: { geom: unknown; to_proj: string }; Returns: unknown }
      st_triangulatepolygon: { Args: { g1: unknown }; Returns: unknown }
      st_union:
        | { Args: { geom1: unknown; geom2: unknown }; Returns: unknown }
        | {
            Args: { geom1: unknown; geom2: unknown; gridsize: number }
            Returns: unknown
          }
      st_voronoilines: {
        Args: { extend_to?: unknown; g1: unknown; tolerance?: number }
        Returns: unknown
      }
      st_voronoipolygons: {
        Args: { extend_to?: unknown; g1: unknown; tolerance?: number }
        Returns: unknown
      }
      st_within: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_wkbtosql: { Args: { wkb: string }; Returns: unknown }
      st_wkttosql: { Args: { "": string }; Returns: unknown }
      st_wrapx: {
        Args: { geom: unknown; move: number; wrap: number }
        Returns: unknown
      }
      unlockrows: { Args: { "": string }; Returns: number }
      updategeometrysrid: {
        Args: {
          catalogn_name: string
          column_name: string
          new_srid_in: number
          schema_name: string
          table_name: string
        }
        Returns: string
      }
    }
    Enums: {
      assignment_type:
        | "primary_assignment"
        | "transfer"
        | "temporary_deployment"
        | "return"
        | "resignation"
        | "termination"
      attendance_status: "present" | "absent" | "late" | "excused"
      data_mode: "demo" | "operational"
      decision_type: "approved" | "overridden" | "dismissed"
      employment_status:
        | "permanent"
        | "contract"
        | "volunteer"
        | "on_leave"
        | "terminated"
      enrollment_event_type:
        | "initial_enrollment"
        | "transfer_in"
        | "transfer_out"
        | "dropout"
        | "readmission"
        | "graduation"
        | "grade_promotion"
        | "grade_repetition"
      enrollment_status:
        | "enrolled"
        | "transferred_in"
        | "transferred_out"
        | "dropped_out"
        | "graduated"
        | "deceased"
      gender: "male" | "female" | "not_specified"
      intervention_status:
        | "draft"
        | "submitted"
        | "approved"
        | "in_progress"
        | "completed"
        | "cancelled"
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
      quality_trigger: "scheduled" | "on_ingest" | "manual" | "retraining_check"
      recommendation_status:
        | "pending_review"
        | "approved"
        | "overridden"
        | "dismissed"
        | "expired"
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
        | "zone_admin"
        | "woreda_admin"
        | "kebele_officer"
        | "school_admin"
        | "teacher"
        | "analyst"
        | "auditor"
      zone_level: "region" | "zone" | "woreda" | "kebele"
    }
    CompositeTypes: {
      geometry_dump: {
        path: number[] | null
        geom: unknown
      }
      valid_detail: {
        valid: boolean | null
        reason: string | null
        location: unknown
      }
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
      assignment_type: [
        "primary_assignment",
        "transfer",
        "temporary_deployment",
        "return",
        "resignation",
        "termination",
      ],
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
      enrollment_event_type: [
        "initial_enrollment",
        "transfer_in",
        "transfer_out",
        "dropout",
        "readmission",
        "graduation",
        "grade_promotion",
        "grade_repetition",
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
      intervention_status: [
        "draft",
        "submitted",
        "approved",
        "in_progress",
        "completed",
        "cancelled",
      ],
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
      quality_trigger: ["scheduled", "on_ingest", "manual", "retraining_check"],
      recommendation_status: [
        "pending_review",
        "approved",
        "overridden",
        "dismissed",
        "expired",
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
        "zone_admin",
        "woreda_admin",
        "kebele_officer",
        "school_admin",
        "teacher",
        "analyst",
        "auditor",
      ],
      zone_level: ["region", "zone", "woreda", "kebele"],
    },
  },
} as const

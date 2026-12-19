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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      ai_usage_logs: {
        Row: {
          created_at: string
          estimated_cost_eur: number
          feature: string | null
          id: string
          model: string
          output_tokens: number
          prompt_tokens: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          estimated_cost_eur?: number
          feature?: string | null
          id?: string
          model: string
          output_tokens?: number
          prompt_tokens?: number
          user_id: string
        }
        Update: {
          created_at?: string
          estimated_cost_eur?: number
          feature?: string | null
          id?: string
          model?: string
          output_tokens?: number
          prompt_tokens?: number
          user_id?: string
        }
        Relationships: []
      }
      canteen_menus: {
        Row: {
          created_at: string
          id: string
          parsed_days_json: NonNullable<Json>
          source_type: string
          storage_path: string | null
          user_id: string
          valid_from: string | null
          valid_to: string | null
          week_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          parsed_days_json?: NonNullable<Json>
          source_type: string
          storage_path?: string | null
          user_id: string
          valid_from?: string | null
          valid_to?: string | null
          week_id: string
        }
        Update: {
          created_at?: string
          id?: string
          parsed_days_json?: NonNullable<Json>
          source_type?: string
          storage_path?: string | null
          user_id?: string
          valid_from?: string | null
          valid_to?: string | null
          week_id?: string
        }
        Relationships: []
      }
      coach_sessions: {
        Row: {
          created_at: string
          follow_up_messages_json: NonNullable<Json>
          id: string
          step1_statements_json: NonNullable<Json>
          step2_discussion_json: NonNullable<Json>
          updated_at: string
          user_id: string
          weekly_plan_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          follow_up_messages_json?: NonNullable<Json>
          id?: string
          step1_statements_json?: NonNullable<Json>
          step2_discussion_json?: NonNullable<Json>
          updated_at?: string
          user_id: string
          weekly_plan_id?: string | null
        }
        Update: {
          created_at?: string
          follow_up_messages_json?: NonNullable<Json>
          id?: string
          step1_statements_json?: NonNullable<Json>
          step2_discussion_json?: NonNullable<Json>
          updated_at?: string
          user_id?: string
          weekly_plan_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "coach_sessions_weekly_plan_id_fkey"
            columns: ["weekly_plan_id"]
            isOneToOne: false
            referencedRelation: "weekly_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_context: {
        Row: {
          cached_team_funk_json: Json | null
          date: string
          day_mode: string
          id: string
          stoic_mantra: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cached_team_funk_json?: Json | null
          date: string
          day_mode: string
          id?: string
          stoic_mantra?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          cached_team_funk_json?: Json | null
          date?: string
          day_mode?: string
          id?: string
          stoic_mantra?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      daily_metrics: {
        Row: {
          active_kcal: number | null
          body_fat_pct: number | null
          created_at: string
          date: string
          hrv: number | null
          id: string
          muscle_mass_kg: number | null
          resting_hr: number | null
          sleep_hours: number | null
          sleep_quality: number | null
          source: string | null
          updated_at: string
          user_id: string
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          active_kcal?: number | null
          body_fat_pct?: number | null
          created_at?: string
          date: string
          hrv?: number | null
          id?: string
          muscle_mass_kg?: number | null
          resting_hr?: number | null
          sleep_hours?: number | null
          sleep_quality?: number | null
          source?: string | null
          updated_at?: string
          user_id: string
          weight_kg?: number | null
        }
        Update: {
          active_kcal?: number | null
          body_fat_pct?: number | null
          created_at?: string
          date?: string
          hrv?: number | null
          id?: string
          muscle_mass_kg?: number | null
          resting_hr?: number | null
          sleep_hours?: number | null
          sleep_quality?: number | null
          source?: string | null
          updated_at?: string
          user_id?: string
          weight_kg?: number | null
        }
        Relationships: []
      }
      encrypted_integrations: {
        Row: {
          created_at: string
          encrypted_payload: string
          error_summary: string | null
          id: string
          last_synced_at: string | null
          provider: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          encrypted_payload: string
          error_summary?: string | null
          id?: string
          last_synced_at?: string | null
          provider: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          encrypted_payload?: string
          error_summary?: string | null
          id?: string
          last_synced_at?: string | null
          provider?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      exercise_catalog: {
        Row: {
          category: string
          created_at: string
          current_load_or_level: string | null
          default_reps_or_duration: string
          default_sets: number | null
          id: string
          is_active: boolean
          name: string
          order_index: number
          rest_seconds: number | null
          target_progression: string | null
          technique_cues: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          current_load_or_level?: string | null
          default_reps_or_duration: string
          default_sets?: number | null
          id?: string
          is_active?: boolean
          name: string
          order_index?: number
          rest_seconds?: number | null
          target_progression?: string | null
          technique_cues?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string
          created_at?: string
          current_load_or_level?: string | null
          default_reps_or_duration?: string
          default_sets?: number | null
          id?: string
          is_active?: boolean
          name?: string
          order_index?: number
          rest_seconds?: number | null
          target_progression?: string | null
          technique_cues?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      meal_logs: {
        Row: {
          created_at: string
          date: string
          est_carbs_g: number | null
          est_fat_g: number | null
          est_kcal: number
          est_protein_g: number
          id: string
          recipe_id: string | null
          slot: string
          source: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          est_carbs_g?: number | null
          est_fat_g?: number | null
          est_kcal?: number
          est_protein_g?: number
          id?: string
          recipe_id?: string | null
          slot: string
          source: string
          title: string
          user_id: string
        }
        Update: {
          created_at?: string
          date?: string
          est_carbs_g?: number | null
          est_fat_g?: number | null
          est_kcal?: number
          est_protein_g?: number
          id?: string
          recipe_id?: string | null
          slot?: string
          source?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meal_logs_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      nutrition_plans: {
        Row: {
          created_at: string
          days_json: NonNullable<Json>
          id: string
          updated_at: string
          user_id: string
          week_id: string
          weekly_plan_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          days_json?: NonNullable<Json>
          id?: string
          updated_at?: string
          user_id: string
          week_id: string
          weekly_plan_id?: string | null
        }
        Update: {
          created_at?: string
          days_json?: NonNullable<Json>
          id?: string
          updated_at?: string
          user_id?: string
          week_id?: string
          weekly_plan_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nutrition_plans_weekly_plan_id_fkey"
            columns: ["weekly_plan_id"]
            isOneToOne: false
            referencedRelation: "weekly_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      paper_scans: {
        Row: {
          created_at: string
          id: string
          ocr_result_json: Json | null
          storage_path: string
          user_id: string
          verified_at: string | null
          week_id: string
          weekly_plan_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          ocr_result_json?: Json | null
          storage_path: string
          user_id: string
          verified_at?: string | null
          week_id: string
          weekly_plan_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          ocr_result_json?: Json | null
          storage_path?: string
          user_id?: string
          verified_at?: string | null
          week_id?: string
          weekly_plan_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "paper_scans_weekly_plan_id_fkey"
            columns: ["weekly_plan_id"]
            isOneToOne: false
            referencedRelation: "weekly_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      planned_sessions: {
        Row: {
          completed: boolean
          compliance_kcal: boolean | null
          compliance_no_leftovers: boolean | null
          compliance_protein: boolean | null
          created_at: string
          date: string
          day_label: string
          details_compact: string | null
          garmin_params_json: Json | null
          id: string
          linked_workout_id: string | null
          modality: string
          notes: string | null
          recommended_slot_json: Json | null
          rpe: number | null
          stoic_day_mantra: string | null
          unit_label: string
          updated_at: string
          user_id: string
          weekly_plan_id: string
        }
        ComputedFields: never
        Insert: {
          completed?: boolean
          compliance_kcal?: boolean | null
          compliance_no_leftovers?: boolean | null
          compliance_protein?: boolean | null
          created_at?: string
          date: string
          day_label: string
          details_compact?: string | null
          garmin_params_json?: Json | null
          id?: string
          linked_workout_id?: string | null
          modality: string
          notes?: string | null
          recommended_slot_json?: Json | null
          rpe?: number | null
          stoic_day_mantra?: string | null
          unit_label: string
          updated_at?: string
          user_id: string
          weekly_plan_id: string
        }
        Update: {
          completed?: boolean
          compliance_kcal?: boolean | null
          compliance_no_leftovers?: boolean | null
          compliance_protein?: boolean | null
          created_at?: string
          date?: string
          day_label?: string
          details_compact?: string | null
          garmin_params_json?: Json | null
          id?: string
          linked_workout_id?: string | null
          modality?: string
          notes?: string | null
          recommended_slot_json?: Json | null
          rpe?: number | null
          stoic_day_mantra?: string | null
          unit_label?: string
          updated_at?: string
          user_id?: string
          weekly_plan_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "planned_sessions_linked_workout_id_fkey"
            columns: ["linked_workout_id"]
            isOneToOne: false
            referencedRelation: "synced_workouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planned_sessions_weekly_plan_id_fkey"
            columns: ["weekly_plan_id"]
            isOneToOne: false
            referencedRelation: "weekly_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      recipes: {
        Row: {
          created_at: string
          cuisine: string
          est_carbs_g: number | null
          est_fat_g: number | null
          est_kcal: number
          est_protein_g: number
          family_friendly: boolean
          family_portion_tip: string | null
          id: string
          ingredients_json: NonNullable<Json>
          is_favorite: boolean
          low_carb: boolean
          meal_slot: string
          prep_minutes: number
          servings_base: number
          slug: string | null
          steps_md: string
          tags_json: NonNullable<Json>
          title: string
          updated_at: string
          user_id: string
          uses_thermomix: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          cuisine: string
          est_carbs_g?: number | null
          est_fat_g?: number | null
          est_kcal: number
          est_protein_g: number
          family_friendly?: boolean
          family_portion_tip?: string | null
          id?: string
          ingredients_json?: NonNullable<Json>
          is_favorite?: boolean
          low_carb?: boolean
          meal_slot: string
          prep_minutes: number
          servings_base?: number
          slug?: string | null
          steps_md?: string
          tags_json?: NonNullable<Json>
          title: string
          updated_at?: string
          user_id: string
          uses_thermomix?: boolean
        }
        Update: {
          created_at?: string
          cuisine?: string
          est_carbs_g?: number | null
          est_fat_g?: number | null
          est_kcal?: number
          est_protein_g?: number
          family_friendly?: boolean
          family_portion_tip?: string | null
          id?: string
          ingredients_json?: NonNullable<Json>
          is_favorite?: boolean
          low_carb?: boolean
          meal_slot?: string
          prep_minutes?: number
          servings_base?: number
          slug?: string | null
          steps_md?: string
          tags_json?: NonNullable<Json>
          title?: string
          updated_at?: string
          user_id?: string
          uses_thermomix?: boolean
        }
        Relationships: []
      }
      security_audit_logs: {
        Row: {
          created_at: string
          event_type: string
          id: string
          metadata_json: NonNullable<Json>
          severity: string
          source: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_type: string
          id?: string
          metadata_json?: NonNullable<Json>
          severity?: string
          source: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          event_type?: string
          id?: string
          metadata_json?: NonNullable<Json>
          severity?: string
          source?: string
          user_id?: string | null
        }
        Relationships: []
      }
      shopping_lists: {
        Row: {
          created_at: string
          id: string
          items_json: NonNullable<Json>
          last_exported_to_keep_at: string | null
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          items_json?: NonNullable<Json>
          last_exported_to_keep_at?: string | null
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          items_json?: NonNullable<Json>
          last_exported_to_keep_at?: string | null
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      synced_workouts: {
        Row: {
          avg_hr: number | null
          avg_watts: number | null
          calories: number | null
          created_at: string
          distance_m: number | null
          duration_sec: number | null
          external_id: string
          id: string
          intensity_factor: number | null
          max_hr: number | null
          normalized_power: number | null
          raw_summary_json: Json | null
          sport_type: string
          started_at: string
          tss: number | null
          user_id: string
          warmup_10m_avg_watts: number | null
        }
        ComputedFields: never
        Insert: {
          avg_hr?: number | null
          avg_watts?: number | null
          calories?: number | null
          created_at?: string
          distance_m?: number | null
          duration_sec?: number | null
          external_id: string
          id?: string
          intensity_factor?: number | null
          max_hr?: number | null
          normalized_power?: number | null
          raw_summary_json?: Json | null
          sport_type: string
          started_at: string
          tss?: number | null
          user_id: string
          warmup_10m_avg_watts?: number | null
        }
        Update: {
          avg_hr?: number | null
          avg_watts?: number | null
          calories?: number | null
          created_at?: string
          distance_m?: number | null
          duration_sec?: number | null
          external_id?: string
          id?: string
          intensity_factor?: number | null
          max_hr?: number | null
          normalized_power?: number | null
          raw_summary_json?: Json | null
          sport_type?: string
          started_at?: string
          tss?: number | null
          user_id?: string
          warmup_10m_avg_watts?: number | null
        }
        Relationships: []
      }
      user_settings: {
        Row: {
          baseline_ffm_kg: number | null
          baseline_kfa_pct: number | null
          baseline_weight_kg: number | null
          bike_guidelines_json: NonNullable<Json>
          coach_start_context: string | null
          created_at: string
          culinary_preferences_json: NonNullable<Json>
          current_ftp_w: number
          default_weekday_modes_json: NonNullable<Json>
          display_name: string
          equipment_notes: string | null
          google_keep_list_url: string | null
          kcal_bike_max: number
          kcal_bike_min: number
          kcal_rest_max: number
          kcal_rest_min: number
          kcal_strength_max: number
          kcal_strength_min: number
          kcal_strict_floor: number
          location_label: string
          location_lat: number
          location_lon: number
          long_term_ftp_max_w: number | null
          long_term_ftp_min_w: number | null
          medical_orthopedic_notes: string | null
          min_ffm_kg: number
          min_ride_hours: number
          nutrition_routines_json: NonNullable<Json>
          outdoor_score_threshold: number
          protein_floor_g: number
          protein_target_max_g: number
          protein_target_min_g: number
          sleep_guard_end: string
          sleep_guard_start: string
          supermarket_aisle_order_json: NonNullable<Json>
          supermarket_name: string
          target_ftp_w: number
          target_kfa_pct: number
          target_weight_kg: number
          theme_preference: string
          timezone: string
          updated_at: string
          user_id: string
          weight_corridor_max_kg: number | null
          weight_corridor_min_kg: number | null
        }
        ComputedFields: never
        Insert: {
          baseline_ffm_kg?: number | null
          baseline_kfa_pct?: number | null
          baseline_weight_kg?: number | null
          bike_guidelines_json?: NonNullable<Json>
          coach_start_context?: string | null
          created_at?: string
          culinary_preferences_json?: NonNullable<Json>
          current_ftp_w?: number
          default_weekday_modes_json?: NonNullable<Json>
          display_name?: string
          equipment_notes?: string | null
          google_keep_list_url?: string | null
          kcal_bike_max?: number
          kcal_bike_min?: number
          kcal_rest_max?: number
          kcal_rest_min?: number
          kcal_strength_max?: number
          kcal_strength_min?: number
          kcal_strict_floor?: number
          location_label?: string
          location_lat?: number
          location_lon?: number
          long_term_ftp_max_w?: number | null
          long_term_ftp_min_w?: number | null
          medical_orthopedic_notes?: string | null
          min_ffm_kg?: number
          min_ride_hours?: number
          nutrition_routines_json?: NonNullable<Json>
          outdoor_score_threshold?: number
          protein_floor_g?: number
          protein_target_max_g?: number
          protein_target_min_g?: number
          sleep_guard_end?: string
          sleep_guard_start?: string
          supermarket_aisle_order_json?: NonNullable<Json>
          supermarket_name?: string
          target_ftp_w?: number
          target_kfa_pct?: number
          target_weight_kg?: number
          theme_preference?: string
          timezone?: string
          updated_at?: string
          user_id: string
          weight_corridor_max_kg?: number | null
          weight_corridor_min_kg?: number | null
        }
        Update: {
          baseline_ffm_kg?: number | null
          baseline_kfa_pct?: number | null
          baseline_weight_kg?: number | null
          bike_guidelines_json?: NonNullable<Json>
          coach_start_context?: string | null
          created_at?: string
          culinary_preferences_json?: NonNullable<Json>
          current_ftp_w?: number
          default_weekday_modes_json?: NonNullable<Json>
          display_name?: string
          equipment_notes?: string | null
          google_keep_list_url?: string | null
          kcal_bike_max?: number
          kcal_bike_min?: number
          kcal_rest_max?: number
          kcal_rest_min?: number
          kcal_strength_max?: number
          kcal_strength_min?: number
          kcal_strict_floor?: number
          location_label?: string
          location_lat?: number
          location_lon?: number
          long_term_ftp_max_w?: number | null
          long_term_ftp_min_w?: number | null
          medical_orthopedic_notes?: string | null
          min_ffm_kg?: number
          min_ride_hours?: number
          nutrition_routines_json?: NonNullable<Json>
          outdoor_score_threshold?: number
          protein_floor_g?: number
          protein_target_max_g?: number
          protein_target_min_g?: number
          sleep_guard_end?: string
          sleep_guard_start?: string
          supermarket_aisle_order_json?: NonNullable<Json>
          supermarket_name?: string
          target_ftp_w?: number
          target_kfa_pct?: number
          target_weight_kg?: number
          theme_preference?: string
          timezone?: string
          updated_at?: string
          user_id?: string
          weight_corridor_max_kg?: number | null
          weight_corridor_min_kg?: number | null
        }
        Relationships: []
      }
      weekly_plans: {
        Row: {
          created_at: string
          guidelines_line: string | null
          id: string
          joint_findings_json: Json | null
          medical_veto_json: Json | null
          nutrition_sleep_health_json: Json | null
          printed_at: string | null
          review_questions_json: Json | null
          sprint_number: number
          status: string
          title: string
          updated_at: string
          user_id: string
          week_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          guidelines_line?: string | null
          id?: string
          joint_findings_json?: Json | null
          medical_veto_json?: Json | null
          nutrition_sleep_health_json?: Json | null
          printed_at?: string | null
          review_questions_json?: Json | null
          sprint_number: number
          status?: string
          title: string
          updated_at?: string
          user_id: string
          week_id: string
        }
        Update: {
          created_at?: string
          guidelines_line?: string | null
          id?: string
          joint_findings_json?: Json | null
          medical_veto_json?: Json | null
          nutrition_sleep_health_json?: Json | null
          printed_at?: string | null
          review_questions_json?: Json | null
          sprint_number?: number
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
          week_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      purge_expired_security_audit_logs: {
        Args: { p_retention_days?: number }
        Returns: number
      }
    }
    Enums: {
      [_ in never]: never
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const

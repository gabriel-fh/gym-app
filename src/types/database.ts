export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '14.18';
  };
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: {
          extensions?: Json;
          operationName?: string;
          query?: string;
          variables?: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      ai_usage: {
        Row: {
          cache_read_tokens: number;
          cache_write_tokens: number;
          cost_usd: number;
          created_at: string;
          function: string;
          id: string;
          input_tokens: number;
          model: string;
          output_tokens: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          cache_read_tokens?: number;
          cache_write_tokens?: number;
          cost_usd?: number;
          created_at?: string;
          function: string;
          id?: string;
          input_tokens?: number;
          model: string;
          output_tokens?: number;
          user_id: string;
        };
        Update: {
          cache_read_tokens?: number;
          cache_write_tokens?: number;
          cost_usd?: number;
          created_at?: string;
          function?: string;
          id?: string;
          input_tokens?: number;
          model?: string;
          output_tokens?: number;
          user_id?: string;
        };
        Relationships: [];
      };
      assessment_results: {
        Row: {
          created_at: string;
          id: string;
          item_key: string;
          kind: Database['public']['Enums']['assessment_kind'];
          local_date: string;
          notes: string | null;
          program_id: string;
          unit: string;
          updated_at: string;
          user_id: string;
          value: number | null;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          item_key: string;
          kind: Database['public']['Enums']['assessment_kind'];
          local_date: string;
          notes?: string | null;
          program_id: string;
          unit: string;
          updated_at?: string;
          user_id: string;
          value?: number | null;
          version?: number;
        };
        Update: {
          created_at?: string;
          id?: string;
          item_key?: string;
          kind?: Database['public']['Enums']['assessment_kind'];
          local_date?: string;
          notes?: string | null;
          program_id?: string;
          unit?: string;
          updated_at?: string;
          user_id?: string;
          value?: number | null;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'assessment_results_program_id_fkey';
            columns: ['program_id'];
            isOneToOne: false;
            referencedRelation: 'programs';
            referencedColumns: ['id'];
          },
        ];
      };
      body_metrics: {
        Row: {
          created_at: string;
          id: string;
          local_date: string;
          updated_at: string;
          user_id: string;
          version: number;
          weight_kg: number | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          local_date: string;
          updated_at?: string;
          user_id: string;
          version?: number;
          weight_kg?: number | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          local_date?: string;
          updated_at?: string;
          user_id?: string;
          version?: number;
          weight_kg?: number | null;
        };
        Relationships: [];
      };
      bug_reports: {
        Row: {
          app_version: string | null;
          captured_at: string;
          channel: string | null;
          created_at: string;
          device: string | null;
          fixed_note: string | null;
          id: string;
          route: string;
          runtime_version: string | null;
          status: Database['public']['Enums']['bug_status'];
          status_changed_at: string;
          text: string;
          update_id: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          app_version?: string | null;
          captured_at: string;
          channel?: string | null;
          created_at?: string;
          device?: string | null;
          fixed_note?: string | null;
          id: string;
          route: string;
          runtime_version?: string | null;
          status?: Database['public']['Enums']['bug_status'];
          status_changed_at?: string;
          text: string;
          update_id?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          app_version?: string | null;
          captured_at?: string;
          channel?: string | null;
          created_at?: string;
          device?: string | null;
          fixed_note?: string | null;
          id?: string;
          route?: string;
          runtime_version?: string | null;
          status?: Database['public']['Enums']['bug_status'];
          status_changed_at?: string;
          text?: string;
          update_id?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      coach_messages: {
        Row: {
          ai: Json;
          attempt: string | null;
          content: string;
          created_at: string;
          id: string;
          note: string | null;
          reply_to: string | null;
          role: Database['public']['Enums']['coach_role'];
          thread_id: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          ai?: Json;
          attempt?: string | null;
          content: string;
          created_at?: string;
          id: string;
          note?: string | null;
          reply_to?: string | null;
          role: Database['public']['Enums']['coach_role'];
          thread_id: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          ai?: Json;
          attempt?: string | null;
          content?: string;
          created_at?: string;
          id?: string;
          note?: string | null;
          reply_to?: string | null;
          role?: Database['public']['Enums']['coach_role'];
          thread_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'coach_messages_reply_to_fkey';
            columns: ['reply_to'];
            isOneToOne: false;
            referencedRelation: 'coach_messages';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'coach_messages_thread_owner_fkey';
            columns: ['thread_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'coach_threads';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      coach_state: {
        Row: {
          created_at: string;
          summarized_through: string | null;
          summary: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          summarized_through?: string | null;
          summary?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          summarized_through?: string | null;
          summary?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      coach_thread_tombstones: {
        Row: {
          deleted_at: string;
          id: string;
        };
        ComputedFields: never;
        Insert: {
          deleted_at?: string;
          id: string;
        };
        Update: {
          deleted_at?: string;
          id?: string;
        };
        Relationships: [];
      };
      coach_threads: {
        Row: {
          created_at: string;
          id: string;
          last_message_at: string | null;
          legacy: boolean;
          title: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id: string;
          last_message_at?: string | null;
          legacy?: boolean;
          title: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          last_message_at?: string | null;
          legacy?: boolean;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      day_changes: {
        Row: {
          cancelled_at: string | null;
          created_at: string;
          decided_at: string | null;
          id: string;
          kind: Database['public']['Enums']['day_change_kind'];
          local_date: string;
          moved_to: string | null;
          program_id: string | null;
          reason: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          cancelled_at?: string | null;
          created_at?: string;
          decided_at?: string | null;
          id?: string;
          kind: Database['public']['Enums']['day_change_kind'];
          local_date: string;
          moved_to?: string | null;
          program_id?: string | null;
          reason?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          cancelled_at?: string | null;
          created_at?: string;
          decided_at?: string | null;
          id?: string;
          kind?: Database['public']['Enums']['day_change_kind'];
          local_date?: string;
          moved_to?: string | null;
          program_id?: string | null;
          reason?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'day_changes_program_id_fkey';
            columns: ['program_id'];
            isOneToOne: false;
            referencedRelation: 'programs';
            referencedColumns: ['id'];
          },
        ];
      };
      exercise_images: {
        Row: {
          animation_path: string | null;
          created_at: string;
          exercise_id: string;
          image_path: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          animation_path?: string | null;
          created_at?: string;
          exercise_id: string;
          image_path: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          animation_path?: string | null;
          created_at?: string;
          exercise_id?: string;
          image_path?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'exercise_images_exercise_id_fkey';
            columns: ['exercise_id'];
            isOneToOne: false;
            referencedRelation: 'exercises';
            referencedColumns: ['id'];
          },
        ];
      };
      exercise_media_lock: {
        Row: {
          holder: string;
          name: string;
          taken_at: string;
        };
        ComputedFields: never;
        Insert: {
          holder?: string;
          name: string;
          taken_at?: string;
        };
        Update: {
          holder?: string;
          name?: string;
          taken_at?: string;
        };
        Relationships: [];
      };
      exercise_media_retired: {
        Row: {
          path: string;
          retired_at: string;
        };
        ComputedFields: never;
        Insert: {
          path: string;
          retired_at?: string;
        };
        Update: {
          path?: string;
          retired_at?: string;
        };
        Relationships: [];
      };
      exercise_notes: {
        Row: {
          created_at: string;
          exercise_id: string;
          text: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          exercise_id: string;
          text: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          exercise_id?: string;
          text?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'exercise_notes_exercise_id_fkey';
            columns: ['exercise_id'];
            isOneToOne: false;
            referencedRelation: 'exercises';
            referencedColumns: ['id'];
          },
        ];
      };
      exercises: {
        Row: {
          animation_credit: string | null;
          animation_path: string | null;
          animation_source_url: string | null;
          created_at: string;
          cues: string[];
          description: string | null;
          equipment: string[];
          id: string;
          image_credit: string | null;
          image_path: string | null;
          image_source_url: string | null;
          media_match: Database['public']['Enums']['media_match'] | null;
          media_ref: string | null;
          muscle_group: string | null;
          name: string;
          needs_media: boolean;
          per_side: boolean;
          slug: string;
          tracking: Database['public']['Enums']['exercise_tracking'];
          updated_at: string;
          video_kind: Database['public']['Enums']['video_kind'] | null;
          video_url: string | null;
        };
        ComputedFields: never;
        Insert: {
          animation_credit?: string | null;
          animation_path?: string | null;
          animation_source_url?: string | null;
          created_at?: string;
          cues?: string[];
          description?: string | null;
          equipment?: string[];
          id?: string;
          image_credit?: string | null;
          image_path?: string | null;
          image_source_url?: string | null;
          media_match?: Database['public']['Enums']['media_match'] | null;
          media_ref?: string | null;
          muscle_group?: string | null;
          name: string;
          needs_media?: boolean;
          per_side?: boolean;
          slug: string;
          tracking?: Database['public']['Enums']['exercise_tracking'];
          updated_at?: string;
          video_kind?: Database['public']['Enums']['video_kind'] | null;
          video_url?: string | null;
        };
        Update: {
          animation_credit?: string | null;
          animation_path?: string | null;
          animation_source_url?: string | null;
          created_at?: string;
          cues?: string[];
          description?: string | null;
          equipment?: string[];
          id?: string;
          image_credit?: string | null;
          image_path?: string | null;
          image_source_url?: string | null;
          media_match?: Database['public']['Enums']['media_match'] | null;
          media_ref?: string | null;
          muscle_group?: string | null;
          name?: string;
          needs_media?: boolean;
          per_side?: boolean;
          slug?: string;
          tracking?: Database['public']['Enums']['exercise_tracking'];
          updated_at?: string;
          video_kind?: Database['public']['Enums']['video_kind'] | null;
          video_url?: string | null;
        };
        Relationships: [];
      };
      foods: {
        Row: {
          created_at: string;
          id: string;
          image_credit: string | null;
          image_path: string | null;
          image_source_url: string | null;
          main_nutrients: string[];
          name: string;
          slug: string;
          tip: string | null;
          updated_at: string;
          why: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          image_credit?: string | null;
          image_path?: string | null;
          image_source_url?: string | null;
          main_nutrients?: string[];
          name: string;
          slug: string;
          tip?: string | null;
          updated_at?: string;
          why: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          image_credit?: string | null;
          image_path?: string | null;
          image_source_url?: string | null;
          main_nutrients?: string[];
          name?: string;
          slug?: string;
          tip?: string | null;
          updated_at?: string;
          why?: string;
        };
        Relationships: [];
      };
      habit_logs: {
        Row: {
          count: number;
          created_at: string;
          habit_id: string;
          id: string;
          local_date: string;
          updated_at: string;
          user_id: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          count?: number;
          created_at?: string;
          habit_id: string;
          id?: string;
          local_date: string;
          updated_at?: string;
          user_id: string;
          version?: number;
        };
        Update: {
          count?: number;
          created_at?: string;
          habit_id?: string;
          id?: string;
          local_date?: string;
          updated_at?: string;
          user_id?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'habit_logs_habit_id_fkey';
            columns: ['habit_id'];
            isOneToOne: false;
            referencedRelation: 'habits';
            referencedColumns: ['id'];
          },
        ];
      };
      habits: {
        Row: {
          created_at: string;
          description: string | null;
          id: string;
          minutes: number | null;
          name: string;
          position: number;
          program_id: string;
          times_per_day_max: number;
          times_per_day_min: number;
          updated_at: string;
          video_kind: Database['public']['Enums']['video_kind'] | null;
          video_url: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string | null;
          id?: string;
          minutes?: number | null;
          name: string;
          position: number;
          program_id: string;
          times_per_day_max?: number;
          times_per_day_min?: number;
          updated_at?: string;
          video_kind?: Database['public']['Enums']['video_kind'] | null;
          video_url?: string | null;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          id?: string;
          minutes?: number | null;
          name?: string;
          position?: number;
          program_id?: string;
          times_per_day_max?: number;
          times_per_day_min?: number;
          updated_at?: string;
          video_kind?: Database['public']['Enums']['video_kind'] | null;
          video_url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'habits_program_id_fkey';
            columns: ['program_id'];
            isOneToOne: false;
            referencedRelation: 'programs';
            referencedColumns: ['id'];
          },
        ];
      };
      hard_days: {
        Row: {
          cancelled_at: string | null;
          created_at: string;
          done: string[];
          local_date: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          cancelled_at?: string | null;
          created_at?: string;
          done?: string[];
          local_date: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          cancelled_at?: string | null;
          created_at?: string;
          done?: string[];
          local_date?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      issues: {
        Row: {
          body_area: string | null;
          created_at: string;
          exercise_id: string | null;
          id: string;
          intensity: number | null;
          local_date: string;
          program_id: string | null;
          session_id: string | null;
          text: string | null;
          type: Database['public']['Enums']['issue_type'];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          body_area?: string | null;
          created_at?: string;
          exercise_id?: string | null;
          id: string;
          intensity?: number | null;
          local_date: string;
          program_id?: string | null;
          session_id?: string | null;
          text?: string | null;
          type: Database['public']['Enums']['issue_type'];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          body_area?: string | null;
          created_at?: string;
          exercise_id?: string | null;
          id?: string;
          intensity?: number | null;
          local_date?: string;
          program_id?: string | null;
          session_id?: string | null;
          text?: string | null;
          type?: Database['public']['Enums']['issue_type'];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'issues_exercise_id_fkey';
            columns: ['exercise_id'];
            isOneToOne: false;
            referencedRelation: 'exercises';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'issues_program_id_fkey';
            columns: ['program_id'];
            isOneToOne: false;
            referencedRelation: 'programs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'issues_session_id_fkey';
            columns: ['session_id'];
            isOneToOne: false;
            referencedRelation: 'sessions';
            referencedColumns: ['id'];
          },
        ];
      };
      meal_foods: {
        Row: {
          food_id: string;
          meal_id: string;
          position: number;
        };
        ComputedFields: never;
        Insert: {
          food_id: string;
          meal_id: string;
          position?: number;
        };
        Update: {
          food_id?: string;
          meal_id?: string;
          position?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'meal_foods_food_id_fkey';
            columns: ['food_id'];
            isOneToOne: false;
            referencedRelation: 'foods';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'meal_foods_meal_id_fkey';
            columns: ['meal_id'];
            isOneToOne: false;
            referencedRelation: 'meals';
            referencedColumns: ['id'];
          },
        ];
      };
      meal_logs: {
        Row: {
          created_at: string;
          done: boolean;
          id: string;
          local_date: string;
          meal_id: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          done?: boolean;
          id?: string;
          local_date: string;
          meal_id: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          done?: boolean;
          id?: string;
          local_date?: string;
          meal_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'meal_logs_meal_id_fkey';
            columns: ['meal_id'];
            isOneToOne: false;
            referencedRelation: 'meals';
            referencedColumns: ['id'];
          },
        ];
      };
      meal_plans: {
        Row: {
          cooked_reference: NonNullable<Json>;
          created_at: string;
          first_purchase: Json | null;
          id: string;
          monthly_budget: number | null;
          name: string;
          notes: string | null;
          program_id: string;
          shopping_weekday: number;
          start_date: string;
          start_slot: Database['public']['Enums']['meal_slot'];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          cooked_reference?: NonNullable<Json>;
          created_at?: string;
          first_purchase?: Json | null;
          id?: string;
          monthly_budget?: number | null;
          name: string;
          notes?: string | null;
          program_id: string;
          shopping_weekday?: number;
          start_date: string;
          start_slot?: Database['public']['Enums']['meal_slot'];
          updated_at?: string;
        };
        Update: {
          cooked_reference?: NonNullable<Json>;
          created_at?: string;
          first_purchase?: Json | null;
          id?: string;
          monthly_budget?: number | null;
          name?: string;
          notes?: string | null;
          program_id?: string;
          shopping_weekday?: number;
          start_date?: string;
          start_slot?: Database['public']['Enums']['meal_slot'];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'meal_plans_program_id_fkey';
            columns: ['program_id'];
            isOneToOne: true;
            referencedRelation: 'programs';
            referencedColumns: ['id'];
          },
        ];
      };
      meal_reminders: {
        Row: {
          created_at: string;
          enabled: boolean;
          slot: string;
          time: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          enabled: boolean;
          slot: string;
          time: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          enabled?: boolean;
          slot?: string;
          time?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      meals: {
        Row: {
          created_at: string;
          id: string;
          idea: Json | null;
          image_path: string | null;
          items: NonNullable<Json>;
          meal_plan_id: string;
          position: number;
          recipe: NonNullable<Json>;
          slot: Database['public']['Enums']['meal_slot'];
          time: string;
          title: string;
          updated_at: string;
          weekday: number;
          why: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          idea?: Json | null;
          image_path?: string | null;
          items?: NonNullable<Json>;
          meal_plan_id: string;
          position?: number;
          recipe?: NonNullable<Json>;
          slot: Database['public']['Enums']['meal_slot'];
          time: string;
          title: string;
          updated_at?: string;
          weekday: number;
          why: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          idea?: Json | null;
          image_path?: string | null;
          items?: NonNullable<Json>;
          meal_plan_id?: string;
          position?: number;
          recipe?: NonNullable<Json>;
          slot?: Database['public']['Enums']['meal_slot'];
          time?: string;
          title?: string;
          updated_at?: string;
          weekday?: number;
          why?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'meals_meal_plan_id_fkey';
            columns: ['meal_plan_id'];
            isOneToOne: false;
            referencedRelation: 'meal_plans';
            referencedColumns: ['id'];
          },
        ];
      };
      phase_notes: {
        Row: {
          created_at: string;
          id: string;
          local_date: string;
          program_id: string;
          text: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id: string;
          local_date: string;
          program_id: string;
          text: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          local_date?: string;
          program_id?: string;
          text?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'phase_notes_program_id_fkey';
            columns: ['program_id'];
            isOneToOne: false;
            referencedRelation: 'programs';
            referencedColumns: ['id'];
          },
        ];
      };
      phase_reports: {
        Row: {
          created_at: string;
          id: string;
          program_id: string;
          report: NonNullable<Json>;
          updated_at: string;
          user_comments: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          program_id: string;
          report: NonNullable<Json>;
          updated_at?: string;
          user_comments?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          program_id?: string;
          report?: NonNullable<Json>;
          updated_at?: string;
          user_comments?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'phase_reports_program_id_fkey';
            columns: ['program_id'];
            isOneToOne: false;
            referencedRelation: 'programs';
            referencedColumns: ['id'];
          },
        ];
      };
      phase_reviews: {
        Row: {
          coach_summary: string | null;
          created_at: string;
          error: string | null;
          id: string;
          program_id: string;
          proposed_program_id: string | null;
          status: Database['public']['Enums']['phase_review_status'];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          coach_summary?: string | null;
          created_at?: string;
          error?: string | null;
          id?: string;
          program_id: string;
          proposed_program_id?: string | null;
          status?: Database['public']['Enums']['phase_review_status'];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          coach_summary?: string | null;
          created_at?: string;
          error?: string | null;
          id?: string;
          program_id?: string;
          proposed_program_id?: string | null;
          status?: Database['public']['Enums']['phase_review_status'];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'phase_reviews_program_id_fkey';
            columns: ['program_id'];
            isOneToOne: false;
            referencedRelation: 'programs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'phase_reviews_proposed_program_id_fkey';
            columns: ['proposed_program_id'];
            isOneToOne: false;
            referencedRelation: 'programs';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          display_name: string | null;
          equipment: string[];
          goals: string[];
          height_cm: number | null;
          id: string;
          onboarded_at: string | null;
          settings: NonNullable<Json>;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          display_name?: string | null;
          equipment?: string[];
          goals?: string[];
          height_cm?: number | null;
          id: string;
          onboarded_at?: string | null;
          settings?: NonNullable<Json>;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          display_name?: string | null;
          equipment?: string[];
          goals?: string[];
          height_cm?: number | null;
          id?: string;
          onboarded_at?: string | null;
          settings?: NonNullable<Json>;
          updated_at?: string;
        };
        Relationships: [];
      };
      program_assessment_items: {
        Row: {
          created_at: string;
          exercise_id: string | null;
          id: string;
          key: string;
          label: string;
          position: number;
          program_id: string;
          rest_after_seconds: number | null;
          unit: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          exercise_id?: string | null;
          id?: string;
          key: string;
          label: string;
          position: number;
          program_id: string;
          rest_after_seconds?: number | null;
          unit: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          exercise_id?: string | null;
          id?: string;
          key?: string;
          label?: string;
          position?: number;
          program_id?: string;
          rest_after_seconds?: number | null;
          unit?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'program_assessment_items_exercise_id_fkey';
            columns: ['exercise_id'];
            isOneToOne: false;
            referencedRelation: 'exercises';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'program_assessment_items_program_id_fkey';
            columns: ['program_id'];
            isOneToOne: false;
            referencedRelation: 'programs';
            referencedColumns: ['id'];
          },
        ];
      };
      program_assessments: {
        Row: {
          created_at: string;
          due_on: string;
          id: string;
          kind: Database['public']['Enums']['assessment_kind'];
          notes: string | null;
          program_id: string;
          rules: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          due_on: string;
          id?: string;
          kind: Database['public']['Enums']['assessment_kind'];
          notes?: string | null;
          program_id: string;
          rules?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          due_on?: string;
          id?: string;
          kind?: Database['public']['Enums']['assessment_kind'];
          notes?: string | null;
          program_id?: string;
          rules?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'program_assessments_program_id_fkey';
            columns: ['program_id'];
            isOneToOne: false;
            referencedRelation: 'programs';
            referencedColumns: ['id'];
          },
        ];
      };
      program_schedule: {
        Row: {
          created_at: string;
          id: string;
          kind: Database['public']['Enums']['day_kind'];
          notes: string | null;
          program_id: string;
          program_workout_id: string | null;
          title: string | null;
          updated_at: string;
          weekday: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          kind: Database['public']['Enums']['day_kind'];
          notes?: string | null;
          program_id: string;
          program_workout_id?: string | null;
          title?: string | null;
          updated_at?: string;
          weekday: number;
        };
        Update: {
          created_at?: string;
          id?: string;
          kind?: Database['public']['Enums']['day_kind'];
          notes?: string | null;
          program_id?: string;
          program_workout_id?: string | null;
          title?: string | null;
          updated_at?: string;
          weekday?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'program_schedule_program_id_fkey';
            columns: ['program_id'];
            isOneToOne: false;
            referencedRelation: 'programs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'program_schedule_program_workout_id_fkey';
            columns: ['program_workout_id'];
            isOneToOne: false;
            referencedRelation: 'program_workouts';
            referencedColumns: ['id'];
          },
        ];
      };
      program_schedule_overrides: {
        Row: {
          assessment: Database['public']['Enums']['assessment_kind'] | null;
          created_at: string;
          id: string;
          kind: Database['public']['Enums']['day_kind'];
          notes: string | null;
          on_date: string;
          program_id: string;
          program_workout_id: string | null;
          title: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          assessment?: Database['public']['Enums']['assessment_kind'] | null;
          created_at?: string;
          id?: string;
          kind: Database['public']['Enums']['day_kind'];
          notes?: string | null;
          on_date: string;
          program_id: string;
          program_workout_id?: string | null;
          title?: string | null;
          updated_at?: string;
        };
        Update: {
          assessment?: Database['public']['Enums']['assessment_kind'] | null;
          created_at?: string;
          id?: string;
          kind?: Database['public']['Enums']['day_kind'];
          notes?: string | null;
          on_date?: string;
          program_id?: string;
          program_workout_id?: string | null;
          title?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'program_schedule_overrides_program_id_fkey';
            columns: ['program_id'];
            isOneToOne: false;
            referencedRelation: 'programs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'program_schedule_overrides_program_workout_id_fkey';
            columns: ['program_workout_id'];
            isOneToOne: false;
            referencedRelation: 'program_workouts';
            referencedColumns: ['id'];
          },
        ];
      };
      program_week_overrides: {
        Row: {
          created_at: string;
          id: string;
          label: string | null;
          notes: string | null;
          program_workout_exercise_id: string;
          reps_max: number | null;
          reps_min: number | null;
          rest_seconds: number | null;
          rir_target: number | null;
          seconds_max: number | null;
          seconds_min: number | null;
          sets: number | null;
          tempo: string | null;
          updated_at: string;
          week_number: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          label?: string | null;
          notes?: string | null;
          program_workout_exercise_id: string;
          reps_max?: number | null;
          reps_min?: number | null;
          rest_seconds?: number | null;
          rir_target?: number | null;
          seconds_max?: number | null;
          seconds_min?: number | null;
          sets?: number | null;
          tempo?: string | null;
          updated_at?: string;
          week_number: number;
        };
        Update: {
          created_at?: string;
          id?: string;
          label?: string | null;
          notes?: string | null;
          program_workout_exercise_id?: string;
          reps_max?: number | null;
          reps_min?: number | null;
          rest_seconds?: number | null;
          rir_target?: number | null;
          seconds_max?: number | null;
          seconds_min?: number | null;
          sets?: number | null;
          tempo?: string | null;
          updated_at?: string;
          week_number?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'program_week_overrides_program_workout_exercise_id_fkey';
            columns: ['program_workout_exercise_id'];
            isOneToOne: false;
            referencedRelation: 'program_workout_exercises';
            referencedColumns: ['id'];
          },
        ];
      };
      program_workout_exercises: {
        Row: {
          created_at: string;
          exercise_id: string;
          id: string;
          notes: string | null;
          position: number;
          program_workout_id: string;
          reps_max: number | null;
          reps_min: number | null;
          rest_seconds: number | null;
          rir_target: number | null;
          seconds_max: number | null;
          seconds_min: number | null;
          sets: number | null;
          tempo: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          exercise_id: string;
          id?: string;
          notes?: string | null;
          position: number;
          program_workout_id: string;
          reps_max?: number | null;
          reps_min?: number | null;
          rest_seconds?: number | null;
          rir_target?: number | null;
          seconds_max?: number | null;
          seconds_min?: number | null;
          sets?: number | null;
          tempo?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          exercise_id?: string;
          id?: string;
          notes?: string | null;
          position?: number;
          program_workout_id?: string;
          reps_max?: number | null;
          reps_min?: number | null;
          rest_seconds?: number | null;
          rir_target?: number | null;
          seconds_max?: number | null;
          seconds_min?: number | null;
          sets?: number | null;
          tempo?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'program_workout_exercises_exercise_id_fkey';
            columns: ['exercise_id'];
            isOneToOne: false;
            referencedRelation: 'exercises';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'program_workout_exercises_program_workout_id_fkey';
            columns: ['program_workout_id'];
            isOneToOne: false;
            referencedRelation: 'program_workouts';
            referencedColumns: ['id'];
          },
        ];
      };
      program_workouts: {
        Row: {
          code: string;
          created_at: string;
          estimated_minutes: number | null;
          focus: string[];
          id: string;
          name: string;
          position: number;
          program_id: string;
          updated_at: string;
          warmup: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          estimated_minutes?: number | null;
          focus?: string[];
          id?: string;
          name: string;
          position: number;
          program_id: string;
          updated_at?: string;
          warmup?: NonNullable<Json>;
        };
        Update: {
          code?: string;
          created_at?: string;
          estimated_minutes?: number | null;
          focus?: string[];
          id?: string;
          name?: string;
          position?: number;
          program_id?: string;
          updated_at?: string;
          warmup?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: 'program_workouts_program_id_fkey';
            columns: ['program_id'];
            isOneToOne: false;
            referencedRelation: 'programs';
            referencedColumns: ['id'];
          },
        ];
      };
      programs: {
        Row: {
          accepted_at: string | null;
          coach_notes: string | null;
          contract_version: number;
          created_at: string;
          ends_on: string;
          goal: string | null;
          goals: NonNullable<Json>;
          id: string;
          name: string;
          phase_number: number;
          queue_from: string | null;
          rest_days: number | null;
          source: Database['public']['Enums']['program_source'];
          starts_on: string;
          status: Database['public']['Enums']['program_status'];
          updated_at: string;
          user_id: string;
          week_offset: number;
          weeks: number;
          workouts_in_a_row: number | null;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          coach_notes?: string | null;
          contract_version?: number;
          created_at?: string;
          ends_on: string;
          goal?: string | null;
          goals?: NonNullable<Json>;
          id?: string;
          name: string;
          phase_number: number;
          queue_from?: string | null;
          rest_days?: number | null;
          source?: Database['public']['Enums']['program_source'];
          starts_on: string;
          status?: Database['public']['Enums']['program_status'];
          updated_at?: string;
          user_id: string;
          week_offset?: number;
          weeks: number;
          workouts_in_a_row?: number | null;
        };
        Update: {
          accepted_at?: string | null;
          coach_notes?: string | null;
          contract_version?: number;
          created_at?: string;
          ends_on?: string;
          goal?: string | null;
          goals?: NonNullable<Json>;
          id?: string;
          name?: string;
          phase_number?: number;
          queue_from?: string | null;
          rest_days?: number | null;
          source?: Database['public']['Enums']['program_source'];
          starts_on?: string;
          status?: Database['public']['Enums']['program_status'];
          updated_at?: string;
          user_id?: string;
          week_offset?: number;
          weeks?: number;
          workouts_in_a_row?: number | null;
        };
        Relationships: [];
      };
      session_exercises: {
        Row: {
          created_at: string;
          exercise_id: string;
          id: string;
          position: number;
          program_workout_exercise_id: string | null;
          session_id: string;
          skip_reason: string | null;
          status: Database['public']['Enums']['session_exercise_status'];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          exercise_id: string;
          id: string;
          position: number;
          program_workout_exercise_id?: string | null;
          session_id: string;
          skip_reason?: string | null;
          status?: Database['public']['Enums']['session_exercise_status'];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          exercise_id?: string;
          id?: string;
          position?: number;
          program_workout_exercise_id?: string | null;
          session_id?: string;
          skip_reason?: string | null;
          status?: Database['public']['Enums']['session_exercise_status'];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'session_exercises_exercise_id_fkey';
            columns: ['exercise_id'];
            isOneToOne: false;
            referencedRelation: 'exercises';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'session_exercises_program_workout_exercise_id_fkey';
            columns: ['program_workout_exercise_id'];
            isOneToOne: false;
            referencedRelation: 'program_workout_exercises';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'session_exercises_session_id_fkey';
            columns: ['session_id'];
            isOneToOne: false;
            referencedRelation: 'sessions';
            referencedColumns: ['id'];
          },
        ];
      };
      sessions: {
        Row: {
          created_at: string;
          effort: number | null;
          energy: number | null;
          finished_at: string | null;
          id: string;
          kind: Database['public']['Enums']['day_kind'];
          local_date: string;
          notes: string | null;
          occurrence_date: string | null;
          program_id: string | null;
          program_workout_id: string | null;
          sleep: number | null;
          started_at: string;
          status: Database['public']['Enums']['session_status'];
          updated_at: string;
          user_id: string;
          week_number: number | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          effort?: number | null;
          energy?: number | null;
          finished_at?: string | null;
          id: string;
          kind?: Database['public']['Enums']['day_kind'];
          local_date: string;
          notes?: string | null;
          occurrence_date?: string | null;
          program_id?: string | null;
          program_workout_id?: string | null;
          sleep?: number | null;
          started_at?: string;
          status?: Database['public']['Enums']['session_status'];
          updated_at?: string;
          user_id: string;
          week_number?: number | null;
        };
        Update: {
          created_at?: string;
          effort?: number | null;
          energy?: number | null;
          finished_at?: string | null;
          id?: string;
          kind?: Database['public']['Enums']['day_kind'];
          local_date?: string;
          notes?: string | null;
          occurrence_date?: string | null;
          program_id?: string | null;
          program_workout_id?: string | null;
          sleep?: number | null;
          started_at?: string;
          status?: Database['public']['Enums']['session_status'];
          updated_at?: string;
          user_id?: string;
          week_number?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'sessions_program_id_fkey';
            columns: ['program_id'];
            isOneToOne: false;
            referencedRelation: 'programs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sessions_program_workout_id_fkey';
            columns: ['program_workout_id'];
            isOneToOne: false;
            referencedRelation: 'program_workouts';
            referencedColumns: ['id'];
          },
        ];
      };
      set_logs: {
        Row: {
          added_load_kg: number | null;
          completed_at: string;
          created_at: string;
          deleted_at: string | null;
          id: string;
          reps: number | null;
          rest_planned_seconds: number | null;
          rir: number | null;
          seconds: number | null;
          session_exercise_id: string;
          set_number: number;
          side: Database['public']['Enums']['body_side'] | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          added_load_kg?: number | null;
          completed_at?: string;
          created_at?: string;
          deleted_at?: string | null;
          id: string;
          reps?: number | null;
          rest_planned_seconds?: number | null;
          rir?: number | null;
          seconds?: number | null;
          session_exercise_id: string;
          set_number: number;
          side?: Database['public']['Enums']['body_side'] | null;
          updated_at?: string;
        };
        Update: {
          added_load_kg?: number | null;
          completed_at?: string;
          created_at?: string;
          deleted_at?: string | null;
          id?: string;
          reps?: number | null;
          rest_planned_seconds?: number | null;
          rir?: number | null;
          seconds?: number | null;
          session_exercise_id?: string;
          set_number?: number;
          side?: Database['public']['Enums']['body_side'] | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'set_logs_session_exercise_id_fkey';
            columns: ['session_exercise_id'];
            isOneToOne: false;
            referencedRelation: 'session_exercises';
            referencedColumns: ['id'];
          },
        ];
      };
      shopping_items: {
        Row: {
          created_at: string;
          estimated_price: number;
          id: string;
          meal_plan_id: string;
          name: string;
          position: number;
          quantity: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          estimated_price: number;
          id?: string;
          meal_plan_id: string;
          name: string;
          position?: number;
          quantity: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          estimated_price?: number;
          id?: string;
          meal_plan_id?: string;
          name?: string;
          position?: number;
          quantity?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'shopping_items_meal_plan_id_fkey';
            columns: ['meal_plan_id'];
            isOneToOne: false;
            referencedRelation: 'meal_plans';
            referencedColumns: ['id'];
          },
        ];
      };
      shopping_logs: {
        Row: {
          checked: boolean;
          created_at: string;
          id: string;
          leftover: number | null;
          paid_price: number | null;
          shopping_item_id: string;
          updated_at: string;
          user_id: string;
          week_start: string;
        };
        ComputedFields: never;
        Insert: {
          checked?: boolean;
          created_at?: string;
          id?: string;
          leftover?: number | null;
          paid_price?: number | null;
          shopping_item_id: string;
          updated_at?: string;
          user_id: string;
          week_start: string;
        };
        Update: {
          checked?: boolean;
          created_at?: string;
          id?: string;
          leftover?: number | null;
          paid_price?: number | null;
          shopping_item_id?: string;
          updated_at?: string;
          user_id?: string;
          week_start?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'shopping_logs_shopping_item_id_fkey';
            columns: ['shopping_item_id'];
            isOneToOne: false;
            referencedRelation: 'shopping_items';
            referencedColumns: ['id'];
          },
        ];
      };
      tts_usage: {
        Row: {
          chars: number;
          created_at: string;
          id: string;
          message_id: string;
          user_id: string;
          voice: string;
        };
        ComputedFields: never;
        Insert: {
          chars?: number;
          created_at?: string;
          id?: string;
          message_id: string;
          user_id: string;
          voice: string;
        };
        Update: {
          chars?: number;
          created_at?: string;
          id?: string;
          message_id?: string;
          user_id?: string;
          voice?: string;
        };
        Relationships: [];
      };
      weekly_checkins: {
        Row: {
          created_at: string;
          energy: number | null;
          libido: number | null;
          mood: number | null;
          sleep: number | null;
          updated_at: string;
          user_id: string;
          week_start: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          energy?: number | null;
          libido?: number | null;
          mood?: number | null;
          sleep?: number | null;
          updated_at?: string;
          user_id: string;
          week_start: string;
        };
        Update: {
          created_at?: string;
          energy?: number | null;
          libido?: number | null;
          mood?: number | null;
          sleep?: number | null;
          updated_at?: string;
          user_id?: string;
          week_start?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      close_phase:
        | {
            Args: { comments: string; program_id: string; report: Json };
            Returns: {
              created_at: string;
              id: string;
              program_id: string;
              report: NonNullable<Json>;
              updated_at: string;
              user_comments: string | null;
              user_id: string;
            };
            SetofOptions: {
              from: '*';
              to: 'phase_reports';
              isOneToOne: true;
              isSetofReturn: false;
            };
          }
        | {
            Args: {
              comments: string;
              data_version: string;
              program_id: string;
              report: Json;
            };
            Returns: {
              created_at: string;
              id: string;
              program_id: string;
              report: NonNullable<Json>;
              updated_at: string;
              user_comments: string | null;
              user_id: string;
            };
            SetofOptions: {
              from: '*';
              to: 'phase_reports';
              isOneToOne: true;
              isSetofReturn: false;
            };
          };
      coach_store_reply:
        | {
            Args: { p_attempt: string; p_content: string; p_id: string; p_question: string };
            Returns: boolean;
          }
        | {
            Args: {
              p_ai: Json;
              p_attempt: string;
              p_content: string;
              p_id: string;
              p_note: string;
              p_question: string;
            };
            Returns: boolean;
          };
      coach_take_back: {
        Args: { p_attempt: string; p_question: string };
        Returns: boolean;
      };
      coach_take_send: {
        Args: {
          p_after_seconds: number;
          p_attempt: string;
          p_id: string;
          p_user: string;
        };
        Returns: boolean;
      };
      edit_bug: {
        Args: { p_id: string; p_text: string };
        Returns: {
          app_version: string | null;
          captured_at: string;
          channel: string | null;
          created_at: string;
          device: string | null;
          fixed_note: string | null;
          id: string;
          route: string;
          runtime_version: string | null;
          status: Database['public']['Enums']['bug_status'];
          status_changed_at: string;
          text: string;
          update_id: string | null;
          updated_at: string;
          user_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'bug_reports';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      import_program: {
        Args: { payload: Json; target_user: string };
        Returns: string;
      };
      phase_data_version: { Args: { program_id: string }; Returns: string };
      reopen_bug: {
        Args: { p_id: string; p_seen_status_changed_at: string };
        Returns: {
          app_version: string | null;
          captured_at: string;
          channel: string | null;
          created_at: string;
          device: string | null;
          fixed_note: string | null;
          id: string;
          route: string;
          runtime_version: string | null;
          status: Database['public']['Enums']['bug_status'];
          status_changed_at: string;
          text: string;
          update_id: string | null;
          updated_at: string;
          user_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'bug_reports';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      report_bug: {
        Args: {
          p_app_version?: string;
          p_captured_at: string;
          p_channel?: string;
          p_device?: string;
          p_id: string;
          p_route: string;
          p_runtime_version?: string;
          p_text: string;
          p_update_id?: string;
          p_user_id: string;
        };
        Returns: {
          app_version: string | null;
          captured_at: string;
          channel: string | null;
          created_at: string;
          device: string | null;
          fixed_note: string | null;
          id: string;
          route: string;
          runtime_version: string | null;
          status: Database['public']['Enums']['bug_status'];
          status_changed_at: string;
          text: string;
          update_id: string | null;
          updated_at: string;
          user_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'bug_reports';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_program_status: {
        Args: {
          next_status: Database['public']['Enums']['program_status'];
          program_id: string;
        };
        Returns: {
          accepted_at: string | null;
          coach_notes: string | null;
          contract_version: number;
          created_at: string;
          ends_on: string;
          goal: string | null;
          goals: NonNullable<Json>;
          id: string;
          name: string;
          phase_number: number;
          queue_from: string | null;
          rest_days: number | null;
          source: Database['public']['Enums']['program_source'];
          starts_on: string;
          status: Database['public']['Enums']['program_status'];
          updated_at: string;
          user_id: string;
          week_offset: number;
          weeks: number;
          workouts_in_a_row: number | null;
        };
        SetofOptions: {
          from: '*';
          to: 'programs';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_program_week_offset: {
        Args: { next_offset: number; program_id: string };
        Returns: {
          accepted_at: string | null;
          coach_notes: string | null;
          contract_version: number;
          created_at: string;
          ends_on: string;
          goal: string | null;
          goals: NonNullable<Json>;
          id: string;
          name: string;
          phase_number: number;
          queue_from: string | null;
          rest_days: number | null;
          source: Database['public']['Enums']['program_source'];
          starts_on: string;
          status: Database['public']['Enums']['program_status'];
          updated_at: string;
          user_id: string;
          week_offset: number;
          weeks: number;
          workouts_in_a_row: number | null;
        };
        SetofOptions: {
          from: '*';
          to: 'programs';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      sync_keyed: { Args: { p_rows: Json; p_table: string }; Returns: Json };
    };
    Enums: {
      assessment_kind: 'initial' | 'final';
      body_side: 'left' | 'right';
      bug_status: 'open' | 'fixed' | 'not_a_bug';
      coach_role: 'user' | 'assistant';
      day_change_kind: 'skipped' | 'moved';
      day_kind: 'workout' | 'active_recovery' | 'rest' | 'assessment';
      exercise_tracking: 'reps' | 'time' | 'max_reps' | 'max_time';
      issue_type: 'pain' | 'difficulty' | 'equipment' | 'other';
      meal_slot: 'breakfast' | 'lunch' | 'snack' | 'dinner';
      media_match: 'exact' | 'approx';
      phase_review_status: 'pending' | 'running' | 'done' | 'error';
      program_source: 'seed' | 'chat' | 'ai_review';
      program_status: 'proposed' | 'scheduled' | 'active' | 'completed' | 'archived';
      session_exercise_status: 'pending' | 'done' | 'skipped';
      session_status: 'in_progress' | 'completed' | 'partial' | 'discarded';
      video_kind: 'youtube' | 'page' | 'storage';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      assessment_kind: ['initial', 'final'],
      body_side: ['left', 'right'],
      bug_status: ['open', 'fixed', 'not_a_bug'],
      coach_role: ['user', 'assistant'],
      day_change_kind: ['skipped', 'moved'],
      day_kind: ['workout', 'active_recovery', 'rest', 'assessment'],
      exercise_tracking: ['reps', 'time', 'max_reps', 'max_time'],
      issue_type: ['pain', 'difficulty', 'equipment', 'other'],
      meal_slot: ['breakfast', 'lunch', 'snack', 'dinner'],
      media_match: ['exact', 'approx'],
      phase_review_status: ['pending', 'running', 'done', 'error'],
      program_source: ['seed', 'chat', 'ai_review'],
      program_status: ['proposed', 'scheduled', 'active', 'completed', 'archived'],
      session_exercise_status: ['pending', 'done', 'skipped'],
      session_status: ['in_progress', 'completed', 'partial', 'discarded'],
      video_kind: ['youtube', 'page', 'storage'],
    },
  },
} as const;

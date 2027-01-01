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
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      activation_drafts: {
        Row: {
          client_id: string | null
          created_at: string
          created_by: string | null
          current_step: number
          draft_name: string
          draft_status: string
          form_data: NonNullable<Json>
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          current_step?: number
          draft_name?: string
          draft_status?: string
          form_data?: NonNullable<Json>
          id?: string
          updated_at?: string
        }
        Update: {
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          current_step?: number
          draft_name?: string
          draft_status?: string
          form_data?: NonNullable<Json>
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "activation_drafts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      ad_account_connections: {
        Row: {
          client_id: string
          connected_at: string | null
          connected_by: string | null
          created_at: string
          error_message: string | null
          external_account_id: string
          id: string
          last_synced_at: string | null
          platform: string
          secret_ref: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          connected_at?: string | null
          connected_by?: string | null
          created_at?: string
          error_message?: string | null
          external_account_id: string
          id?: string
          last_synced_at?: string | null
          platform: string
          secret_ref?: string | null
          status?: string
        }
        Update: {
          client_id?: string
          connected_at?: string | null
          connected_by?: string | null
          created_at?: string
          error_message?: string | null
          external_account_id?: string
          id?: string
          last_synced_at?: string | null
          platform?: string
          secret_ref?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "ad_account_connections_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      ad_campaigns: {
        Row: {
          budget: number | null
          campaign_name: string
          clicks: number | null
          client_id: string
          conversions: number | null
          cpl: number | null
          created_at: string
          id: string
          impressions: number | null
          leads: number | null
          notes: string | null
          platform: string
          research_id: string | null
          roas: number | null
          spend: number | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          budget?: number | null
          campaign_name: string
          clicks?: number | null
          client_id: string
          conversions?: number | null
          cpl?: number | null
          created_at?: string
          id?: string
          impressions?: number | null
          leads?: number | null
          notes?: string | null
          platform?: string
          research_id?: string | null
          roas?: number | null
          spend?: number | null
          status?: string
          updated_at?: string
        }
        Update: {
          budget?: number | null
          campaign_name?: string
          clicks?: number | null
          client_id?: string
          conversions?: number | null
          cpl?: number | null
          created_at?: string
          id?: string
          impressions?: number | null
          leads?: number | null
          notes?: string | null
          platform?: string
          research_id?: string | null
          roas?: number | null
          spend?: number | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ad_campaigns_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_campaigns_research_id_fkey"
            columns: ["research_id"]
            isOneToOne: false
            referencedRelation: "growth_research"
            referencedColumns: ["id"]
          },
        ]
      }
      ad_conversions: {
        Row: {
          campaign_name: string | null
          client_id: string
          conversion_value: number
          conversions: number
          date: string
          id: string
          platform: string
          spend: number
          synced_at: string
        }
        ComputedFields: never
        Insert: {
          campaign_name?: string | null
          client_id: string
          conversion_value?: number
          conversions?: number
          date: string
          id?: string
          platform: string
          spend?: number
          synced_at?: string
        }
        Update: {
          campaign_name?: string | null
          client_id?: string
          conversion_value?: number
          conversions?: number
          date?: string
          id?: string
          platform?: string
          spend?: number
          synced_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ad_conversions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      ad_performance_records: {
        Row: {
          campaign_id: string | null
          clicks: number | null
          client_id: string
          conversions: number | null
          cpl: number | null
          created_at: string
          id: string
          impressions: number | null
          leads: number | null
          metric_date: string
          platform: string | null
          roas: number | null
          source: string
          spend_amount: number | null
        }
        ComputedFields: never
        Insert: {
          campaign_id?: string | null
          clicks?: number | null
          client_id: string
          conversions?: number | null
          cpl?: number | null
          created_at?: string
          id?: string
          impressions?: number | null
          leads?: number | null
          metric_date?: string
          platform?: string | null
          roas?: number | null
          source?: string
          spend_amount?: number | null
        }
        Update: {
          campaign_id?: string | null
          clicks?: number | null
          client_id?: string
          conversions?: number | null
          cpl?: number | null
          created_at?: string
          id?: string
          impressions?: number | null
          leads?: number | null
          metric_date?: string
          platform?: string | null
          roas?: number | null
          source?: string
          spend_amount?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ad_performance_records_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "ad_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_performance_records_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      ad_recommendations: {
        Row: {
          campaign_id: string | null
          client_id: string
          created_at: string
          description: string | null
          id: string
          priority: string
          recommendation_type: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          campaign_id?: string | null
          client_id: string
          created_at?: string
          description?: string | null
          id?: string
          priority?: string
          recommendation_type?: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          campaign_id?: string | null
          client_id?: string
          created_at?: string
          description?: string | null
          id?: string
          priority?: string
          recommendation_type?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ad_recommendations_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "ad_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_recommendations_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_settings: {
        Row: {
          avg_deal_value: number | null
          entity_type: string
          governing_state: string
          id: string
          legal_entity_name: string
          notice_address: string
          notice_email: string
          revenue_target: number | null
          timezone: string | null
          updated_at: string
          venue_county: string
        }
        ComputedFields: never
        Insert: {
          avg_deal_value?: number | null
          entity_type?: string
          governing_state?: string
          id?: string
          legal_entity_name?: string
          notice_address?: string
          notice_email?: string
          revenue_target?: number | null
          timezone?: string | null
          updated_at?: string
          venue_county?: string
        }
        Update: {
          avg_deal_value?: number | null
          entity_type?: string
          governing_state?: string
          id?: string
          legal_entity_name?: string
          notice_address?: string
          notice_email?: string
          revenue_target?: number | null
          timezone?: string | null
          updated_at?: string
          venue_county?: string
        }
        Relationships: []
      }
      ai_business_insights: {
        Row: {
          category: string | null
          client_id: string
          created_at: string
          estimated_revenue: number | null
          explanation: string | null
          id: string
          recommended_action: string | null
          severity: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          client_id: string
          created_at?: string
          estimated_revenue?: number | null
          explanation?: string | null
          id?: string
          recommended_action?: string | null
          severity?: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          client_id?: string
          created_at?: string
          estimated_revenue?: number | null
          explanation?: string | null
          id?: string
          recommended_action?: string | null
          severity?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_business_insights_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_citation_checks: {
        Row: {
          ai_model: string
          checked_at: string
          cited: boolean
          client_id: string
          created_at: string
          id: string
          query_id: string | null
          query_text: string
          response_snippet: string | null
        }
        ComputedFields: never
        Insert: {
          ai_model: string
          checked_at?: string
          cited?: boolean
          client_id: string
          created_at?: string
          id?: string
          query_id?: string | null
          query_text: string
          response_snippet?: string | null
        }
        Update: {
          ai_model?: string
          checked_at?: string
          cited?: boolean
          client_id?: string
          created_at?: string
          id?: string
          query_id?: string | null
          query_text?: string
          response_snippet?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_citation_checks_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_citation_checks_query_id_fkey"
            columns: ["query_id"]
            isOneToOne: false
            referencedRelation: "ai_citation_queries"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_citation_queries: {
        Row: {
          client_id: string
          created_at: string
          id: string
          is_active: boolean
          query_text: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          query_text: string
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          query_text?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_citation_queries_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_recommendations: {
        Row: {
          action_label: string | null
          category: string | null
          client_id: string | null
          confidence_pct: number | null
          effort_level: string | null
          expected_impact_value: number | null
          generated_at: string
          id: string
          impact_unit: string | null
          rice_score: number | null
          status: string
          title: string | null
          why_reasoning: string | null
        }
        ComputedFields: never
        Insert: {
          action_label?: string | null
          category?: string | null
          client_id?: string | null
          confidence_pct?: number | null
          effort_level?: string | null
          expected_impact_value?: number | null
          generated_at?: string
          id?: string
          impact_unit?: string | null
          rice_score?: number | null
          status?: string
          title?: string | null
          why_reasoning?: string | null
        }
        Update: {
          action_label?: string | null
          category?: string | null
          client_id?: string | null
          confidence_pct?: number | null
          effort_level?: string | null
          expected_impact_value?: number | null
          generated_at?: string
          id?: string
          impact_unit?: string | null
          rice_score?: number | null
          status?: string
          title?: string | null
          why_reasoning?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_recommendations_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      app_errors: {
        Row: {
          alerted_at: string | null
          build: string | null
          client_id: string | null
          count: number
          fingerprint: string
          first_seen: string
          id: string
          last_seen: string
          message: string
          resolved_at: string | null
          stack: string | null
          url: string | null
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          alerted_at?: string | null
          build?: string | null
          client_id?: string | null
          count?: number
          fingerprint: string
          first_seen?: string
          id?: string
          last_seen?: string
          message: string
          resolved_at?: string | null
          stack?: string | null
          url?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          alerted_at?: string | null
          build?: string | null
          client_id?: string | null
          count?: number
          fingerprint?: string
          first_seen?: string
          id?: string
          last_seen?: string
          message?: string
          resolved_at?: string | null
          stack?: string | null
          url?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      appointments: {
        Row: {
          appointment_type_id: string | null
          assigned_user_id: string | null
          booking_source: string | null
          calendar_id: string
          cancellation_reason: string | null
          client_id: string
          company_id: string | null
          contact_id: string | null
          created_at: string
          customer_notes: string | null
          daily_room_name: string | null
          daily_room_url: string | null
          description: string | null
          end_time: string
          id: string
          internal_notes: string | null
          location: string | null
          meeting_ended_at: string | null
          meeting_started_at: string | null
          reschedule_count: number
          reschedule_reason: string | null
          start_time: string
          status: string
          timezone: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          appointment_type_id?: string | null
          assigned_user_id?: string | null
          booking_source?: string | null
          calendar_id: string
          cancellation_reason?: string | null
          client_id: string
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          customer_notes?: string | null
          daily_room_name?: string | null
          daily_room_url?: string | null
          description?: string | null
          end_time: string
          id?: string
          internal_notes?: string | null
          location?: string | null
          meeting_ended_at?: string | null
          meeting_started_at?: string | null
          reschedule_count?: number
          reschedule_reason?: string | null
          start_time: string
          status?: string
          timezone?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          appointment_type_id?: string | null
          assigned_user_id?: string | null
          booking_source?: string | null
          calendar_id?: string
          cancellation_reason?: string | null
          client_id?: string
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          customer_notes?: string | null
          daily_room_name?: string | null
          daily_room_url?: string | null
          description?: string | null
          end_time?: string
          id?: string
          internal_notes?: string | null
          location?: string | null
          meeting_ended_at?: string | null
          meeting_started_at?: string | null
          reschedule_count?: number
          reschedule_reason?: string | null
          start_time?: string
          status?: string
          timezone?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointments_appointment_type_id_fkey"
            columns: ["appointment_type_id"]
            isOneToOne: false
            referencedRelation: "calendar_appointment_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_calendar_id_fkey"
            columns: ["calendar_id"]
            isOneToOne: false
            referencedRelation: "calendars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "crm_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      attribution_events: {
        Row: {
          channel: string
          client_id: string
          contact_email: string | null
          contact_name: string | null
          contact_phone: string | null
          created_at: string
          event_type: string
          id: string
          occurred_at: string
          raw_payload: Json | null
          source: string | null
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
          utm_term: string | null
          value: number | null
        }
        ComputedFields: never
        Insert: {
          channel: string
          client_id: string
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          event_type: string
          id?: string
          occurred_at?: string
          raw_payload?: Json | null
          source?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
          value?: number | null
        }
        Update: {
          channel?: string
          client_id?: string
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          event_type?: string
          id?: string
          occurred_at?: string
          raw_payload?: Json | null
          source?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
          value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "attribution_events_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      attribution_revenue_links: {
        Row: {
          attribution_event_id: string
          client_id: string
          created_at: string
          deal_id: string
          financial_adjustment_id: string | null
          id: string
          match_method: string
          matched_amount: number
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          attribution_event_id: string
          client_id: string
          created_at?: string
          deal_id: string
          financial_adjustment_id?: string | null
          id?: string
          match_method?: string
          matched_amount: number
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          attribution_event_id?: string
          client_id?: string
          created_at?: string
          deal_id?: string
          financial_adjustment_id?: string | null
          id?: string
          match_method?: string
          matched_amount?: number
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "attribution_revenue_links_attribution_event_id_fkey"
            columns: ["attribution_event_id"]
            isOneToOne: false
            referencedRelation: "attribution_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attribution_revenue_links_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attribution_revenue_links_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: true
            referencedRelation: "crm_deals"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          client_id: string | null
          created_at: string
          id: string
          metadata: Json | null
          module: string | null
          status: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          client_id?: string | null
          created_at?: string
          id?: string
          metadata?: Json | null
          module?: string | null
          status?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          client_id?: string | null
          created_at?: string
          id?: string
          metadata?: Json | null
          module?: string | null
          status?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_action_logs: {
        Row: {
          action_key: string
          action_status: string
          action_type: string
          automation_run_id: string
          created_at: string
          error_message: string | null
          id: string
          result_summary: string | null
        }
        ComputedFields: never
        Insert: {
          action_key: string
          action_status?: string
          action_type: string
          automation_run_id: string
          created_at?: string
          error_message?: string | null
          id?: string
          result_summary?: string | null
        }
        Update: {
          action_key?: string
          action_status?: string
          action_type?: string
          automation_run_id?: string
          created_at?: string
          error_message?: string | null
          id?: string
          result_summary?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "automation_action_logs_automation_run_id_fkey"
            columns: ["automation_run_id"]
            isOneToOne: false
            referencedRelation: "automation_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_events: {
        Row: {
          client_id: string | null
          created_at: string
          event_data: Json | null
          event_key: string | null
          event_name: string | null
          event_type: string
          id: string
          related_id: string | null
          related_type: string | null
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          created_at?: string
          event_data?: Json | null
          event_key?: string | null
          event_name?: string | null
          event_type: string
          id?: string
          related_id?: string | null
          related_type?: string | null
        }
        Update: {
          client_id?: string | null
          created_at?: string
          event_data?: Json | null
          event_key?: string | null
          event_name?: string | null
          event_type?: string
          id?: string
          related_id?: string | null
          related_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "automation_events_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_runs: {
        Row: {
          automation_id: string
          client_id: string
          completed_at: string | null
          error: string | null
          id: string
          related_id: string | null
          related_type: string | null
          result: Json | null
          started_at: string
          status: string
          trigger_payload: Json | null
        }
        ComputedFields: never
        Insert: {
          automation_id: string
          client_id: string
          completed_at?: string | null
          error?: string | null
          id?: string
          related_id?: string | null
          related_type?: string | null
          result?: Json | null
          started_at?: string
          status?: string
          trigger_payload?: Json | null
        }
        Update: {
          automation_id?: string
          client_id?: string
          completed_at?: string | null
          error?: string | null
          id?: string
          related_id?: string | null
          related_type?: string | null
          result?: Json | null
          started_at?: string
          status?: string
          trigger_payload?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "automation_runs_automation_id_fkey"
            columns: ["automation_id"]
            isOneToOne: false
            referencedRelation: "automations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_runs_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      automations: {
        Row: {
          action_config: Json | null
          action_type: string
          automation_category: string | null
          automation_key: string | null
          client_id: string
          created_at: string
          created_by: string | null
          enabled: boolean
          id: string
          name: string
          trigger_event: string
          updated_at: string
          workspace_scope_type: string | null
        }
        ComputedFields: never
        Insert: {
          action_config?: Json | null
          action_type: string
          automation_category?: string | null
          automation_key?: string | null
          client_id: string
          created_at?: string
          created_by?: string | null
          enabled?: boolean
          id?: string
          name: string
          trigger_event: string
          updated_at?: string
          workspace_scope_type?: string | null
        }
        Update: {
          action_config?: Json | null
          action_type?: string
          automation_category?: string | null
          automation_key?: string | null
          client_id?: string
          created_at?: string
          created_by?: string | null
          enabled?: boolean
          id?: string
          name?: string
          trigger_event?: string
          updated_at?: string
          workspace_scope_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "automations_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      availability_settings: {
        Row: {
          client_id: string
          created_at: string
          day_of_week: number
          enabled: boolean
          end_time: string
          id: string
          start_time: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          day_of_week: number
          enabled?: boolean
          end_time?: string
          id?: string
          start_time?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          day_of_week?: number
          enabled?: boolean
          end_time?: string
          id?: string
          start_time?: string
        }
        Relationships: [
          {
            foreignKeyName: "availability_settings_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      bdr_calendar_events: {
        Row: {
          all_day: boolean
          attempt_number: number | null
          attendance: string
          calendar_id: string
          client_id: string | null
          contact_id: string | null
          created_at: string
          description: string | null
          ends_at: string
          extra_type: string | null
          followup_number: number
          id: string
          is_external: boolean
          is_extra: boolean
          lead_id: string | null
          meeting_kind: string | null
          meeting_sequence: number | null
          metadata: NonNullable<Json>
          notes: string | null
          outcome: string | null
          recurrence_end_date: string | null
          recurrence_frequency: string | null
          recurrence_series_id: string | null
          reminder_15m_sent_at: string | null
          reminder_24h_sent_at: string | null
          reminder_3h_sent_at: string | null
          rep_alert_15m_sent_at: string | null
          reschedule_count: number
          source: string
          stage: string | null
          starts_at: string
          title: string
          updated_at: string
          user_id: string
          zoom_join_url: string | null
          zoom_meeting_id: string | null
          zoom_start_url: string | null
          zoom_transcript: string | null
          zoom_transcript_fetched_at: string | null
        }
        ComputedFields: never
        Insert: {
          all_day?: boolean
          attempt_number?: number | null
          attendance?: string
          calendar_id: string
          client_id?: string | null
          contact_id?: string | null
          created_at?: string
          description?: string | null
          ends_at: string
          extra_type?: string | null
          followup_number?: number
          id?: string
          is_external?: boolean
          is_extra?: boolean
          lead_id?: string | null
          meeting_kind?: string | null
          meeting_sequence?: number | null
          metadata?: NonNullable<Json>
          notes?: string | null
          outcome?: string | null
          recurrence_end_date?: string | null
          recurrence_frequency?: string | null
          recurrence_series_id?: string | null
          reminder_15m_sent_at?: string | null
          reminder_24h_sent_at?: string | null
          reminder_3h_sent_at?: string | null
          rep_alert_15m_sent_at?: string | null
          reschedule_count?: number
          source?: string
          stage?: string | null
          starts_at: string
          title: string
          updated_at?: string
          user_id: string
          zoom_join_url?: string | null
          zoom_meeting_id?: string | null
          zoom_start_url?: string | null
          zoom_transcript?: string | null
          zoom_transcript_fetched_at?: string | null
        }
        Update: {
          all_day?: boolean
          attempt_number?: number | null
          attendance?: string
          calendar_id?: string
          client_id?: string | null
          contact_id?: string | null
          created_at?: string
          description?: string | null
          ends_at?: string
          extra_type?: string | null
          followup_number?: number
          id?: string
          is_external?: boolean
          is_extra?: boolean
          lead_id?: string | null
          meeting_kind?: string | null
          meeting_sequence?: number | null
          metadata?: NonNullable<Json>
          notes?: string | null
          outcome?: string | null
          recurrence_end_date?: string | null
          recurrence_frequency?: string | null
          recurrence_series_id?: string | null
          reminder_15m_sent_at?: string | null
          reminder_24h_sent_at?: string | null
          reminder_3h_sent_at?: string | null
          rep_alert_15m_sent_at?: string | null
          reschedule_count?: number
          source?: string
          stage?: string | null
          starts_at?: string
          title?: string
          updated_at?: string
          user_id?: string
          zoom_join_url?: string | null
          zoom_meeting_id?: string | null
          zoom_start_url?: string | null
          zoom_transcript?: string | null
          zoom_transcript_fetched_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bdr_calendar_events_calendar_id_fkey"
            columns: ["calendar_id"]
            isOneToOne: false
            referencedRelation: "bdr_calendars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bdr_calendar_events_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      bdr_calendars: {
        Row: {
          availability: NonNullable<Json>
          booking_active: boolean
          booking_description: string | null
          booking_form_id: string | null
          booking_slug: string | null
          booking_title: string | null
          calendar_type: string
          client_id: string | null
          closing_booking_active: boolean
          closing_booking_description: string | null
          closing_booking_form_id: string | null
          closing_booking_slug: string | null
          closing_booking_title: string | null
          created_at: string
          google_sync_enabled: boolean
          id: string
          is_template: boolean
          last_assigned_at: string | null
          min_notice_minutes: number
          name: string
          outlook_sync_enabled: boolean
          payment_booking_active: boolean | null
          payment_booking_description: string | null
          payment_booking_form_id: string | null
          payment_booking_slug: string | null
          payment_booking_title: string | null
          round_robin_pool: boolean
          timezone: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          availability?: NonNullable<Json>
          booking_active?: boolean
          booking_description?: string | null
          booking_form_id?: string | null
          booking_slug?: string | null
          booking_title?: string | null
          calendar_type?: string
          client_id?: string | null
          closing_booking_active?: boolean
          closing_booking_description?: string | null
          closing_booking_form_id?: string | null
          closing_booking_slug?: string | null
          closing_booking_title?: string | null
          created_at?: string
          google_sync_enabled?: boolean
          id?: string
          is_template?: boolean
          last_assigned_at?: string | null
          min_notice_minutes?: number
          name: string
          outlook_sync_enabled?: boolean
          payment_booking_active?: boolean | null
          payment_booking_description?: string | null
          payment_booking_form_id?: string | null
          payment_booking_slug?: string | null
          payment_booking_title?: string | null
          round_robin_pool?: boolean
          timezone?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          availability?: NonNullable<Json>
          booking_active?: boolean
          booking_description?: string | null
          booking_form_id?: string | null
          booking_slug?: string | null
          booking_title?: string | null
          calendar_type?: string
          client_id?: string | null
          closing_booking_active?: boolean
          closing_booking_description?: string | null
          closing_booking_form_id?: string | null
          closing_booking_slug?: string | null
          closing_booking_title?: string | null
          created_at?: string
          google_sync_enabled?: boolean
          id?: string
          is_template?: boolean
          last_assigned_at?: string | null
          min_notice_minutes?: number
          name?: string
          outlook_sync_enabled?: boolean
          payment_booking_active?: boolean | null
          payment_booking_description?: string | null
          payment_booking_form_id?: string | null
          payment_booking_slug?: string | null
          payment_booking_title?: string | null
          round_robin_pool?: boolean
          timezone?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bdr_calendars_booking_form_id_fkey"
            columns: ["booking_form_id"]
            isOneToOne: false
            referencedRelation: "client_forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bdr_calendars_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      bdr_call_outcomes: {
        Row: {
          bdr_user_id: string
          client_id: string | null
          direction: string
          id: string
          lead_id: string | null
          logged_at: string
          objection_type: string | null
          outcome: string
        }
        ComputedFields: never
        Insert: {
          bdr_user_id: string
          client_id?: string | null
          direction?: string
          id?: string
          lead_id?: string | null
          logged_at?: string
          objection_type?: string | null
          outcome: string
        }
        Update: {
          bdr_user_id?: string
          client_id?: string | null
          direction?: string
          id?: string
          lead_id?: string | null
          logged_at?: string
          objection_type?: string | null
          outcome?: string
        }
        Relationships: [
          {
            foreignKeyName: "bdr_call_outcomes_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      bdr_meeting_attendees: {
        Row: {
          created_at: string
          created_by: string | null
          email: string | null
          event_id: string
          id: string
          lead_id: string | null
          name: string
          optin_token: string
          phone: string | null
          sms_consent: boolean
          sms_consent_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          email?: string | null
          event_id: string
          id?: string
          lead_id?: string | null
          name: string
          optin_token?: string
          phone?: string | null
          sms_consent?: boolean
          sms_consent_at?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          email?: string | null
          event_id?: string
          id?: string
          lead_id?: string | null
          name?: string
          optin_token?: string
          phone?: string | null
          sms_consent?: boolean
          sms_consent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bdr_meeting_attendees_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "bdr_calendar_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bdr_meeting_attendees_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "nl_bdr_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      bdr_meeting_outcomes: {
        Row: {
          attempt_number: number
          attendance: string | null
          client_id: string | null
          created_at: string
          event_id: string
          followup_number: number
          id: string
          lead_id: string | null
          logged_at: string
          lost_reasons: string[]
          meeting_kind: string
          meeting_sequence: number | null
          next_event_id: string | null
          next_step: string | null
          notes: string | null
          primary_lost_reason: string | null
          rep_user_id: string
          reschedule_reason: string | null
          result: string
        }
        ComputedFields: never
        Insert: {
          attempt_number?: number
          attendance?: string | null
          client_id?: string | null
          created_at?: string
          event_id: string
          followup_number?: number
          id?: string
          lead_id?: string | null
          logged_at?: string
          lost_reasons?: string[]
          meeting_kind: string
          meeting_sequence?: number | null
          next_event_id?: string | null
          next_step?: string | null
          notes?: string | null
          primary_lost_reason?: string | null
          rep_user_id: string
          reschedule_reason?: string | null
          result: string
        }
        Update: {
          attempt_number?: number
          attendance?: string | null
          client_id?: string | null
          created_at?: string
          event_id?: string
          followup_number?: number
          id?: string
          lead_id?: string | null
          logged_at?: string
          lost_reasons?: string[]
          meeting_kind?: string
          meeting_sequence?: number | null
          next_event_id?: string | null
          next_step?: string | null
          notes?: string | null
          primary_lost_reason?: string | null
          rep_user_id?: string
          reschedule_reason?: string | null
          result?: string
        }
        Relationships: [
          {
            foreignKeyName: "bdr_meeting_outcomes_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bdr_meeting_outcomes_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "bdr_calendar_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bdr_meeting_outcomes_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "nl_bdr_leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bdr_meeting_outcomes_next_event_id_fkey"
            columns: ["next_event_id"]
            isOneToOne: false
            referencedRelation: "bdr_calendar_events"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_accounts: {
        Row: {
          billing_email: string | null
          billing_owner_user_id: string | null
          billing_status: string
          card_brand: string | null
          card_last4: string | null
          card_saved_at: string | null
          client_id: string
          company_id: string | null
          contact_id: string | null
          contract_term: string | null
          created_at: string
          deal_id: string | null
          default_currency: string | null
          id: string
          internal_payment_notes: string | null
          monthly_fee: number | null
          payment_method: string | null
          payment_receipt_url: string | null
          proposal_id: string | null
          service_package: string | null
          setup_fee: number | null
          stripe_customer_id: string | null
          stripe_payment_method_id: string | null
          updated_at: string
          wire_reference: string | null
        }
        ComputedFields: never
        Insert: {
          billing_email?: string | null
          billing_owner_user_id?: string | null
          billing_status?: string
          card_brand?: string | null
          card_last4?: string | null
          card_saved_at?: string | null
          client_id: string
          company_id?: string | null
          contact_id?: string | null
          contract_term?: string | null
          created_at?: string
          deal_id?: string | null
          default_currency?: string | null
          id?: string
          internal_payment_notes?: string | null
          monthly_fee?: number | null
          payment_method?: string | null
          payment_receipt_url?: string | null
          proposal_id?: string | null
          service_package?: string | null
          setup_fee?: number | null
          stripe_customer_id?: string | null
          stripe_payment_method_id?: string | null
          updated_at?: string
          wire_reference?: string | null
        }
        Update: {
          billing_email?: string | null
          billing_owner_user_id?: string | null
          billing_status?: string
          card_brand?: string | null
          card_last4?: string | null
          card_saved_at?: string | null
          client_id?: string
          company_id?: string | null
          contact_id?: string | null
          contract_term?: string | null
          created_at?: string
          deal_id?: string | null
          default_currency?: string | null
          id?: string
          internal_payment_notes?: string | null
          monthly_fee?: number | null
          payment_method?: string | null
          payment_receipt_url?: string | null
          proposal_id?: string | null
          service_package?: string | null
          setup_fee?: number | null
          stripe_customer_id?: string | null
          stripe_payment_method_id?: string | null
          updated_at?: string
          wire_reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "billing_accounts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "billing_accounts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "crm_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "billing_accounts_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "billing_accounts_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "crm_deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "billing_accounts_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_events: {
        Row: {
          client_id: string
          created_at: string
          created_by: string | null
          event_note: string | null
          event_type: string
          id: string
          related_id: string | null
          related_type: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          created_by?: string | null
          event_note?: string | null
          event_type: string
          id?: string
          related_id?: string | null
          related_type?: string | null
        }
        Update: {
          client_id?: string
          created_at?: string
          created_by?: string | null
          event_note?: string | null
          event_type?: string
          id?: string
          related_id?: string | null
          related_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "billing_events_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_links: {
        Row: {
          active: boolean
          calendar_id: string | null
          client_id: string
          created_at: string
          id: string
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          calendar_id?: string | null
          client_id: string
          created_at?: string
          id?: string
          slug: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          calendar_id?: string | null
          client_id?: string
          created_at?: string
          id?: string
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_links_calendar_id_fkey"
            columns: ["calendar_id"]
            isOneToOne: false
            referencedRelation: "calendars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_links_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_access: {
        Row: {
          access_role: string
          calendar_id: string
          client_id: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_role?: string
          calendar_id: string
          client_id: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          access_role?: string
          calendar_id?: string
          client_id?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_access_calendar_id_fkey"
            columns: ["calendar_id"]
            isOneToOne: false
            referencedRelation: "calendars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_access_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_appointment_types: {
        Row: {
          buffer_after: number
          buffer_before: number
          calendar_id: string
          client_id: string | null
          confirmation_message: string | null
          created_at: string
          description: string | null
          duration_minutes: number
          id: string
          is_active: boolean
          location_type: string
          meeting_link_type: string | null
          name: string
          reminders_enabled: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          buffer_after?: number
          buffer_before?: number
          calendar_id: string
          client_id?: string | null
          confirmation_message?: string | null
          created_at?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          is_active?: boolean
          location_type?: string
          meeting_link_type?: string | null
          name: string
          reminders_enabled?: boolean
          updated_at?: string
        }
        Update: {
          buffer_after?: number
          buffer_before?: number
          calendar_id?: string
          client_id?: string | null
          confirmation_message?: string | null
          created_at?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          is_active?: boolean
          location_type?: string
          meeting_link_type?: string | null
          name?: string
          reminders_enabled?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_appointment_types_calendar_id_fkey"
            columns: ["calendar_id"]
            isOneToOne: false
            referencedRelation: "calendars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_appointment_types_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_availability: {
        Row: {
          calendar_id: string
          client_id: string | null
          created_at: string
          day_of_week: number
          end_time: string
          id: string
          is_active: boolean
          slot_interval_minutes: number
          start_time: string
          timezone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          calendar_id: string
          client_id?: string | null
          created_at?: string
          day_of_week: number
          end_time?: string
          id?: string
          is_active?: boolean
          slot_interval_minutes?: number
          start_time?: string
          timezone?: string | null
          updated_at?: string
        }
        Update: {
          calendar_id?: string
          client_id?: string | null
          created_at?: string
          day_of_week?: number
          end_time?: string
          id?: string
          is_active?: boolean
          slot_interval_minutes?: number
          start_time?: string
          timezone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_availability_calendar_id_fkey"
            columns: ["calendar_id"]
            isOneToOne: false
            referencedRelation: "calendars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_availability_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_blackout_dates: {
        Row: {
          calendar_id: string
          client_id: string
          created_at: string
          end_datetime: string
          id: string
          reason: string | null
          start_datetime: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          calendar_id: string
          client_id: string
          created_at?: string
          end_datetime: string
          id?: string
          reason?: string | null
          start_datetime: string
          updated_at?: string
        }
        Update: {
          calendar_id?: string
          client_id?: string
          created_at?: string
          end_datetime?: string
          id?: string
          reason?: string | null
          start_datetime?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_blackout_dates_calendar_id_fkey"
            columns: ["calendar_id"]
            isOneToOne: false
            referencedRelation: "calendars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_blackout_dates_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_booking_links: {
        Row: {
          calendar_id: string
          client_id: string
          created_at: string
          id: string
          is_active: boolean
          is_public: boolean
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          calendar_id: string
          client_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_public?: boolean
          slug: string
          updated_at?: string
        }
        Update: {
          calendar_id?: string
          client_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_public?: boolean
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_booking_links_calendar_id_fkey"
            columns: ["calendar_id"]
            isOneToOne: false
            referencedRelation: "calendars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_booking_links_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_busy: {
        Row: {
          ends_at: string
          id: number
          source: string
          starts_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ends_at: string
          id?: number
          source?: string
          starts_at: string
          user_id: string
        }
        Update: {
          ends_at?: string
          id?: number
          source?: string
          starts_at?: string
          user_id?: string
        }
        Relationships: []
      }
      calendar_connections: {
        Row: {
          access_expires_at: string | null
          access_token: string | null
          account_email: string | null
          created_at: string
          id: string
          last_error: string | null
          last_sync_at: string | null
          provider: string
          refresh_token: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_expires_at?: string | null
          access_token?: string | null
          account_email?: string | null
          created_at?: string
          id?: string
          last_error?: string | null
          last_sync_at?: string | null
          provider: string
          refresh_token: string
          status?: string
          user_id: string
        }
        Update: {
          access_expires_at?: string | null
          access_token?: string | null
          account_email?: string | null
          created_at?: string
          id?: string
          last_error?: string | null
          last_sync_at?: string | null
          provider?: string
          refresh_token?: string
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      calendar_event_pushes: {
        Row: {
          event_id: string
          external_id: string | null
          provider: string
          pushed_hash: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          external_id?: string | null
          provider: string
          pushed_hash?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          event_id?: string
          external_id?: string | null
          provider?: string
          pushed_hash?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      calendar_events: {
        Row: {
          assigned_user: string | null
          booking_link: string | null
          booking_source: string | null
          calendar_id: string | null
          calendar_status: string
          cancellation_reason: string | null
          client_id: string | null
          company_id: string | null
          company_name: string | null
          contact_email: string | null
          contact_id: string | null
          contact_name: string | null
          contact_phone: string | null
          created_at: string
          description: string | null
          end_time: string
          event_type_id: string | null
          id: string
          intake_answers: Json | null
          location: string | null
          notes: string | null
          original_start_time: string | null
          recurrence_end_date: string | null
          recurrence_frequency: string | null
          recurrence_series_id: string | null
          reminder_status: string | null
          reschedule_reason: string | null
          start_time: string
          timezone: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_user?: string | null
          booking_link?: string | null
          booking_source?: string | null
          calendar_id?: string | null
          calendar_status?: string
          cancellation_reason?: string | null
          client_id?: string | null
          company_id?: string | null
          company_name?: string | null
          contact_email?: string | null
          contact_id?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          description?: string | null
          end_time: string
          event_type_id?: string | null
          id?: string
          intake_answers?: Json | null
          location?: string | null
          notes?: string | null
          original_start_time?: string | null
          recurrence_end_date?: string | null
          recurrence_frequency?: string | null
          recurrence_series_id?: string | null
          reminder_status?: string | null
          reschedule_reason?: string | null
          start_time: string
          timezone?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          assigned_user?: string | null
          booking_link?: string | null
          booking_source?: string | null
          calendar_id?: string | null
          calendar_status?: string
          cancellation_reason?: string | null
          client_id?: string | null
          company_id?: string | null
          company_name?: string | null
          contact_email?: string | null
          contact_id?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          description?: string | null
          end_time?: string
          event_type_id?: string | null
          id?: string
          intake_answers?: Json | null
          location?: string | null
          notes?: string | null
          original_start_time?: string | null
          recurrence_end_date?: string | null
          recurrence_frequency?: string | null
          recurrence_series_id?: string | null
          reminder_status?: string | null
          reschedule_reason?: string | null
          start_time?: string
          timezone?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_events_calendar_id_fkey"
            columns: ["calendar_id"]
            isOneToOne: false
            referencedRelation: "calendars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_events_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "crm_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_events_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_integrations: {
        Row: {
          account_email: string | null
          client_id: string
          connected_at: string | null
          connected_by: string | null
          connection_status: string
          created_at: string
          id: string
          last_synced_at: string | null
          provider_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_email?: string | null
          client_id: string
          connected_at?: string | null
          connected_by?: string | null
          connection_status?: string
          created_at?: string
          id?: string
          last_synced_at?: string | null
          provider_name: string
          updated_at?: string
        }
        Update: {
          account_email?: string | null
          client_id?: string
          connected_at?: string | null
          connected_by?: string | null
          connection_status?: string
          created_at?: string
          id?: string
          last_synced_at?: string | null
          provider_name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_integrations_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_links: {
        Row: {
          busy_count: number
          busy_error: string | null
          busy_synced_at: string | null
          busy_url: string | null
          feed_token_hash: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          busy_count?: number
          busy_error?: string | null
          busy_synced_at?: string | null
          busy_url?: string | null
          feed_token_hash?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          busy_count?: number
          busy_error?: string | null
          busy_synced_at?: string | null
          busy_url?: string | null
          feed_token_hash?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      calendar_oauth_states: {
        Row: {
          created_at: string
          provider: string
          return_to: string | null
          state_hash: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          provider: string
          return_to?: string | null
          state_hash: string
          user_id: string
        }
        Update: {
          created_at?: string
          provider?: string
          return_to?: string | null
          state_hash?: string
          user_id?: string
        }
        Relationships: []
      }
      calendar_reminder_rules: {
        Row: {
          calendar_id: string
          channel: string
          client_id: string
          created_at: string
          id: string
          is_active: boolean
          offset_minutes: number
          reminder_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          calendar_id: string
          channel?: string
          client_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          offset_minutes?: number
          reminder_type?: string
          updated_at?: string
        }
        Update: {
          calendar_id?: string
          channel?: string
          client_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          offset_minutes?: number
          reminder_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_reminder_rules_calendar_id_fkey"
            columns: ["calendar_id"]
            isOneToOne: false
            referencedRelation: "calendars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_reminder_rules_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_sync_settings: {
        Row: {
          calendar_id: string
          client_id: string
          created_at: string
          id: string
          push_bookings_to_external: boolean
          sync_cancellations: boolean
          sync_reschedules: boolean
          updated_at: string
          use_external_availability: boolean
          workspace_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          calendar_id: string
          client_id: string
          created_at?: string
          id?: string
          push_bookings_to_external?: boolean
          sync_cancellations?: boolean
          sync_reschedules?: boolean
          updated_at?: string
          use_external_availability?: boolean
          workspace_user_id?: string | null
        }
        Update: {
          calendar_id?: string
          client_id?: string
          created_at?: string
          id?: string
          push_bookings_to_external?: boolean
          sync_cancellations?: boolean
          sync_reschedules?: boolean
          updated_at?: string
          use_external_availability?: boolean
          workspace_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "calendar_sync_settings_calendar_id_fkey"
            columns: ["calendar_id"]
            isOneToOne: false
            referencedRelation: "calendars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_sync_settings_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_sync_settings_workspace_user_id_fkey"
            columns: ["workspace_user_id"]
            isOneToOne: false
            referencedRelation: "workspace_users"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_user_access: {
        Row: {
          calendar_id: string
          can_be_booked: boolean
          can_edit: boolean
          can_view: boolean
          client_id: string
          created_at: string
          id: string
          receives_notifications: boolean
          workspace_user_id: string
        }
        ComputedFields: never
        Insert: {
          calendar_id: string
          can_be_booked?: boolean
          can_edit?: boolean
          can_view?: boolean
          client_id: string
          created_at?: string
          id?: string
          receives_notifications?: boolean
          workspace_user_id: string
        }
        Update: {
          calendar_id?: string
          can_be_booked?: boolean
          can_edit?: boolean
          can_view?: boolean
          client_id?: string
          created_at?: string
          id?: string
          receives_notifications?: boolean
          workspace_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_user_access_calendar_id_fkey"
            columns: ["calendar_id"]
            isOneToOne: false
            referencedRelation: "calendars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_user_access_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_user_access_workspace_user_id_fkey"
            columns: ["workspace_user_id"]
            isOneToOne: false
            referencedRelation: "workspace_users"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_users: {
        Row: {
          calendar_id: string
          client_id: string
          created_at: string
          id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          calendar_id: string
          client_id: string
          created_at?: string
          id?: string
          role?: string
          user_id: string
        }
        Update: {
          calendar_id?: string
          client_id?: string
          created_at?: string
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_users_calendar_id_fkey"
            columns: ["calendar_id"]
            isOneToOne: false
            referencedRelation: "calendars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_users_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      calendars: {
        Row: {
          calendar_name: string
          calendar_type: string
          client_id: string | null
          color: string | null
          created_at: string
          default_location: string | null
          description: string | null
          id: string
          is_active: boolean
          min_notice_minutes: number
          owner_user_id: string | null
          status: string
          timezone: string | null
          updated_at: string
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          calendar_name: string
          calendar_type?: string
          client_id?: string | null
          color?: string | null
          created_at?: string
          default_location?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          min_notice_minutes?: number
          owner_user_id?: string | null
          status?: string
          timezone?: string | null
          updated_at?: string
          worker_id?: string | null
        }
        Update: {
          calendar_name?: string
          calendar_type?: string
          client_id?: string | null
          color?: string | null
          created_at?: string
          default_location?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          min_notice_minutes?: number
          owner_user_id?: string | null
          status?: string
          timezone?: string | null
          updated_at?: string
          worker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "calendars_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendars_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      channel_tracking_numbers: {
        Row: {
          active: boolean
          channel: string
          client_id: string
          created_at: string
          forwards_to: string
          id: string
          label: string
          twilio_number: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          channel: string
          client_id: string
          created_at?: string
          forwards_to: string
          id?: string
          label: string
          twilio_number: string
        }
        Update: {
          active?: boolean
          channel?: string
          client_id?: string
          created_at?: string
          forwards_to?: string
          id?: string
          label?: string
          twilio_number?: string
        }
        Relationships: [
          {
            foreignKeyName: "channel_tracking_numbers_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          client_id: string
          created_at: string
          id: string
          is_read: boolean
          message: string
          sender_id: string | null
          sender_name: string | null
          thread_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          is_read?: boolean
          message: string
          sender_id?: string | null
          sender_name?: string | null
          thread_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          is_read?: boolean
          message?: string
          sender_id?: string | null
          sender_name?: string | null
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_participants: {
        Row: {
          client_id: string
          id: string
          joined_at: string
          thread_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          id?: string
          joined_at?: string
          thread_id: string
          user_id: string
        }
        Update: {
          client_id?: string
          id?: string
          joined_at?: string
          thread_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_participants_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_participants_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_threads: {
        Row: {
          client_id: string
          created_at: string
          created_by: string | null
          id: string
          linked_id: string | null
          linked_type: string | null
          thread_name: string | null
          thread_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          linked_id?: string | null
          linked_type?: string | null
          thread_name?: string | null
          thread_type?: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          linked_id?: string | null
          linked_type?: string | null
          thread_name?: string | null
          thread_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_threads_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_agreement_templates: {
        Row: {
          client_id: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          merge_fields: NonNullable<Json>
          template_body: string
          template_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          merge_fields?: NonNullable<Json>
          template_body: string
          template_name?: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          merge_fields?: NonNullable<Json>
          template_body?: string
          template_name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_agreement_templates_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_agreements: {
        Row: {
          agreement_status: string
          agreement_title: string
          agreement_type: string
          agreement_url: string | null
          client_id: string
          created_at: string
          deal_id: string | null
          declined_at: string | null
          id: string
          internal_notes: string | null
          proposal_id: string | null
          sent_at: string | null
          signed_at: string | null
          signer_email: string | null
          signer_name: string | null
          updated_at: string
          viewed_at: string | null
        }
        ComputedFields: never
        Insert: {
          agreement_status?: string
          agreement_title?: string
          agreement_type?: string
          agreement_url?: string | null
          client_id: string
          created_at?: string
          deal_id?: string | null
          declined_at?: string | null
          id?: string
          internal_notes?: string | null
          proposal_id?: string | null
          sent_at?: string | null
          signed_at?: string | null
          signer_email?: string | null
          signer_name?: string | null
          updated_at?: string
          viewed_at?: string | null
        }
        Update: {
          agreement_status?: string
          agreement_title?: string
          agreement_type?: string
          agreement_url?: string | null
          client_id?: string
          created_at?: string
          deal_id?: string | null
          declined_at?: string | null
          id?: string
          internal_notes?: string | null
          proposal_id?: string | null
          sent_at?: string | null
          signed_at?: string | null
          signer_email?: string | null
          signer_name?: string | null
          updated_at?: string
          viewed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_agreements_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_agreements_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "crm_deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_agreements_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      client_branding: {
        Row: {
          accent_color: string | null
          app_display_name: string | null
          app_domain: string | null
          app_icon_url: string | null
          avatar_logo_url: string | null
          calendar_bullets: string | null
          calendar_confirmation_message: string | null
          calendar_credentials: string | null
          calendar_headshot_url: string | null
          calendar_logo_url: string | null
          calendar_primary_color: string | null
          calendar_subtitle: string | null
          calendar_title: string | null
          client_id: string | null
          company_name: string | null
          created_at: string
          dashboard_logo_url: string | null
          dashboard_title: string | null
          display_name: string | null
          favicon_url: string | null
          filing_readiness_title: string | null
          finance_dashboard_title: string | null
          id: string
          login_branding_text: string | null
          logo_url: string | null
          payroll_header_title: string | null
          primary_color: string | null
          pwa_icon_url: string | null
          report_header_title: string | null
          report_logo_url: string | null
          report_subtitle: string | null
          secondary_color: string | null
          sidebar_logo_url: string | null
          splash_logo_url: string | null
          tagline: string | null
          tax_dashboard_subtitle: string | null
          tax_document_vault_title: string | null
          tax_module_title: string | null
          tax_reminder_header_text: string | null
          tax_report_header_title: string | null
          updated_at: string
          updated_by: string | null
          welcome_message: string | null
          workspace_header_name: string | null
        }
        ComputedFields: never
        Insert: {
          accent_color?: string | null
          app_display_name?: string | null
          app_domain?: string | null
          app_icon_url?: string | null
          avatar_logo_url?: string | null
          calendar_bullets?: string | null
          calendar_confirmation_message?: string | null
          calendar_credentials?: string | null
          calendar_headshot_url?: string | null
          calendar_logo_url?: string | null
          calendar_primary_color?: string | null
          calendar_subtitle?: string | null
          calendar_title?: string | null
          client_id?: string | null
          company_name?: string | null
          created_at?: string
          dashboard_logo_url?: string | null
          dashboard_title?: string | null
          display_name?: string | null
          favicon_url?: string | null
          filing_readiness_title?: string | null
          finance_dashboard_title?: string | null
          id?: string
          login_branding_text?: string | null
          logo_url?: string | null
          payroll_header_title?: string | null
          primary_color?: string | null
          pwa_icon_url?: string | null
          report_header_title?: string | null
          report_logo_url?: string | null
          report_subtitle?: string | null
          secondary_color?: string | null
          sidebar_logo_url?: string | null
          splash_logo_url?: string | null
          tagline?: string | null
          tax_dashboard_subtitle?: string | null
          tax_document_vault_title?: string | null
          tax_module_title?: string | null
          tax_reminder_header_text?: string | null
          tax_report_header_title?: string | null
          updated_at?: string
          updated_by?: string | null
          welcome_message?: string | null
          workspace_header_name?: string | null
        }
        Update: {
          accent_color?: string | null
          app_display_name?: string | null
          app_domain?: string | null
          app_icon_url?: string | null
          avatar_logo_url?: string | null
          calendar_bullets?: string | null
          calendar_confirmation_message?: string | null
          calendar_credentials?: string | null
          calendar_headshot_url?: string | null
          calendar_logo_url?: string | null
          calendar_primary_color?: string | null
          calendar_subtitle?: string | null
          calendar_title?: string | null
          client_id?: string | null
          company_name?: string | null
          created_at?: string
          dashboard_logo_url?: string | null
          dashboard_title?: string | null
          display_name?: string | null
          favicon_url?: string | null
          filing_readiness_title?: string | null
          finance_dashboard_title?: string | null
          id?: string
          login_branding_text?: string | null
          logo_url?: string | null
          payroll_header_title?: string | null
          primary_color?: string | null
          pwa_icon_url?: string | null
          report_header_title?: string | null
          report_logo_url?: string | null
          report_subtitle?: string | null
          secondary_color?: string | null
          sidebar_logo_url?: string | null
          splash_logo_url?: string | null
          tagline?: string | null
          tax_dashboard_subtitle?: string | null
          tax_document_vault_title?: string | null
          tax_module_title?: string | null
          tax_reminder_header_text?: string | null
          tax_report_header_title?: string | null
          updated_at?: string
          updated_by?: string | null
          welcome_message?: string | null
          workspace_header_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_branding_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_call_outcomes: {
        Row: {
          client_id: string
          contact_id: string | null
          created_at: string
          id: string
          logged_at: string
          notes: string | null
          objection_category: string | null
          outcome: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          contact_id?: string | null
          created_at?: string
          id?: string
          logged_at?: string
          notes?: string | null
          objection_category?: string | null
          outcome: string
          user_id: string
        }
        Update: {
          client_id?: string
          contact_id?: string | null
          created_at?: string
          id?: string
          logged_at?: string
          notes?: string | null
          objection_category?: string | null
          outcome?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_call_outcomes_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_call_outcomes_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      client_forms: {
        Row: {
          client_id: string | null
          confirmation_message: string | null
          created_at: string
          display_order: number
          form_name: string
          form_settings: Json | null
          form_status: string
          form_type: string
          id: string
          intake_questions: Json | null
          linked_calendar_id: string | null
          notification_owner: string | null
          required_fields: Json | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          confirmation_message?: string | null
          created_at?: string
          display_order?: number
          form_name: string
          form_settings?: Json | null
          form_status?: string
          form_type?: string
          id?: string
          intake_questions?: Json | null
          linked_calendar_id?: string | null
          notification_owner?: string | null
          required_fields?: Json | null
          updated_at?: string
        }
        Update: {
          client_id?: string | null
          confirmation_message?: string | null
          created_at?: string
          display_order?: number
          form_name?: string
          form_settings?: Json | null
          form_status?: string
          form_type?: string
          id?: string
          intake_questions?: Json | null
          linked_calendar_id?: string | null
          notification_owner?: string | null
          required_fields?: Json | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_forms_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_forms_linked_calendar_id_fkey"
            columns: ["linked_calendar_id"]
            isOneToOne: false
            referencedRelation: "calendars"
            referencedColumns: ["id"]
          },
        ]
      }
      client_health_records: {
        Row: {
          adoption_score: number | null
          billing_health_score: number | null
          booking_health_score: number | null
          calculated_at: string | null
          client_id: string
          created_at: string | null
          engagement_score: number | null
          health_score_total: number | null
          id: string
          retention_health_score: number | null
          review_health_score: number | null
          support_health_score: number | null
          updated_at: string | null
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          adoption_score?: number | null
          billing_health_score?: number | null
          booking_health_score?: number | null
          calculated_at?: string | null
          client_id: string
          created_at?: string | null
          engagement_score?: number | null
          health_score_total?: number | null
          id?: string
          retention_health_score?: number | null
          review_health_score?: number | null
          support_health_score?: number | null
          updated_at?: string | null
          workspace_id?: string | null
        }
        Update: {
          adoption_score?: number | null
          billing_health_score?: number | null
          booking_health_score?: number | null
          calculated_at?: string | null
          client_id?: string
          created_at?: string | null
          engagement_score?: number | null
          health_score_total?: number | null
          id?: string
          retention_health_score?: number | null
          review_health_score?: number | null
          support_health_score?: number | null
          updated_at?: string | null
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_health_records_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_health_records_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_health_scores: {
        Row: {
          ads_score: number
          automation_score: number
          calculated_at: string
          client_id: string
          conversion_score: number
          created_at: string
          id: string
          leads_score: number
          overall_score: number
          reviews_score: number
          seo_score: number
          social_score: number
          updated_at: string
          website_score: number
        }
        ComputedFields: never
        Insert: {
          ads_score?: number
          automation_score?: number
          calculated_at?: string
          client_id: string
          conversion_score?: number
          created_at?: string
          id?: string
          leads_score?: number
          overall_score?: number
          reviews_score?: number
          seo_score?: number
          social_score?: number
          updated_at?: string
          website_score?: number
        }
        Update: {
          ads_score?: number
          automation_score?: number
          calculated_at?: string
          client_id?: string
          conversion_score?: number
          created_at?: string
          id?: string
          leads_score?: number
          overall_score?: number
          reviews_score?: number
          seo_score?: number
          social_score?: number
          updated_at?: string
          website_score?: number
        }
        Relationships: [
          {
            foreignKeyName: "client_health_scores_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_intake_tokens: {
        Row: {
          client_id: string
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          created_by?: string | null
          expires_at: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          client_id?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_intake_tokens_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_integrations: {
        Row: {
          client_id: string
          config: Json | null
          created_at: string
          id: string
          integration_name: string
          status: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          config?: Json | null
          created_at?: string
          id?: string
          integration_name: string
          status?: string | null
          updated_at?: string
        }
        Update: {
          client_id?: string
          config?: Json | null
          created_at?: string
          id?: string
          integration_name?: string
          status?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_integrations_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_legal_documents: {
        Row: {
          client_id: string
          created_at: string
          document_name: string
          document_type: string
          file_url: string
          id: string
          notes: string | null
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          document_name: string
          document_type?: string
          file_url: string
          id?: string
          notes?: string | null
          uploaded_by?: string | null
        }
        Update: {
          client_id?: string
          created_at?: string
          document_name?: string
          document_type?: string
          file_url?: string
          id?: string
          notes?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_legal_documents_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_oauth_connections: {
        Row: {
          access_token: string | null
          client_id: string
          connected_at: string
          connected_by: string | null
          id: string
          integration_type: string
          location_id: string | null
          property_url: string | null
          refresh_token: string | null
          status: string
          token_expiry: string | null
        }
        ComputedFields: never
        Insert: {
          access_token?: string | null
          client_id: string
          connected_at?: string
          connected_by?: string | null
          id?: string
          integration_type: string
          location_id?: string | null
          property_url?: string | null
          refresh_token?: string | null
          status?: string
          token_expiry?: string | null
        }
        Update: {
          access_token?: string | null
          client_id?: string
          connected_at?: string
          connected_by?: string | null
          id?: string
          integration_type?: string
          location_id?: string | null
          property_url?: string | null
          refresh_token?: string | null
          status?: string
          token_expiry?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_oauth_connections_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_payment_requests: {
        Row: {
          amount: number
          client_id: string
          created_at: string
          created_by: string | null
          currency: string
          deal_id: string | null
          due_date: string
          envelope_id: string | null
          id: string
          marked_paid_by: string | null
          method: string
          paid_at: string | null
          payer_email: string | null
          payer_name: string | null
          reminder_1d_sent_at: string | null
          reminder_7d_sent_at: string | null
          reminder_due_sent_at: string | null
          status: string
          stripe_checkout_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          client_id: string
          created_at?: string
          created_by?: string | null
          currency?: string
          deal_id?: string | null
          due_date: string
          envelope_id?: string | null
          id?: string
          marked_paid_by?: string | null
          method: string
          paid_at?: string | null
          payer_email?: string | null
          payer_name?: string | null
          reminder_1d_sent_at?: string | null
          reminder_7d_sent_at?: string | null
          reminder_due_sent_at?: string | null
          status?: string
          stripe_checkout_url?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          client_id?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          deal_id?: string | null
          due_date?: string
          envelope_id?: string | null
          id?: string
          marked_paid_by?: string | null
          method?: string
          paid_at?: string | null
          payer_email?: string | null
          payer_name?: string | null
          reminder_1d_sent_at?: string | null
          reminder_7d_sent_at?: string | null
          reminder_due_sent_at?: string | null
          status?: string
          stripe_checkout_url?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_payment_requests_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_payment_requests_envelope_id_fkey"
            columns: ["envelope_id"]
            isOneToOne: false
            referencedRelation: "document_envelopes"
            referencedColumns: ["id"]
          },
        ]
      }
      client_payment_settings: {
        Row: {
          accepts_stripe: boolean
          accepts_wire: boolean
          client_id: string
          id: string
          stripe_charges_enabled: boolean
          stripe_connect_account_id: string | null
          updated_at: string
          wire_instructions: string | null
        }
        ComputedFields: never
        Insert: {
          accepts_stripe?: boolean
          accepts_wire?: boolean
          client_id: string
          id?: string
          stripe_charges_enabled?: boolean
          stripe_connect_account_id?: string | null
          updated_at?: string
          wire_instructions?: string | null
        }
        Update: {
          accepts_stripe?: boolean
          accepts_wire?: boolean
          client_id?: string
          id?: string
          stripe_charges_enabled?: boolean
          stripe_connect_account_id?: string | null
          updated_at?: string
          wire_instructions?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_payment_settings_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_reports: {
        Row: {
          ai_summary: string | null
          client_id: string
          created_at: string
          id: string
          period_end: string
          period_start: string
          report_data: NonNullable<Json>
          report_type: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_summary?: string | null
          client_id: string
          created_at?: string
          id?: string
          period_end: string
          period_start: string
          report_data?: NonNullable<Json>
          report_type?: string
          status?: string
          updated_at?: string
        }
        Update: {
          ai_summary?: string | null
          client_id?: string
          created_at?: string
          id?: string
          period_end?: string
          period_start?: string
          report_data?: NonNullable<Json>
          report_type?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_reports_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_risk_profiles: {
        Row: {
          annual_income_range: string | null
          client_id: string
          completed_at: string | null
          contact_id: string
          created_at: string
          created_by: string | null
          existing_accounts_notes: string | null
          id: string
          net_worth_range: string | null
          primary_goals: string[]
          risk_tolerance:
            | Database["public"]["Enums"]["risk_tolerance_level"]
            | null
          time_horizon_years: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          annual_income_range?: string | null
          client_id: string
          completed_at?: string | null
          contact_id: string
          created_at?: string
          created_by?: string | null
          existing_accounts_notes?: string | null
          id?: string
          net_worth_range?: string | null
          primary_goals?: string[]
          risk_tolerance?:
            | Database["public"]["Enums"]["risk_tolerance_level"]
            | null
          time_horizon_years?: number | null
          updated_at?: string
        }
        Update: {
          annual_income_range?: string | null
          client_id?: string
          completed_at?: string | null
          contact_id?: string
          created_at?: string
          created_by?: string | null
          existing_accounts_notes?: string | null
          id?: string
          net_worth_range?: string | null
          primary_goals?: string[]
          risk_tolerance?:
            | Database["public"]["Enums"]["risk_tolerance_level"]
            | null
          time_horizon_years?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_risk_profiles_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_risk_profiles_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      client_risk_records: {
        Row: {
          client_id: string
          created_at: string | null
          description: string | null
          detected_at: string | null
          id: string
          resolved_at: string | null
          risk_type: string
          severity: string
          status: string
          title: string
          updated_at: string | null
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string | null
          description?: string | null
          detected_at?: string | null
          id?: string
          resolved_at?: string | null
          risk_type?: string
          severity?: string
          status?: string
          title: string
          updated_at?: string | null
          workspace_id?: string | null
        }
        Update: {
          client_id?: string
          created_at?: string | null
          description?: string | null
          detected_at?: string | null
          id?: string
          resolved_at?: string | null
          risk_type?: string
          severity?: string
          status?: string
          title?: string
          updated_at?: string | null
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_risk_records_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_risk_records_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_setup_items: {
        Row: {
          admin_notes: string | null
          admin_request_note: string | null
          assigned_to: string | null
          blocked_by: string | null
          blocked_reason: string | null
          category: string
          client_file_url: string | null
          client_id: string
          client_response_note: string | null
          client_submitted_at: string | null
          client_value: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string
          due_date: string | null
          id: string
          item_key: string
          item_label: string
          item_status: string
          last_reminded_at: string | null
          notes: string | null
          priority: string
          reminder_count: number
          requested_at: string | null
          returned_for_revision_at: string | null
          submitted_by_client: boolean
          target_due_date: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          admin_request_note?: string | null
          assigned_to?: string | null
          blocked_by?: string | null
          blocked_reason?: string | null
          category: string
          client_file_url?: string | null
          client_id: string
          client_response_note?: string | null
          client_submitted_at?: string | null
          client_value?: string | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          item_key: string
          item_label: string
          item_status?: string
          last_reminded_at?: string | null
          notes?: string | null
          priority?: string
          reminder_count?: number
          requested_at?: string | null
          returned_for_revision_at?: string | null
          submitted_by_client?: boolean
          target_due_date?: string | null
          updated_at?: string
        }
        Update: {
          admin_notes?: string | null
          admin_request_note?: string | null
          assigned_to?: string | null
          blocked_by?: string | null
          blocked_reason?: string | null
          category?: string
          client_file_url?: string | null
          client_id?: string
          client_response_note?: string | null
          client_submitted_at?: string | null
          client_value?: string | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          item_key?: string
          item_label?: string
          item_status?: string
          last_reminded_at?: string | null
          notes?: string | null
          priority?: string
          reminder_count?: number
          requested_at?: string | null
          returned_for_revision_at?: string | null
          submitted_by_client?: boolean
          target_due_date?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_setup_items_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_signal_snapshots: {
        Row: {
          client_id: string
          computed_at: string
          created_at: string
          id: string
          industry: string | null
          signals: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          computed_at?: string
          created_at?: string
          id?: string
          industry?: string | null
          signals?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          client_id?: string
          computed_at?: string
          created_at?: string
          id?: string
          industry?: string | null
          signals?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_signal_snapshots_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_success_milestones: {
        Row: {
          assigned_user_id: string | null
          client_id: string
          completed_at: string | null
          created_at: string | null
          due_date: string | null
          id: string
          milestone_key: string
          milestone_name: string
          milestone_status: string
          updated_at: string | null
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_user_id?: string | null
          client_id: string
          completed_at?: string | null
          created_at?: string | null
          due_date?: string | null
          id?: string
          milestone_key: string
          milestone_name: string
          milestone_status?: string
          updated_at?: string | null
          workspace_id?: string | null
        }
        Update: {
          assigned_user_id?: string | null
          client_id?: string
          completed_at?: string | null
          created_at?: string | null
          due_date?: string | null
          id?: string
          milestone_key?: string
          milestone_name?: string
          milestone_status?: string
          updated_at?: string | null
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_success_milestones_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_success_milestones_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_text_messages: {
        Row: {
          client_id: string
          contact_id: string | null
          created_at: string
          direction: Database["public"]["Enums"]["text_message_direction"]
          error_note: string | null
          id: string
          message_body: string
          phone_number: string
          send_status: string
          sent_at: string
          sent_by_user_id: string | null
          twilio_message_sid: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          contact_id?: string | null
          created_at?: string
          direction: Database["public"]["Enums"]["text_message_direction"]
          error_note?: string | null
          id?: string
          message_body: string
          phone_number: string
          send_status?: string
          sent_at?: string
          sent_by_user_id?: string | null
          twilio_message_sid?: string | null
        }
        Update: {
          client_id?: string
          contact_id?: string | null
          created_at?: string
          direction?: Database["public"]["Enums"]["text_message_direction"]
          error_note?: string | null
          id?: string
          message_body?: string
          phone_number?: string
          send_status?: string
          sent_at?: string
          sent_by_user_id?: string | null
          twilio_message_sid?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_text_messages_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      client_training_sop: {
        Row: {
          bdr_training_enabled: boolean
          client_id: string
          company_intro: string
          core_offer: string
          created_at: string
          is_demo_shell: boolean
          sales_process: string
          scripts: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          bdr_training_enabled?: boolean
          client_id: string
          company_intro?: string
          core_offer?: string
          created_at?: string
          is_demo_shell?: boolean
          sales_process?: string
          scripts?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          bdr_training_enabled?: boolean
          client_id?: string
          company_intro?: string
          core_offer?: string
          created_at?: string
          is_demo_shell?: boolean
          sales_process?: string
          scripts?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_training_sop_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_vault_items: {
        Row: {
          assigned_to: string | null
          body: string | null
          client_id: string
          created_at: string
          created_by: string | null
          done_at: string | null
          due_on: string | null
          event_id: string | null
          file_name: string | null
          file_path: string | null
          id: string
          kind: string
          mime_type: string | null
          size_bytes: number | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          body?: string | null
          client_id: string
          created_at?: string
          created_by?: string | null
          done_at?: string | null
          due_on?: string | null
          event_id?: string | null
          file_name?: string | null
          file_path?: string | null
          id?: string
          kind: string
          mime_type?: string | null
          size_bytes?: number | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          body?: string | null
          client_id?: string
          created_at?: string
          created_by?: string | null
          done_at?: string | null
          due_on?: string | null
          event_id?: string | null
          file_name?: string | null
          file_path?: string | null
          id?: string
          kind?: string
          mime_type?: string | null
          size_bytes?: number | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_vault_items_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_vault_items_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "bdr_calendar_events"
            referencedColumns: ["id"]
          },
        ]
      }
      client_websites: {
        Row: {
          build_status: string
          client_id: string
          created_at: string
          custom_domain: string | null
          domain_checklist: NonNullable<Json>
          domain_status: string
          external_url: string | null
          id: string
          last_updated_at: string | null
          lovable_project_url: string | null
          notes: string | null
          published_url: string | null
          site_type: string
          snippet_installed: boolean
          snippet_status: string
          template_version: string | null
          updated_at: string
          website_brief: string | null
          website_build_url: string | null
        }
        ComputedFields: never
        Insert: {
          build_status?: string
          client_id: string
          created_at?: string
          custom_domain?: string | null
          domain_checklist?: NonNullable<Json>
          domain_status?: string
          external_url?: string | null
          id?: string
          last_updated_at?: string | null
          lovable_project_url?: string | null
          notes?: string | null
          published_url?: string | null
          site_type?: string
          snippet_installed?: boolean
          snippet_status?: string
          template_version?: string | null
          updated_at?: string
          website_brief?: string | null
          website_build_url?: string | null
        }
        Update: {
          build_status?: string
          client_id?: string
          created_at?: string
          custom_domain?: string | null
          domain_checklist?: NonNullable<Json>
          domain_status?: string
          external_url?: string | null
          id?: string
          last_updated_at?: string | null
          lovable_project_url?: string | null
          notes?: string | null
          published_url?: string | null
          site_type?: string
          snippet_installed?: boolean
          snippet_status?: string
          template_version?: string | null
          updated_at?: string
          website_brief?: string | null
          website_build_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_websites_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          active_steps: number[]
          agreement_status: string
          allow_sms: boolean
          avg_deal_value: number | null
          billing_paused_at: string | null
          billing_paused_reason: string | null
          business_name: string
          business_type: string | null
          created_at: string
          crm_mode: string
          email_delivery_status: string | null
          firm_type: string | null
          former_client_at: string | null
          former_client_reason: string | null
          has_compliance_requirements: boolean
          has_sales_team: boolean
          id: string
          implementation_status: string
          industry: string | null
          invite_status: string | null
          is_demo: boolean
          last_handoff_sent_at: string | null
          legal_business_name: string | null
          nl_owner_id: string | null
          nl_poc_id: string | null
          notes: string | null
          notification_channel: string
          notification_fallback_channel: string
          onboarding_stage: string
          owner_email: string | null
          owner_name: string | null
          owner_phone: string | null
          payment_status: string
          portal_access_enabled: boolean
          portal_invite_status: string
          portal_last_invited_at: string | null
          portal_last_login_at: string | null
          post_ideas_on: boolean
          preferred_contact_method: string | null
          primary_location: string | null
          proposal_status: string
          provisional_profile: string | null
          revenue_target: number | null
          revenue_webhook_token: string
          sales_demo: boolean
          secondary_contact_email: string | null
          secondary_contact_name: string | null
          secondary_contact_phone: string | null
          service_package: string | null
          sms_consent: boolean | null
          sms_delivery_status: string | null
          source_appointment_id: string | null
          status: string
          stripe_customer_id: string | null
          stripe_payment_method_id: string | null
          stripe_status: string | null
          stripe_subscription_id: string | null
          timezone: string | null
          updated_at: string
          website_url: string | null
          workspace_access_url: string | null
          workspace_slug: string
          zoom_enabled_default: boolean | null
        }
        ComputedFields: never
        Insert: {
          active_steps?: number[]
          agreement_status?: string
          allow_sms?: boolean
          avg_deal_value?: number | null
          billing_paused_at?: string | null
          billing_paused_reason?: string | null
          business_name: string
          business_type?: string | null
          created_at?: string
          crm_mode?: string
          email_delivery_status?: string | null
          firm_type?: string | null
          former_client_at?: string | null
          former_client_reason?: string | null
          has_compliance_requirements?: boolean
          has_sales_team?: boolean
          id?: string
          implementation_status?: string
          industry?: string | null
          invite_status?: string | null
          is_demo?: boolean
          last_handoff_sent_at?: string | null
          legal_business_name?: string | null
          nl_owner_id?: string | null
          nl_poc_id?: string | null
          notes?: string | null
          notification_channel?: string
          notification_fallback_channel?: string
          onboarding_stage?: string
          owner_email?: string | null
          owner_name?: string | null
          owner_phone?: string | null
          payment_status?: string
          portal_access_enabled?: boolean
          portal_invite_status?: string
          portal_last_invited_at?: string | null
          portal_last_login_at?: string | null
          post_ideas_on?: boolean
          preferred_contact_method?: string | null
          primary_location?: string | null
          proposal_status?: string
          provisional_profile?: string | null
          revenue_target?: number | null
          revenue_webhook_token?: string
          sales_demo?: boolean
          secondary_contact_email?: string | null
          secondary_contact_name?: string | null
          secondary_contact_phone?: string | null
          service_package?: string | null
          sms_consent?: boolean | null
          sms_delivery_status?: string | null
          source_appointment_id?: string | null
          status?: string
          stripe_customer_id?: string | null
          stripe_payment_method_id?: string | null
          stripe_status?: string | null
          stripe_subscription_id?: string | null
          timezone?: string | null
          updated_at?: string
          website_url?: string | null
          workspace_access_url?: string | null
          workspace_slug: string
          zoom_enabled_default?: boolean | null
        }
        Update: {
          active_steps?: number[]
          agreement_status?: string
          allow_sms?: boolean
          avg_deal_value?: number | null
          billing_paused_at?: string | null
          billing_paused_reason?: string | null
          business_name?: string
          business_type?: string | null
          created_at?: string
          crm_mode?: string
          email_delivery_status?: string | null
          firm_type?: string | null
          former_client_at?: string | null
          former_client_reason?: string | null
          has_compliance_requirements?: boolean
          has_sales_team?: boolean
          id?: string
          implementation_status?: string
          industry?: string | null
          invite_status?: string | null
          is_demo?: boolean
          last_handoff_sent_at?: string | null
          legal_business_name?: string | null
          nl_owner_id?: string | null
          nl_poc_id?: string | null
          notes?: string | null
          notification_channel?: string
          notification_fallback_channel?: string
          onboarding_stage?: string
          owner_email?: string | null
          owner_name?: string | null
          owner_phone?: string | null
          payment_status?: string
          portal_access_enabled?: boolean
          portal_invite_status?: string
          portal_last_invited_at?: string | null
          portal_last_login_at?: string | null
          post_ideas_on?: boolean
          preferred_contact_method?: string | null
          primary_location?: string | null
          proposal_status?: string
          provisional_profile?: string | null
          revenue_target?: number | null
          revenue_webhook_token?: string
          sales_demo?: boolean
          secondary_contact_email?: string | null
          secondary_contact_name?: string | null
          secondary_contact_phone?: string | null
          service_package?: string | null
          sms_consent?: boolean | null
          sms_delivery_status?: string | null
          source_appointment_id?: string | null
          status?: string
          stripe_customer_id?: string | null
          stripe_payment_method_id?: string | null
          stripe_status?: string | null
          stripe_subscription_id?: string | null
          timezone?: string | null
          updated_at?: string
          website_url?: string | null
          workspace_access_url?: string | null
          workspace_slug?: string
          zoom_enabled_default?: boolean | null
        }
        Relationships: []
      }
      close_prep_links: {
        Row: {
          created_at: string
          deal_id: string | null
          id: string
          lead_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deal_id?: string | null
          id?: string
          lead_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          deal_id?: string | null
          id?: string
          lead_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "close_prep_links_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "crm_deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "close_prep_links_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "nl_bdr_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      commission_records: {
        Row: {
          client_id: string
          commission_earned: number
          commission_rate: number
          created_at: string
          id: string
          linked_deal_id: string | null
          payroll_line_item_id: string | null
          revenue_source_amount: number
          status: string
          updated_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          commission_earned?: number
          commission_rate?: number
          created_at?: string
          id?: string
          linked_deal_id?: string | null
          payroll_line_item_id?: string | null
          revenue_source_amount?: number
          status?: string
          updated_at?: string
          worker_id: string
        }
        Update: {
          client_id?: string
          commission_earned?: number
          commission_rate?: number
          created_at?: string
          id?: string
          linked_deal_id?: string | null
          payroll_line_item_id?: string | null
          revenue_source_amount?: number
          status?: string
          updated_at?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "commission_records_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commission_records_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      compliance_scan_log: {
        Row: {
          ai_issues: Json | null
          channel: string
          client_id: string | null
          content: string
          content_hash: string
          counts: NonNullable<Json>
          created_at: string
          hits: NonNullable<Json>
          id: string
          module: string
          regime: string
          rules_version: string
          title: string | null
          user_id: string
          verdict: string
        }
        ComputedFields: never
        Insert: {
          ai_issues?: Json | null
          channel: string
          client_id?: string | null
          content: string
          content_hash: string
          counts?: NonNullable<Json>
          created_at?: string
          hits?: NonNullable<Json>
          id?: string
          module: string
          regime: string
          rules_version: string
          title?: string | null
          user_id?: string
          verdict: string
        }
        Update: {
          ai_issues?: Json | null
          channel?: string
          client_id?: string | null
          content?: string
          content_hash?: string
          counts?: NonNullable<Json>
          created_at?: string
          hits?: NonNullable<Json>
          id?: string
          module?: string
          regime?: string
          rules_version?: string
          title?: string | null
          user_id?: string
          verdict?: string
        }
        Relationships: [
          {
            foreignKeyName: "compliance_scan_log_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_records: {
        Row: {
          auto_renew: boolean | null
          client_id: string
          contract_length_months: number | null
          contract_status: string
          created_at: string
          end_date: string | null
          enforcement_mode: string | null
          id: string
          proposal_id: string | null
          signed_at: string | null
          start_date: string | null
          subscription_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auto_renew?: boolean | null
          client_id: string
          contract_length_months?: number | null
          contract_status?: string
          created_at?: string
          end_date?: string | null
          enforcement_mode?: string | null
          id?: string
          proposal_id?: string | null
          signed_at?: string | null
          start_date?: string | null
          subscription_id?: string | null
          updated_at?: string
        }
        Update: {
          auto_renew?: boolean | null
          client_id?: string
          contract_length_months?: number | null
          contract_status?: string
          created_at?: string
          end_date?: string | null
          enforcement_mode?: string | null
          id?: string
          proposal_id?: string | null
          signed_at?: string | null
          start_date?: string | null
          subscription_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_records_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_records_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_records_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_messages: {
        Row: {
          client_id: string | null
          conversation_id: string
          created_at: string | null
          delivered_at: string | null
          delivery_status: string
          direction: string
          error_message: string | null
          failed_at: string | null
          id: string
          message_body: string
          message_channel: string
          read_at: string | null
          recipient_type: string
          sender_type: string
          sender_user_id: string | null
          sent_at: string | null
          subject: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          conversation_id: string
          created_at?: string | null
          delivered_at?: string | null
          delivery_status?: string
          direction?: string
          error_message?: string | null
          failed_at?: string | null
          id?: string
          message_body?: string
          message_channel?: string
          read_at?: string | null
          recipient_type?: string
          sender_type?: string
          sender_user_id?: string | null
          sent_at?: string | null
          subject?: string | null
          updated_at?: string | null
        }
        Update: {
          client_id?: string | null
          conversation_id?: string
          created_at?: string | null
          delivered_at?: string | null
          delivery_status?: string
          direction?: string
          error_message?: string | null
          failed_at?: string | null
          id?: string
          message_body?: string
          message_channel?: string
          read_at?: string | null
          recipient_type?: string
          sender_type?: string
          sender_user_id?: string | null
          sent_at?: string | null
          subject?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversation_messages_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          assigned_user_id: string | null
          client_id: string | null
          company_id: string | null
          contact_id: string | null
          conversation_type: string
          created_at: string | null
          deal_id: string | null
          id: string
          last_message_at: string | null
          status: string
          subject: string
          ticket_id: string | null
          updated_at: string | null
          workspace_scope_type: string
        }
        ComputedFields: never
        Insert: {
          assigned_user_id?: string | null
          client_id?: string | null
          company_id?: string | null
          contact_id?: string | null
          conversation_type?: string
          created_at?: string | null
          deal_id?: string | null
          id?: string
          last_message_at?: string | null
          status?: string
          subject?: string
          ticket_id?: string | null
          updated_at?: string | null
          workspace_scope_type?: string
        }
        Update: {
          assigned_user_id?: string | null
          client_id?: string | null
          company_id?: string | null
          contact_id?: string | null
          conversation_type?: string
          created_at?: string | null
          deal_id?: string | null
          id?: string
          last_message_at?: string | null
          status?: string
          subject?: string
          ticket_id?: string | null
          updated_at?: string | null
          workspace_scope_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "crm_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "crm_deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_activities: {
        Row: {
          activity_note: string | null
          activity_type: string
          client_id: string | null
          company_id: string | null
          contact_id: string | null
          created_at: string
          created_by: string | null
          id: string
          related_id: string | null
          related_type: string | null
        }
        ComputedFields: never
        Insert: {
          activity_note?: string | null
          activity_type: string
          client_id?: string | null
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          related_id?: string | null
          related_type?: string | null
        }
        Update: {
          activity_note?: string | null
          activity_type?: string
          client_id?: string | null
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          related_id?: string | null
          related_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "crm_activities_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_activities_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "crm_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_activities_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_companies: {
        Row: {
          address: string | null
          assigned_salesman_user_id: string | null
          city: string | null
          client_id: string | null
          company_name: string
          created_at: string
          email: string | null
          external_crm_company_id: string | null
          id: string
          industry: string | null
          notes: string | null
          owner_contact_id: string | null
          phone: string | null
          primary_contact_id: string | null
          state: string | null
          updated_at: string
          website: string | null
          zip: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          assigned_salesman_user_id?: string | null
          city?: string | null
          client_id?: string | null
          company_name: string
          created_at?: string
          email?: string | null
          external_crm_company_id?: string | null
          id?: string
          industry?: string | null
          notes?: string | null
          owner_contact_id?: string | null
          phone?: string | null
          primary_contact_id?: string | null
          state?: string | null
          updated_at?: string
          website?: string | null
          zip?: string | null
        }
        Update: {
          address?: string | null
          assigned_salesman_user_id?: string | null
          city?: string | null
          client_id?: string | null
          company_name?: string
          created_at?: string
          email?: string | null
          external_crm_company_id?: string | null
          id?: string
          industry?: string | null
          notes?: string | null
          owner_contact_id?: string | null
          phone?: string | null
          primary_contact_id?: string | null
          state?: string | null
          updated_at?: string
          website?: string | null
          zip?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "crm_companies_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_companies_owner_contact_id_fkey"
            columns: ["owner_contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_connections: {
        Row: {
          client_id: string
          config: Json | null
          connected_at: string | null
          connected_by: string | null
          connection_status: string
          created_at: string
          crm_provider_name: string
          external_workspace_id: string | null
          id: string
          last_synced_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          config?: Json | null
          connected_at?: string | null
          connected_by?: string | null
          connection_status?: string
          created_at?: string
          crm_provider_name: string
          external_workspace_id?: string | null
          id?: string
          last_synced_at?: string | null
          updated_at?: string
        }
        Update: {
          client_id?: string
          config?: Json | null
          connected_at?: string | null
          connected_by?: string | null
          connection_status?: string
          created_at?: string
          crm_provider_name?: string
          external_workspace_id?: string | null
          id?: string
          last_synced_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_connections_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_contacts: {
        Row: {
          address: string | null
          city: string | null
          client_id: string | null
          company_id: string | null
          contact_owner: string | null
          contact_status: string
          created_at: string
          customer_value: number | null
          date_of_birth: string | null
          email: string | null
          external_crm_contact_id: string | null
          first_contact_date: string | null
          full_name: string
          household_id: string | null
          id: string
          last_interaction_date: string | null
          lead_score: number | null
          lead_source: string | null
          lifetime_revenue: number | null
          milestone_alerts_fired: NonNullable<Json>
          number_of_appointments: number | null
          number_of_purchases: number | null
          phone: string | null
          pipeline_stage: string | null
          referred_by_promoter_id: string | null
          secondary_phone: string | null
          state: string | null
          tags: string[] | null
          updated_at: string
          zip: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          city?: string | null
          client_id?: string | null
          company_id?: string | null
          contact_owner?: string | null
          contact_status?: string
          created_at?: string
          customer_value?: number | null
          date_of_birth?: string | null
          email?: string | null
          external_crm_contact_id?: string | null
          first_contact_date?: string | null
          full_name: string
          household_id?: string | null
          id?: string
          last_interaction_date?: string | null
          lead_score?: number | null
          lead_source?: string | null
          lifetime_revenue?: number | null
          milestone_alerts_fired?: NonNullable<Json>
          number_of_appointments?: number | null
          number_of_purchases?: number | null
          phone?: string | null
          pipeline_stage?: string | null
          referred_by_promoter_id?: string | null
          secondary_phone?: string | null
          state?: string | null
          tags?: string[] | null
          updated_at?: string
          zip?: string | null
        }
        Update: {
          address?: string | null
          city?: string | null
          client_id?: string | null
          company_id?: string | null
          contact_owner?: string | null
          contact_status?: string
          created_at?: string
          customer_value?: number | null
          date_of_birth?: string | null
          email?: string | null
          external_crm_contact_id?: string | null
          first_contact_date?: string | null
          full_name?: string
          household_id?: string | null
          id?: string
          last_interaction_date?: string | null
          lead_score?: number | null
          lead_source?: string | null
          lifetime_revenue?: number | null
          milestone_alerts_fired?: NonNullable<Json>
          number_of_appointments?: number | null
          number_of_purchases?: number | null
          phone?: string | null
          pipeline_stage?: string | null
          referred_by_promoter_id?: string | null
          secondary_phone?: string | null
          state?: string | null
          tags?: string[] | null
          updated_at?: string
          zip?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "crm_contacts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_contacts_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_contacts_referred_by_promoter_id_fkey"
            columns: ["referred_by_promoter_id"]
            isOneToOne: false
            referencedRelation: "promoters"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_deals: {
        Row: {
          annual_amount_first: number | null
          annual_amount_renewal: number | null
          annual_anchor_date: string | null
          annual_started_at: string | null
          app_store_complimentary: boolean
          assigned_operator_user_id: string | null
          assigned_user: string | null
          avg_client_value: number | null
          billing_cadence: string
          billing_start_date: string | null
          client_id: string | null
          client_is_finra_member: boolean
          close_date: string | null
          close_prep_completed_at: string | null
          close_prep_meeting_id: string | null
          close_probability: number | null
          closer_name: string | null
          closer_user_id: string | null
          closing_notes: string | null
          commission_rate: number | null
          commission_rate_ongoing: number | null
          commission_start_at: string | null
          company_id: string | null
          contact_id: string | null
          created_at: string
          custom_pricing: boolean
          data_retention_days: number
          deal_name: string
          deal_value: number | null
          expected_close_date: string | null
          external_crm_deal_id: string | null
          fully_activated_at: string | null
          guarantee_ends_at: string | null
          guarantee_started_at: string | null
          has_guarantee: boolean
          id: string
          initial_fee: number | null
          interest_type: string | null
          last_reminder_sent_for: string | null
          lead_source: string | null
          lost_at: string | null
          lost_reason: string | null
          made_back_at: string | null
          made_back_confirmed_by: string | null
          meeting_id_latest: string | null
          next_charge_at: string | null
          notes_summary: string | null
          onboarding_meeting_id: string | null
          package: string | null
          paid_signed_at: string | null
          pay_sign_last_sent_at: string | null
          pay_sign_sent_at: string | null
          pay_sign_status: string
          payment_invoice_id: string | null
          payment_plan: boolean
          payment_plan_total: number | null
          pipeline_stage: string
          pipeline_stage_id: string | null
          plan_preview: Json | null
          price_approval_status: string
          price_approved_at: string | null
          price_approved_by: string | null
          pricing_defaults: Json | null
          pricing_model: string | null
          proposal_id_current: string | null
          provisioned_client_id: string | null
          qualification_status: string | null
          recurring_fee: number | null
          recurring_method_saved_at: string | null
          retainer_kpi: string | null
          revenue_auto_logged: boolean
          service_agreement_envelope_id: string | null
          setup_method: string | null
          status: string
          stripe_subscription_id: string | null
          terms: NonNullable<Json>
          updated_at: string
          urgency_level: string | null
          welcome_email_sent: boolean
          work_paused_at: string | null
          work_paused_reason: string | null
        }
        ComputedFields: never
        Insert: {
          annual_amount_first?: number | null
          annual_amount_renewal?: number | null
          annual_anchor_date?: string | null
          annual_started_at?: string | null
          app_store_complimentary?: boolean
          assigned_operator_user_id?: string | null
          assigned_user?: string | null
          avg_client_value?: number | null
          billing_cadence?: string
          billing_start_date?: string | null
          client_id?: string | null
          client_is_finra_member?: boolean
          close_date?: string | null
          close_prep_completed_at?: string | null
          close_prep_meeting_id?: string | null
          close_probability?: number | null
          closer_name?: string | null
          closer_user_id?: string | null
          closing_notes?: string | null
          commission_rate?: number | null
          commission_rate_ongoing?: number | null
          commission_start_at?: string | null
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          custom_pricing?: boolean
          data_retention_days?: number
          deal_name: string
          deal_value?: number | null
          expected_close_date?: string | null
          external_crm_deal_id?: string | null
          fully_activated_at?: string | null
          guarantee_ends_at?: string | null
          guarantee_started_at?: string | null
          has_guarantee?: boolean
          id?: string
          initial_fee?: number | null
          interest_type?: string | null
          last_reminder_sent_for?: string | null
          lead_source?: string | null
          lost_at?: string | null
          lost_reason?: string | null
          made_back_at?: string | null
          made_back_confirmed_by?: string | null
          meeting_id_latest?: string | null
          next_charge_at?: string | null
          notes_summary?: string | null
          onboarding_meeting_id?: string | null
          package?: string | null
          paid_signed_at?: string | null
          pay_sign_last_sent_at?: string | null
          pay_sign_sent_at?: string | null
          pay_sign_status?: string
          payment_invoice_id?: string | null
          payment_plan?: boolean
          payment_plan_total?: number | null
          pipeline_stage?: string
          pipeline_stage_id?: string | null
          plan_preview?: Json | null
          price_approval_status?: string
          price_approved_at?: string | null
          price_approved_by?: string | null
          pricing_defaults?: Json | null
          pricing_model?: string | null
          proposal_id_current?: string | null
          provisioned_client_id?: string | null
          qualification_status?: string | null
          recurring_fee?: number | null
          recurring_method_saved_at?: string | null
          retainer_kpi?: string | null
          revenue_auto_logged?: boolean
          service_agreement_envelope_id?: string | null
          setup_method?: string | null
          status?: string
          stripe_subscription_id?: string | null
          terms?: NonNullable<Json>
          updated_at?: string
          urgency_level?: string | null
          welcome_email_sent?: boolean
          work_paused_at?: string | null
          work_paused_reason?: string | null
        }
        Update: {
          annual_amount_first?: number | null
          annual_amount_renewal?: number | null
          annual_anchor_date?: string | null
          annual_started_at?: string | null
          app_store_complimentary?: boolean
          assigned_operator_user_id?: string | null
          assigned_user?: string | null
          avg_client_value?: number | null
          billing_cadence?: string
          billing_start_date?: string | null
          client_id?: string | null
          client_is_finra_member?: boolean
          close_date?: string | null
          close_prep_completed_at?: string | null
          close_prep_meeting_id?: string | null
          close_probability?: number | null
          closer_name?: string | null
          closer_user_id?: string | null
          closing_notes?: string | null
          commission_rate?: number | null
          commission_rate_ongoing?: number | null
          commission_start_at?: string | null
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          custom_pricing?: boolean
          data_retention_days?: number
          deal_name?: string
          deal_value?: number | null
          expected_close_date?: string | null
          external_crm_deal_id?: string | null
          fully_activated_at?: string | null
          guarantee_ends_at?: string | null
          guarantee_started_at?: string | null
          has_guarantee?: boolean
          id?: string
          initial_fee?: number | null
          interest_type?: string | null
          last_reminder_sent_for?: string | null
          lead_source?: string | null
          lost_at?: string | null
          lost_reason?: string | null
          made_back_at?: string | null
          made_back_confirmed_by?: string | null
          meeting_id_latest?: string | null
          next_charge_at?: string | null
          notes_summary?: string | null
          onboarding_meeting_id?: string | null
          package?: string | null
          paid_signed_at?: string | null
          pay_sign_last_sent_at?: string | null
          pay_sign_sent_at?: string | null
          pay_sign_status?: string
          payment_invoice_id?: string | null
          payment_plan?: boolean
          payment_plan_total?: number | null
          pipeline_stage?: string
          pipeline_stage_id?: string | null
          plan_preview?: Json | null
          price_approval_status?: string
          price_approved_at?: string | null
          price_approved_by?: string | null
          pricing_defaults?: Json | null
          pricing_model?: string | null
          proposal_id_current?: string | null
          provisioned_client_id?: string | null
          qualification_status?: string | null
          recurring_fee?: number | null
          recurring_method_saved_at?: string | null
          retainer_kpi?: string | null
          revenue_auto_logged?: boolean
          service_agreement_envelope_id?: string | null
          setup_method?: string | null
          status?: string
          stripe_subscription_id?: string | null
          terms?: NonNullable<Json>
          updated_at?: string
          urgency_level?: string | null
          welcome_email_sent?: boolean
          work_paused_at?: string | null
          work_paused_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "crm_deals_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_deals_close_prep_meeting_id_fkey"
            columns: ["close_prep_meeting_id"]
            isOneToOne: false
            referencedRelation: "bdr_calendar_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_deals_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "crm_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_deals_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_deals_meeting_id_latest_fkey"
            columns: ["meeting_id_latest"]
            isOneToOne: false
            referencedRelation: "sales_meetings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_deals_payment_invoice_fk"
            columns: ["payment_invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_deals_pipeline_stage_id_fkey"
            columns: ["pipeline_stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_deals_proposal_id_current_fkey"
            columns: ["proposal_id_current"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_deals_provisioned_client_id_fkey"
            columns: ["provisioned_client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_deals_service_envelope_fk"
            columns: ["service_agreement_envelope_id"]
            isOneToOne: false
            referencedRelation: "document_envelopes"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_leads: {
        Row: {
          assigned_user: string | null
          client_id: string
          company_id: string | null
          contact_id: string | null
          created_at: string
          estimated_value: number | null
          external_crm_lead_id: string | null
          id: string
          lead_status: string
          notes: string | null
          pipeline_stage_id: string | null
          source: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_user?: string | null
          client_id: string
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          estimated_value?: number | null
          external_crm_lead_id?: string | null
          id?: string
          lead_status?: string
          notes?: string | null
          pipeline_stage_id?: string | null
          source?: string | null
          updated_at?: string
        }
        Update: {
          assigned_user?: string | null
          client_id?: string
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          estimated_value?: number | null
          external_crm_lead_id?: string | null
          id?: string
          lead_status?: string
          notes?: string | null
          pipeline_stage_id?: string | null
          source?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_leads_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_leads_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "crm_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_leads_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_leads_pipeline_stage_id_fkey"
            columns: ["pipeline_stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_notes: {
        Row: {
          client_id: string
          company_id: string | null
          contact_id: string | null
          content: string
          created_at: string
          created_by: string | null
          deal_id: string | null
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          company_id?: string | null
          contact_id?: string | null
          content: string
          created_at?: string
          created_by?: string | null
          deal_id?: string | null
          id?: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          company_id?: string | null
          contact_id?: string | null
          content?: string
          created_at?: string
          created_by?: string | null
          deal_id?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_notes_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_notes_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "crm_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_notes_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_notes_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "crm_deals"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_sync_links: {
        Row: {
          client_id: string
          hash: string | null
          last_pushed_at: string | null
          local_id: string
          local_kind: string
          provider: string
          remote_id: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          hash?: string | null
          last_pushed_at?: string | null
          local_id: string
          local_kind: string
          provider: string
          remote_id?: string | null
        }
        Update: {
          client_id?: string
          hash?: string | null
          last_pushed_at?: string | null
          local_id?: string
          local_kind?: string
          provider?: string
          remote_id?: string | null
        }
        Relationships: []
      }
      crm_sync_log: {
        Row: {
          action: string
          at: string
          client_id: string
          detail: string | null
          direction: string
          id: number
          local_id: string | null
          ok: boolean
          provider: string
          remote_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          at?: string
          client_id: string
          detail?: string | null
          direction: string
          id?: number
          local_id?: string | null
          ok: boolean
          provider: string
          remote_id?: string | null
        }
        Update: {
          action?: string
          at?: string
          client_id?: string
          detail?: string | null
          direction?: string
          id?: number
          local_id?: string | null
          ok?: boolean
          provider?: string
          remote_id?: string | null
        }
        Relationships: []
      }
      crm_sync_logs: {
        Row: {
          client_id: string
          completed_at: string | null
          crm_connection_id: string | null
          error_message: string | null
          id: string
          records_processed: number | null
          started_at: string
          sync_status: string
          sync_type: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          completed_at?: string | null
          crm_connection_id?: string | null
          error_message?: string | null
          id?: string
          records_processed?: number | null
          started_at?: string
          sync_status?: string
          sync_type?: string
        }
        Update: {
          client_id?: string
          completed_at?: string | null
          crm_connection_id?: string | null
          error_message?: string | null
          id?: string
          records_processed?: number | null
          started_at?: string
          sync_status?: string
          sync_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_sync_logs_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_sync_logs_crm_connection_id_fkey"
            columns: ["crm_connection_id"]
            isOneToOne: false
            referencedRelation: "crm_connections"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_sync_queue: {
        Row: {
          client_id: string
          done_at: string | null
          event: string
          id: number
          local_id: string
          local_kind: string
          queued_at: string
          tries: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          done_at?: string | null
          event: string
          id?: number
          local_id: string
          local_kind: string
          queued_at?: string
          tries?: number
        }
        Update: {
          client_id?: string
          done_at?: string | null
          event?: string
          id?: number
          local_id?: string
          local_kind?: string
          queued_at?: string
          tries?: number
        }
        Relationships: []
      }
      crm_tasks: {
        Row: {
          assigned_user: string | null
          client_id: string | null
          company_id: string | null
          contact_id: string | null
          created_at: string
          created_by: string | null
          deal_id: string | null
          description: string | null
          due_date: string | null
          id: string
          priority: string
          proposal_id: string | null
          related_id: string | null
          related_type: string | null
          start_date: string | null
          status: string
          task_category: string | null
          title: string
          updated_at: string
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_user?: string | null
          client_id?: string | null
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          created_by?: string | null
          deal_id?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          priority?: string
          proposal_id?: string | null
          related_id?: string | null
          related_type?: string | null
          start_date?: string | null
          status?: string
          task_category?: string | null
          title: string
          updated_at?: string
          workspace_id?: string | null
        }
        Update: {
          assigned_user?: string | null
          client_id?: string | null
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          created_by?: string | null
          deal_id?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          priority?: string
          proposal_id?: string | null
          related_id?: string | null
          related_type?: string | null
          start_date?: string | null
          status?: string
          task_category?: string | null
          title?: string
          updated_at?: string
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "crm_tasks_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_tasks_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "crm_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_tasks_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_tasks_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "crm_deals"
            referencedColumns: ["id"]
          },
        ]
      }
      demo_builds: {
        Row: {
          assigned_to: string | null
          booking_link: string | null
          business_name: string
          business_type: string | null
          client_id: string | null
          created_at: string
          id: string
          logo_url: string | null
          main_service: string | null
          notes: string | null
          primary_color: string | null
          primary_goal: string | null
          primary_location: string | null
          prospect_id: string | null
          secondary_color: string | null
          social_links: Json | null
          status: string
          updated_at: string
          website: string | null
          workspace_slug: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          booking_link?: string | null
          business_name: string
          business_type?: string | null
          client_id?: string | null
          created_at?: string
          id?: string
          logo_url?: string | null
          main_service?: string | null
          notes?: string | null
          primary_color?: string | null
          primary_goal?: string | null
          primary_location?: string | null
          prospect_id?: string | null
          secondary_color?: string | null
          social_links?: Json | null
          status?: string
          updated_at?: string
          website?: string | null
          workspace_slug: string
        }
        Update: {
          assigned_to?: string | null
          booking_link?: string | null
          business_name?: string
          business_type?: string | null
          client_id?: string | null
          created_at?: string
          id?: string
          logo_url?: string | null
          main_service?: string | null
          notes?: string | null
          primary_color?: string | null
          primary_goal?: string | null
          primary_location?: string | null
          prospect_id?: string | null
          secondary_color?: string | null
          social_links?: Json | null
          status?: string
          updated_at?: string
          website?: string | null
          workspace_slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "demo_builds_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "demo_builds_prospect_id_fkey"
            columns: ["prospect_id"]
            isOneToOne: false
            referencedRelation: "prospects"
            referencedColumns: ["id"]
          },
        ]
      }
      document_envelope_items: {
        Row: {
          created_at: string
          display_order: number
          document_name: string
          document_url: string | null
          envelope_id: string
          id: string
          storage_path: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number
          document_name: string
          document_url?: string | null
          envelope_id: string
          id?: string
          storage_path?: string | null
        }
        Update: {
          created_at?: string
          display_order?: number
          document_name?: string
          document_url?: string | null
          envelope_id?: string
          id?: string
          storage_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "document_envelope_items_envelope_id_fkey"
            columns: ["envelope_id"]
            isOneToOne: false
            referencedRelation: "document_envelopes"
            referencedColumns: ["id"]
          },
        ]
      }
      document_envelope_signatures: {
        Row: {
          envelope_id: string
          id: string
          ip_address: string | null
          signature_data: string | null
          signed_at: string
          signer_email: string
          signer_name: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          envelope_id: string
          id?: string
          ip_address?: string | null
          signature_data?: string | null
          signed_at?: string
          signer_email: string
          signer_name: string
          user_agent?: string | null
        }
        Update: {
          envelope_id?: string
          id?: string
          ip_address?: string | null
          signature_data?: string | null
          signed_at?: string
          signer_email?: string
          signer_name?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "document_envelope_signatures_envelope_id_fkey"
            columns: ["envelope_id"]
            isOneToOne: false
            referencedRelation: "document_envelopes"
            referencedColumns: ["id"]
          },
        ]
      }
      document_envelopes: {
        Row: {
          attorney_reviewed: boolean
          client_id: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          envelope_type: Database["public"]["Enums"]["envelope_type"]
          id: string
          legal_review_note: string | null
          provisioned_client_id: string | null
          recipient_email: string | null
          recipient_name: string | null
          related_id: string | null
          related_type: string | null
          sent_at: string | null
          share_token: string
          status: Database["public"]["Enums"]["envelope_status"]
          terms_sha256: string | null
          terms_version: string | null
          title: string
          updated_at: string
          viewed_at: string | null
        }
        ComputedFields: never
        Insert: {
          attorney_reviewed?: boolean
          client_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          envelope_type?: Database["public"]["Enums"]["envelope_type"]
          id?: string
          legal_review_note?: string | null
          provisioned_client_id?: string | null
          recipient_email?: string | null
          recipient_name?: string | null
          related_id?: string | null
          related_type?: string | null
          sent_at?: string | null
          share_token?: string
          status?: Database["public"]["Enums"]["envelope_status"]
          terms_sha256?: string | null
          terms_version?: string | null
          title: string
          updated_at?: string
          viewed_at?: string | null
        }
        Update: {
          attorney_reviewed?: boolean
          client_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          envelope_type?: Database["public"]["Enums"]["envelope_type"]
          id?: string
          legal_review_note?: string | null
          provisioned_client_id?: string | null
          recipient_email?: string | null
          recipient_name?: string | null
          related_id?: string | null
          related_type?: string | null
          sent_at?: string | null
          share_token?: string
          status?: Database["public"]["Enums"]["envelope_status"]
          terms_sha256?: string | null
          terms_version?: string | null
          title?: string
          updated_at?: string
          viewed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "document_envelopes_provisioned_client_id_fkey"
            columns: ["provisioned_client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      email_connections: {
        Row: {
          client_id: string
          config: Json | null
          created_at: string
          display_name: string | null
          email_address: string | null
          id: string
          last_synced_at: string | null
          provider: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          config?: Json | null
          created_at?: string
          display_name?: string | null
          email_address?: string | null
          id?: string
          last_synced_at?: string | null
          provider?: string
          status?: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          config?: Json | null
          created_at?: string
          display_name?: string | null
          email_address?: string | null
          id?: string
          last_synced_at?: string | null
          provider?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_connections_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      email_delivery_records: {
        Row: {
          client_id: string | null
          company_id: string | null
          contact_id: string | null
          created_at: string
          deal_id: string | null
          delivery_channel: string | null
          delivery_status: string
          email_body_preview: string | null
          email_subject: string | null
          error_message: string | null
          failed_at: string | null
          id: string
          opened_at: string | null
          proposal_id: string | null
          recipient_email: string
          related_id: string | null
          related_type: string | null
          sender_user_id: string | null
          sent_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          deal_id?: string | null
          delivery_channel?: string | null
          delivery_status?: string
          email_body_preview?: string | null
          email_subject?: string | null
          error_message?: string | null
          failed_at?: string | null
          id?: string
          opened_at?: string | null
          proposal_id?: string | null
          recipient_email: string
          related_id?: string | null
          related_type?: string | null
          sender_user_id?: string | null
          sent_at?: string | null
          updated_at?: string
        }
        Update: {
          client_id?: string | null
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          deal_id?: string | null
          delivery_channel?: string | null
          delivery_status?: string
          email_body_preview?: string | null
          email_subject?: string | null
          error_message?: string | null
          failed_at?: string | null
          id?: string
          opened_at?: string | null
          proposal_id?: string | null
          recipient_email?: string
          related_id?: string | null
          related_type?: string | null
          sender_user_id?: string | null
          sent_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_delivery_records_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      email_messages: {
        Row: {
          body_html: string | null
          body_text: string | null
          client_id: string
          connection_id: string | null
          contact_id: string | null
          created_at: string
          direction: string
          folder: string
          from_address: string | null
          from_name: string | null
          id: string
          is_read: boolean
          is_starred: boolean
          message_id_header: string | null
          sent_at: string | null
          subject: string | null
          thread_id: string | null
          to_address: string | null
        }
        ComputedFields: never
        Insert: {
          body_html?: string | null
          body_text?: string | null
          client_id: string
          connection_id?: string | null
          contact_id?: string | null
          created_at?: string
          direction?: string
          folder?: string
          from_address?: string | null
          from_name?: string | null
          id?: string
          is_read?: boolean
          is_starred?: boolean
          message_id_header?: string | null
          sent_at?: string | null
          subject?: string | null
          thread_id?: string | null
          to_address?: string | null
        }
        Update: {
          body_html?: string | null
          body_text?: string | null
          client_id?: string
          connection_id?: string | null
          contact_id?: string | null
          created_at?: string
          direction?: string
          folder?: string
          from_address?: string | null
          from_name?: string | null
          id?: string
          is_read?: boolean
          is_starred?: boolean
          message_id_header?: string | null
          sent_at?: string | null
          subject?: string | null
          thread_id?: string | null
          to_address?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "email_messages_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_messages_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "email_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_messages_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      email_send_log: {
        Row: {
          body: string | null
          client_id: string | null
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          subject: string | null
          template_name: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          client_id?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          subject?: string | null
          template_name: string
        }
        Update: {
          body?: string | null
          client_id?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          subject?: string | null
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      employee_profiles: {
        Row: {
          avatar_url: string | null
          client_id: string | null
          commission_eligible: boolean
          created_at: string
          daily_call_target: number
          department: string | null
          email: string
          employee_role: Database["public"]["Enums"]["app_role"]
          full_name: string
          id: string
          job_title: string | null
          show_on_sales_board: boolean
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          client_id?: string | null
          commission_eligible?: boolean
          created_at?: string
          daily_call_target?: number
          department?: string | null
          email: string
          employee_role: Database["public"]["Enums"]["app_role"]
          full_name: string
          id?: string
          job_title?: string | null
          show_on_sales_board?: boolean
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          client_id?: string | null
          commission_eligible?: boolean
          created_at?: string
          daily_call_target?: number
          department?: string | null
          email?: string
          employee_role?: Database["public"]["Enums"]["app_role"]
          full_name?: string
          id?: string
          job_title?: string | null
          show_on_sales_board?: boolean
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_profiles_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      event_types: {
        Row: {
          active: boolean
          booking_link: string | null
          buffer_after: number | null
          buffer_before: number | null
          client_id: string
          color: string | null
          created_at: string
          description: string | null
          duration_minutes: number
          id: string
          intake_questions: Json | null
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          booking_link?: string | null
          buffer_after?: number | null
          buffer_before?: number | null
          client_id: string
          color?: string | null
          created_at?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          intake_questions?: Json | null
          name: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          booking_link?: string | null
          buffer_after?: number | null
          buffer_before?: number | null
          client_id?: string
          color?: string | null
          created_at?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          intake_questions?: Json | null
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_types_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      faq_records: {
        Row: {
          answer: string
          client_id: string
          created_at: string
          display_order: number
          id: string
          question: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer?: string
          client_id: string
          created_at?: string
          display_order?: number
          id?: string
          question: string
          status?: string
          updated_at?: string
        }
        Update: {
          answer?: string
          client_id?: string
          created_at?: string
          display_order?: number
          id?: string
          question?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "faq_records_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_adjustments: {
        Row: {
          amount: number
          client_id: string
          created_at: string
          created_by: string | null
          id: string
          reason: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          client_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          reason?: string | null
          type?: string
        }
        Update: {
          amount?: number
          client_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          reason?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_adjustments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_bdr_calendar_events: {
        Row: {
          all_day: boolean
          attempt_number: number | null
          attendance: string
          calendar_id: string
          client_id: string
          contact_id: string | null
          created_at: string
          description: string | null
          ends_at: string
          extra_type: string | null
          followup_number: number
          id: string
          is_external: boolean
          is_extra: boolean
          lead_id: string | null
          meeting_kind: string | null
          meeting_sequence: number | null
          metadata: NonNullable<Json>
          notes: string | null
          outcome: string | null
          recurrence_end_date: string | null
          recurrence_frequency: string | null
          recurrence_series_id: string | null
          reminder_15m_sent_at: string | null
          reminder_24h_sent_at: string | null
          reminder_3h_sent_at: string | null
          rep_alert_15m_sent_at: string | null
          reschedule_count: number
          source: string
          stage: string | null
          starts_at: string
          title: string
          updated_at: string
          user_id: string
          zoom_join_url: string | null
          zoom_meeting_id: string | null
          zoom_start_url: string | null
          zoom_transcript: string | null
          zoom_transcript_fetched_at: string | null
        }
        ComputedFields: never
        Insert: {
          all_day?: boolean
          attempt_number?: number | null
          attendance?: string
          calendar_id: string
          client_id: string
          contact_id?: string | null
          created_at?: string
          description?: string | null
          ends_at: string
          extra_type?: string | null
          followup_number?: number
          id?: string
          is_external?: boolean
          is_extra?: boolean
          lead_id?: string | null
          meeting_kind?: string | null
          meeting_sequence?: number | null
          metadata?: NonNullable<Json>
          notes?: string | null
          outcome?: string | null
          recurrence_end_date?: string | null
          recurrence_frequency?: string | null
          recurrence_series_id?: string | null
          reminder_15m_sent_at?: string | null
          reminder_24h_sent_at?: string | null
          reminder_3h_sent_at?: string | null
          rep_alert_15m_sent_at?: string | null
          reschedule_count?: number
          source?: string
          stage?: string | null
          starts_at: string
          title: string
          updated_at?: string
          user_id: string
          zoom_join_url?: string | null
          zoom_meeting_id?: string | null
          zoom_start_url?: string | null
          zoom_transcript?: string | null
          zoom_transcript_fetched_at?: string | null
        }
        Update: {
          all_day?: boolean
          attempt_number?: number | null
          attendance?: string
          calendar_id?: string
          client_id?: string
          contact_id?: string | null
          created_at?: string
          description?: string | null
          ends_at?: string
          extra_type?: string | null
          followup_number?: number
          id?: string
          is_external?: boolean
          is_extra?: boolean
          lead_id?: string | null
          meeting_kind?: string | null
          meeting_sequence?: number | null
          metadata?: NonNullable<Json>
          notes?: string | null
          outcome?: string | null
          recurrence_end_date?: string | null
          recurrence_frequency?: string | null
          recurrence_series_id?: string | null
          reminder_15m_sent_at?: string | null
          reminder_24h_sent_at?: string | null
          reminder_3h_sent_at?: string | null
          rep_alert_15m_sent_at?: string | null
          reschedule_count?: number
          source?: string
          stage?: string | null
          starts_at?: string
          title?: string
          updated_at?: string
          user_id?: string
          zoom_join_url?: string | null
          zoom_meeting_id?: string | null
          zoom_start_url?: string | null
          zoom_transcript?: string | null
          zoom_transcript_fetched_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_bdr_calendar_events_calendar_id_fkey"
            columns: ["calendar_id"]
            isOneToOne: false
            referencedRelation: "firm_bdr_calendars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_bdr_calendar_events_client_fk"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_bdr_calendars: {
        Row: {
          availability: NonNullable<Json>
          booking_active: boolean
          booking_description: string | null
          booking_form_id: string | null
          booking_slug: string | null
          booking_title: string | null
          calendar_type: string
          client_id: string
          closing_booking_active: boolean
          closing_booking_description: string | null
          closing_booking_form_id: string | null
          closing_booking_slug: string | null
          closing_booking_title: string | null
          created_at: string
          google_sync_enabled: boolean
          id: string
          is_template: boolean
          last_assigned_at: string | null
          min_notice_minutes: number
          name: string
          outlook_sync_enabled: boolean
          payment_booking_active: boolean | null
          payment_booking_description: string | null
          payment_booking_form_id: string | null
          payment_booking_slug: string | null
          payment_booking_title: string | null
          round_robin_pool: boolean
          timezone: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          availability?: NonNullable<Json>
          booking_active?: boolean
          booking_description?: string | null
          booking_form_id?: string | null
          booking_slug?: string | null
          booking_title?: string | null
          calendar_type?: string
          client_id: string
          closing_booking_active?: boolean
          closing_booking_description?: string | null
          closing_booking_form_id?: string | null
          closing_booking_slug?: string | null
          closing_booking_title?: string | null
          created_at?: string
          google_sync_enabled?: boolean
          id?: string
          is_template?: boolean
          last_assigned_at?: string | null
          min_notice_minutes?: number
          name: string
          outlook_sync_enabled?: boolean
          payment_booking_active?: boolean | null
          payment_booking_description?: string | null
          payment_booking_form_id?: string | null
          payment_booking_slug?: string | null
          payment_booking_title?: string | null
          round_robin_pool?: boolean
          timezone?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          availability?: NonNullable<Json>
          booking_active?: boolean
          booking_description?: string | null
          booking_form_id?: string | null
          booking_slug?: string | null
          booking_title?: string | null
          calendar_type?: string
          client_id?: string
          closing_booking_active?: boolean
          closing_booking_description?: string | null
          closing_booking_form_id?: string | null
          closing_booking_slug?: string | null
          closing_booking_title?: string | null
          created_at?: string
          google_sync_enabled?: boolean
          id?: string
          is_template?: boolean
          last_assigned_at?: string | null
          min_notice_minutes?: number
          name?: string
          outlook_sync_enabled?: boolean
          payment_booking_active?: boolean | null
          payment_booking_description?: string | null
          payment_booking_form_id?: string | null
          payment_booking_slug?: string | null
          payment_booking_title?: string | null
          round_robin_pool?: boolean
          timezone?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_bdr_calendars_booking_form_id_fkey"
            columns: ["booking_form_id"]
            isOneToOne: false
            referencedRelation: "client_forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_bdr_calendars_client_fk"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_bdr_call_outcomes: {
        Row: {
          bdr_user_id: string
          client_id: string
          direction: string
          id: string
          lead_id: string | null
          logged_at: string
          objection_type: string | null
          outcome: string
        }
        ComputedFields: never
        Insert: {
          bdr_user_id: string
          client_id: string
          direction?: string
          id?: string
          lead_id?: string | null
          logged_at?: string
          objection_type?: string | null
          outcome: string
        }
        Update: {
          bdr_user_id?: string
          client_id?: string
          direction?: string
          id?: string
          lead_id?: string | null
          logged_at?: string
          objection_type?: string | null
          outcome?: string
        }
        Relationships: [
          {
            foreignKeyName: "firm_bdr_call_outcomes_client_fk"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_bdr_meeting_attendees: {
        Row: {
          client_id: string
          created_at: string
          created_by: string | null
          email: string | null
          event_id: string
          id: string
          lead_id: string | null
          name: string
          optin_token: string
          phone: string | null
          sms_consent: boolean
          sms_consent_at: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          created_by?: string | null
          email?: string | null
          event_id: string
          id?: string
          lead_id?: string | null
          name: string
          optin_token?: string
          phone?: string | null
          sms_consent?: boolean
          sms_consent_at?: string | null
        }
        Update: {
          client_id?: string
          created_at?: string
          created_by?: string | null
          email?: string | null
          event_id?: string
          id?: string
          lead_id?: string | null
          name?: string
          optin_token?: string
          phone?: string | null
          sms_consent?: boolean
          sms_consent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_bdr_meeting_attendees_client_fk"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_bdr_meeting_attendees_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "firm_bdr_calendar_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_bdr_meeting_attendees_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "firm_nl_bdr_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_bdr_meeting_outcomes: {
        Row: {
          attempt_number: number
          attendance: string | null
          client_id: string
          created_at: string
          event_id: string
          followup_number: number
          id: string
          lead_id: string | null
          logged_at: string
          lost_reasons: string[]
          meeting_kind: string
          meeting_sequence: number | null
          next_event_id: string | null
          next_step: string | null
          notes: string | null
          primary_lost_reason: string | null
          rep_user_id: string
          reschedule_reason: string | null
          result: string
        }
        ComputedFields: never
        Insert: {
          attempt_number?: number
          attendance?: string | null
          client_id: string
          created_at?: string
          event_id: string
          followup_number?: number
          id?: string
          lead_id?: string | null
          logged_at?: string
          lost_reasons?: string[]
          meeting_kind: string
          meeting_sequence?: number | null
          next_event_id?: string | null
          next_step?: string | null
          notes?: string | null
          primary_lost_reason?: string | null
          rep_user_id: string
          reschedule_reason?: string | null
          result: string
        }
        Update: {
          attempt_number?: number
          attendance?: string | null
          client_id?: string
          created_at?: string
          event_id?: string
          followup_number?: number
          id?: string
          lead_id?: string | null
          logged_at?: string
          lost_reasons?: string[]
          meeting_kind?: string
          meeting_sequence?: number | null
          next_event_id?: string | null
          next_step?: string | null
          notes?: string | null
          primary_lost_reason?: string | null
          rep_user_id?: string
          reschedule_reason?: string | null
          result?: string
        }
        Relationships: [
          {
            foreignKeyName: "firm_bdr_meeting_outcomes_client_fk"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_bdr_meeting_outcomes_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "firm_bdr_calendar_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_bdr_meeting_outcomes_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "firm_nl_bdr_leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_bdr_meeting_outcomes_next_event_id_fkey"
            columns: ["next_event_id"]
            isOneToOne: false
            referencedRelation: "firm_bdr_calendar_events"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_calls: {
        Row: {
          called_at: string
          client_id: string
          household_id: string | null
          id: string
          lead_id: string | null
          notes: string | null
          objection: string | null
          outcome: string
          phone: string | null
          rep_id: string | null
        }
        ComputedFields: never
        Insert: {
          called_at?: string
          client_id: string
          household_id?: string | null
          id?: string
          lead_id?: string | null
          notes?: string | null
          objection?: string | null
          outcome: string
          phone?: string | null
          rep_id?: string | null
        }
        Update: {
          called_at?: string
          client_id?: string
          household_id?: string | null
          id?: string
          lead_id?: string | null
          notes?: string | null
          objection?: string | null
          outcome?: string
          phone?: string | null
          rep_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_calls_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_calls_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "firm_households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_calls_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "firm_lead_pool"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_change_log: {
        Row: {
          action: string
          after: Json | null
          before: Json | null
          changed_at: string
          changed_by: string | null
          client_id: string
          id: number
          internal: boolean
          row_id: string | null
          table_name: string
        }
        ComputedFields: never
        Insert: {
          action: string
          after?: Json | null
          before?: Json | null
          changed_at?: string
          changed_by?: string | null
          client_id: string
          id?: never
          internal?: boolean
          row_id?: string | null
          table_name: string
        }
        Update: {
          action?: string
          after?: Json | null
          before?: Json | null
          changed_at?: string
          changed_by?: string | null
          client_id?: string
          id?: never
          internal?: boolean
          row_id?: string | null
          table_name?: string
        }
        Relationships: []
      }
      firm_channel_profiles: {
        Row: {
          channel: string
          client_id: string
          created_at: string
          followers: number | null
          id: string
          kind: string
          last_post_at: string | null
          member_id: string | null
          name: string
          notes: string | null
          posts_per_month: number
          rating: number | null
          reviews: number | null
          status: string
          updated_at: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          channel: string
          client_id: string
          created_at?: string
          followers?: number | null
          id?: string
          kind?: string
          last_post_at?: string | null
          member_id?: string | null
          name: string
          notes?: string | null
          posts_per_month?: number
          rating?: number | null
          reviews?: number | null
          status?: string
          updated_at?: string
          url?: string | null
        }
        Update: {
          channel?: string
          client_id?: string
          created_at?: string
          followers?: number | null
          id?: string
          kind?: string
          last_post_at?: string | null
          member_id?: string | null
          name?: string
          notes?: string | null
          posts_per_month?: number
          rating?: number | null
          reviews?: number | null
          status?: string
          updated_at?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_channel_profiles_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_channel_profiles_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "firm_team_members"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_channel_spend: {
        Row: {
          amount: number
          channel: string
          client_id: string
          created_at: string
          id: string
          month: string
          notes: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          channel: string
          client_id: string
          created_at?: string
          id?: string
          month: string
          notes?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          channel?: string
          client_id?: string
          created_at?: string
          id?: string
          month?: string
          notes?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "firm_channel_spend_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_compliance_settings: {
        Row: {
          a2p_status: string | null
          archive_email: string | null
          calling_end: string
          calling_start: string
          calls_businesses_only: boolean
          client_id: string
          dialer_settings: NonNullable<Json>
          disclosures: NonNullable<Json>
          dnc_registry_checked_on: string | null
          dnc_registry_san: string | null
          firm_crd: string | null
          reply_to_email: string | null
          review_policy: string | null
          review_sites: string[]
          sender_name: string | null
          sending_domain: string | null
          sending_domain_id: string | null
          sending_domain_records: Json | null
          sending_domain_status: string | null
          sending_local: string | null
          two_step_approval: boolean
          two_step_method: string
          two_step_scope: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          a2p_status?: string | null
          archive_email?: string | null
          calling_end?: string
          calling_start?: string
          calls_businesses_only?: boolean
          client_id: string
          dialer_settings?: NonNullable<Json>
          disclosures?: NonNullable<Json>
          dnc_registry_checked_on?: string | null
          dnc_registry_san?: string | null
          firm_crd?: string | null
          reply_to_email?: string | null
          review_policy?: string | null
          review_sites?: string[]
          sender_name?: string | null
          sending_domain?: string | null
          sending_domain_id?: string | null
          sending_domain_records?: Json | null
          sending_domain_status?: string | null
          sending_local?: string | null
          two_step_approval?: boolean
          two_step_method?: string
          two_step_scope?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          a2p_status?: string | null
          archive_email?: string | null
          calling_end?: string
          calling_start?: string
          calls_businesses_only?: boolean
          client_id?: string
          dialer_settings?: NonNullable<Json>
          disclosures?: NonNullable<Json>
          dnc_registry_checked_on?: string | null
          dnc_registry_san?: string | null
          firm_crd?: string | null
          reply_to_email?: string | null
          review_policy?: string | null
          review_sites?: string[]
          sender_name?: string | null
          sending_domain?: string | null
          sending_domain_id?: string | null
          sending_domain_records?: Json | null
          sending_domain_status?: string | null
          sending_local?: string | null
          two_step_approval?: boolean
          two_step_method?: string
          two_step_scope?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_compliance_settings_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_crm_connections: {
        Row: {
          account_label: string | null
          client_id: string
          config: NonNullable<Json>
          connected_at: string
          connected_by: string | null
          last_counts: Json | null
          last_status: string | null
          last_sync_at: string | null
          provider: string
          pull: boolean
          push: boolean
          token: string
        }
        ComputedFields: never
        Insert: {
          account_label?: string | null
          client_id: string
          config?: NonNullable<Json>
          connected_at?: string
          connected_by?: string | null
          last_counts?: Json | null
          last_status?: string | null
          last_sync_at?: string | null
          provider: string
          pull?: boolean
          push?: boolean
          token: string
        }
        Update: {
          account_label?: string | null
          client_id?: string
          config?: NonNullable<Json>
          connected_at?: string
          connected_by?: string | null
          last_counts?: Json | null
          last_status?: string | null
          last_sync_at?: string | null
          provider?: string
          pull?: boolean
          push?: boolean
          token?: string
        }
        Relationships: []
      }
      firm_crm_deals: {
        Row: {
          annual_amount_first: number | null
          annual_amount_renewal: number | null
          annual_anchor_date: string | null
          annual_started_at: string | null
          app_store_complimentary: boolean
          assigned_operator_user_id: string | null
          assigned_user: string | null
          avg_client_value: number | null
          billing_cadence: string
          billing_start_date: string | null
          client_id: string
          client_is_finra_member: boolean
          close_date: string | null
          close_prep_completed_at: string | null
          close_prep_meeting_id: string | null
          close_probability: number | null
          closer_name: string | null
          closer_user_id: string | null
          closing_notes: string | null
          commission_rate: number | null
          commission_rate_ongoing: number | null
          commission_start_at: string | null
          company_id: string | null
          contact_id: string | null
          created_at: string
          custom_pricing: boolean
          data_retention_days: number
          deal_name: string
          deal_value: number | null
          expected_close_date: string | null
          external_crm_deal_id: string | null
          fully_activated_at: string | null
          guarantee_ends_at: string | null
          guarantee_started_at: string | null
          has_guarantee: boolean
          id: string
          initial_fee: number | null
          interest_type: string | null
          last_reminder_sent_for: string | null
          lead_source: string | null
          lost_at: string | null
          lost_reason: string | null
          made_back_at: string | null
          made_back_confirmed_by: string | null
          meeting_id_latest: string | null
          next_charge_at: string | null
          notes_summary: string | null
          onboarding_meeting_id: string | null
          package: string | null
          paid_signed_at: string | null
          pay_sign_last_sent_at: string | null
          pay_sign_sent_at: string | null
          pay_sign_status: string
          payment_invoice_id: string | null
          payment_plan: boolean
          payment_plan_total: number | null
          pipeline_stage: string
          pipeline_stage_id: string | null
          plan_preview: Json | null
          price_approval_status: string
          price_approved_at: string | null
          price_approved_by: string | null
          pricing_defaults: Json | null
          pricing_model: string | null
          proposal_id_current: string | null
          provisioned_client_id: string | null
          qualification_status: string | null
          recurring_fee: number | null
          recurring_method_saved_at: string | null
          retainer_kpi: string | null
          revenue_auto_logged: boolean
          service_agreement_envelope_id: string | null
          setup_method: string | null
          status: string
          stripe_subscription_id: string | null
          updated_at: string
          urgency_level: string | null
          welcome_email_sent: boolean
          work_paused_at: string | null
          work_paused_reason: string | null
        }
        ComputedFields: never
        Insert: {
          annual_amount_first?: number | null
          annual_amount_renewal?: number | null
          annual_anchor_date?: string | null
          annual_started_at?: string | null
          app_store_complimentary?: boolean
          assigned_operator_user_id?: string | null
          assigned_user?: string | null
          avg_client_value?: number | null
          billing_cadence?: string
          billing_start_date?: string | null
          client_id: string
          client_is_finra_member?: boolean
          close_date?: string | null
          close_prep_completed_at?: string | null
          close_prep_meeting_id?: string | null
          close_probability?: number | null
          closer_name?: string | null
          closer_user_id?: string | null
          closing_notes?: string | null
          commission_rate?: number | null
          commission_rate_ongoing?: number | null
          commission_start_at?: string | null
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          custom_pricing?: boolean
          data_retention_days?: number
          deal_name: string
          deal_value?: number | null
          expected_close_date?: string | null
          external_crm_deal_id?: string | null
          fully_activated_at?: string | null
          guarantee_ends_at?: string | null
          guarantee_started_at?: string | null
          has_guarantee?: boolean
          id?: string
          initial_fee?: number | null
          interest_type?: string | null
          last_reminder_sent_for?: string | null
          lead_source?: string | null
          lost_at?: string | null
          lost_reason?: string | null
          made_back_at?: string | null
          made_back_confirmed_by?: string | null
          meeting_id_latest?: string | null
          next_charge_at?: string | null
          notes_summary?: string | null
          onboarding_meeting_id?: string | null
          package?: string | null
          paid_signed_at?: string | null
          pay_sign_last_sent_at?: string | null
          pay_sign_sent_at?: string | null
          pay_sign_status?: string
          payment_invoice_id?: string | null
          payment_plan?: boolean
          payment_plan_total?: number | null
          pipeline_stage?: string
          pipeline_stage_id?: string | null
          plan_preview?: Json | null
          price_approval_status?: string
          price_approved_at?: string | null
          price_approved_by?: string | null
          pricing_defaults?: Json | null
          pricing_model?: string | null
          proposal_id_current?: string | null
          provisioned_client_id?: string | null
          qualification_status?: string | null
          recurring_fee?: number | null
          recurring_method_saved_at?: string | null
          retainer_kpi?: string | null
          revenue_auto_logged?: boolean
          service_agreement_envelope_id?: string | null
          setup_method?: string | null
          status?: string
          stripe_subscription_id?: string | null
          updated_at?: string
          urgency_level?: string | null
          welcome_email_sent?: boolean
          work_paused_at?: string | null
          work_paused_reason?: string | null
        }
        Update: {
          annual_amount_first?: number | null
          annual_amount_renewal?: number | null
          annual_anchor_date?: string | null
          annual_started_at?: string | null
          app_store_complimentary?: boolean
          assigned_operator_user_id?: string | null
          assigned_user?: string | null
          avg_client_value?: number | null
          billing_cadence?: string
          billing_start_date?: string | null
          client_id?: string
          client_is_finra_member?: boolean
          close_date?: string | null
          close_prep_completed_at?: string | null
          close_prep_meeting_id?: string | null
          close_probability?: number | null
          closer_name?: string | null
          closer_user_id?: string | null
          closing_notes?: string | null
          commission_rate?: number | null
          commission_rate_ongoing?: number | null
          commission_start_at?: string | null
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          custom_pricing?: boolean
          data_retention_days?: number
          deal_name?: string
          deal_value?: number | null
          expected_close_date?: string | null
          external_crm_deal_id?: string | null
          fully_activated_at?: string | null
          guarantee_ends_at?: string | null
          guarantee_started_at?: string | null
          has_guarantee?: boolean
          id?: string
          initial_fee?: number | null
          interest_type?: string | null
          last_reminder_sent_for?: string | null
          lead_source?: string | null
          lost_at?: string | null
          lost_reason?: string | null
          made_back_at?: string | null
          made_back_confirmed_by?: string | null
          meeting_id_latest?: string | null
          next_charge_at?: string | null
          notes_summary?: string | null
          onboarding_meeting_id?: string | null
          package?: string | null
          paid_signed_at?: string | null
          pay_sign_last_sent_at?: string | null
          pay_sign_sent_at?: string | null
          pay_sign_status?: string
          payment_invoice_id?: string | null
          payment_plan?: boolean
          payment_plan_total?: number | null
          pipeline_stage?: string
          pipeline_stage_id?: string | null
          plan_preview?: Json | null
          price_approval_status?: string
          price_approved_at?: string | null
          price_approved_by?: string | null
          pricing_defaults?: Json | null
          pricing_model?: string | null
          proposal_id_current?: string | null
          provisioned_client_id?: string | null
          qualification_status?: string | null
          recurring_fee?: number | null
          recurring_method_saved_at?: string | null
          retainer_kpi?: string | null
          revenue_auto_logged?: boolean
          service_agreement_envelope_id?: string | null
          setup_method?: string | null
          status?: string
          stripe_subscription_id?: string | null
          updated_at?: string
          urgency_level?: string | null
          welcome_email_sent?: boolean
          work_paused_at?: string | null
          work_paused_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_crm_deals_client_fk"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_crm_deals_close_prep_meeting_id_fkey"
            columns: ["close_prep_meeting_id"]
            isOneToOne: false
            referencedRelation: "firm_bdr_calendar_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_crm_deals_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "crm_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_crm_deals_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_crm_deals_meeting_id_latest_fkey"
            columns: ["meeting_id_latest"]
            isOneToOne: false
            referencedRelation: "sales_meetings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_crm_deals_payment_invoice_fk"
            columns: ["payment_invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_crm_deals_pipeline_stage_id_fkey"
            columns: ["pipeline_stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_crm_deals_proposal_id_current_fkey"
            columns: ["proposal_id_current"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_crm_deals_provisioned_client_id_fkey"
            columns: ["provisioned_client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_crm_deals_service_envelope_fk"
            columns: ["service_agreement_envelope_id"]
            isOneToOne: false
            referencedRelation: "document_envelopes"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_crm_feeds: {
        Row: {
          active: boolean
          client_id: string
          created_at: string
          created_by: string | null
          id: string
          last_counts: Json | null
          last_run_at: string | null
          last_status: string | null
          mapping: Json | null
          provider: string
          side: string | null
          url: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          client_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          last_counts?: Json | null
          last_run_at?: string | null
          last_status?: string | null
          mapping?: Json | null
          provider?: string
          side?: string | null
          url: string
        }
        Update: {
          active?: boolean
          client_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          last_counts?: Json | null
          last_run_at?: string | null
          last_status?: string | null
          mapping?: Json | null
          provider?: string
          side?: string | null
          url?: string
        }
        Relationships: []
      }
      firm_crm_imports: {
        Row: {
          client_id: string
          created_at: string
          created_by: string | null
          file_name: string | null
          id: string
          mapping: Json | null
          provider: string
          rows_imported: number
          rows_skipped: number
          rows_total: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          created_by?: string | null
          file_name?: string | null
          id?: string
          mapping?: Json | null
          provider: string
          rows_imported?: number
          rows_skipped?: number
          rows_total?: number
        }
        Update: {
          client_id?: string
          created_at?: string
          created_by?: string | null
          file_name?: string | null
          id?: string
          mapping?: Json | null
          provider?: string
          rows_imported?: number
          rows_skipped?: number
          rows_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "firm_crm_imports_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_crm_names: {
        Row: {
          client_id: string
          email: string | null
          external_id: string
          kind: string
          name: string | null
          name_key: string | null
          phone10: string | null
          provider: string
          synced_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          email?: string | null
          external_id: string
          kind: string
          name?: string | null
          name_key?: string | null
          phone10?: string | null
          provider: string
          synced_at?: string
        }
        Update: {
          client_id?: string
          email?: string | null
          external_id?: string
          kind?: string
          name?: string | null
          name_key?: string | null
          phone10?: string | null
          provider?: string
          synced_at?: string
        }
        Relationships: []
      }
      firm_crm_tasks: {
        Row: {
          assigned_user: string | null
          client_id: string
          company_id: string | null
          contact_id: string | null
          created_at: string
          created_by: string | null
          deal_id: string | null
          description: string | null
          due_date: string | null
          id: string
          priority: string
          proposal_id: string | null
          related_id: string | null
          related_type: string | null
          start_date: string | null
          status: string
          task_category: string | null
          title: string
          updated_at: string
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_user?: string | null
          client_id: string
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          created_by?: string | null
          deal_id?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          priority?: string
          proposal_id?: string | null
          related_id?: string | null
          related_type?: string | null
          start_date?: string | null
          status?: string
          task_category?: string | null
          title: string
          updated_at?: string
          workspace_id?: string | null
        }
        Update: {
          assigned_user?: string | null
          client_id?: string
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          created_by?: string | null
          deal_id?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          priority?: string
          proposal_id?: string | null
          related_id?: string | null
          related_type?: string | null
          start_date?: string | null
          status?: string
          task_category?: string | null
          title?: string
          updated_at?: string
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_crm_tasks_client_fk"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_crm_tasks_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "crm_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_crm_tasks_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_crm_tasks_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "firm_crm_deals"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_dialing_weeks: {
        Row: {
          client_id: string
          days: number[] | null
          ma_pct: number | null
          ma_revenue: number | null
          salary_revenue: number | null
          set_at: string
          set_by: string | null
          week_start: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          days?: number[] | null
          ma_pct?: number | null
          ma_revenue?: number | null
          salary_revenue?: number | null
          set_at?: string
          set_by?: string | null
          week_start: string
        }
        Update: {
          client_id?: string
          days?: number[] | null
          ma_pct?: number | null
          ma_revenue?: number | null
          salary_revenue?: number | null
          set_at?: string
          set_by?: string | null
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "firm_dialing_weeks_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_dnc: {
        Row: {
          added_by: string | null
          channel: string | null
          client_id: string
          created_at: string
          email_normalized: string | null
          id: string
          phone_normalized: string | null
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          channel?: string | null
          client_id: string
          created_at?: string
          email_normalized?: string | null
          id?: string
          phone_normalized?: string | null
          reason?: string | null
        }
        Update: {
          added_by?: string | null
          channel?: string | null
          client_id?: string
          created_at?: string
          email_normalized?: string | null
          id?: string
          phone_normalized?: string | null
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_dnc_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_email_enrollments: {
        Row: {
          client_id: string
          email: string
          enrolled_on: string
          id: string
          lane: string | null
          last_sent_at: string | null
          next_due: string
          origin: string | null
          pool_id: string | null
          priority: number
          status: string
          step: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          email: string
          enrolled_on?: string
          id?: string
          lane?: string | null
          last_sent_at?: string | null
          next_due?: string
          origin?: string | null
          pool_id?: string | null
          priority?: number
          status?: string
          step?: number
        }
        Update: {
          client_id?: string
          email?: string
          enrolled_on?: string
          id?: string
          lane?: string | null
          last_sent_at?: string | null
          next_due?: string
          origin?: string | null
          pool_id?: string | null
          priority?: number
          status?: string
          step?: number
        }
        Relationships: [
          {
            foreignKeyName: "firm_email_enrollments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_email_enrollments_pool_id_fkey"
            columns: ["pool_id"]
            isOneToOne: false
            referencedRelation: "firm_lead_pool"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_employee_profiles: {
        Row: {
          avatar_url: string | null
          client_id: string
          commission_eligible: boolean
          created_at: string
          daily_call_target: number
          department: string | null
          email: string
          employee_role: Database["public"]["Enums"]["app_role"]
          full_name: string
          id: string
          job_title: string | null
          show_on_sales_board: boolean
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          client_id: string
          commission_eligible?: boolean
          created_at?: string
          daily_call_target?: number
          department?: string | null
          email: string
          employee_role: Database["public"]["Enums"]["app_role"]
          full_name: string
          id?: string
          job_title?: string | null
          show_on_sales_board?: boolean
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          client_id?: string
          commission_eligible?: boolean
          created_at?: string
          daily_call_target?: number
          department?: string | null
          email?: string
          employee_role?: Database["public"]["Enums"]["app_role"]
          full_name?: string
          id?: string
          job_title?: string | null
          show_on_sales_board?: boolean
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "firm_employee_profiles_client_fk"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_form_submissions: {
        Row: {
          agreed_at: string | null
          answers: NonNullable<Json>
          client_id: string
          contact_name: string | null
          created_at: string
          email: string | null
          fill_method: string | null
          filled_by: string | null
          form_id: string
          household_id: string | null
          id: string
          lead_id: string | null
          phone: string | null
          recording_ref: string | null
        }
        ComputedFields: never
        Insert: {
          agreed_at?: string | null
          answers?: NonNullable<Json>
          client_id: string
          contact_name?: string | null
          created_at?: string
          email?: string | null
          fill_method?: string | null
          filled_by?: string | null
          form_id: string
          household_id?: string | null
          id?: string
          lead_id?: string | null
          phone?: string | null
          recording_ref?: string | null
        }
        Update: {
          agreed_at?: string | null
          answers?: NonNullable<Json>
          client_id?: string
          contact_name?: string | null
          created_at?: string
          email?: string | null
          fill_method?: string | null
          filled_by?: string | null
          form_id?: string
          household_id?: string | null
          id?: string
          lead_id?: string | null
          phone?: string | null
          recording_ref?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_form_submissions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_form_submissions_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "firm_forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_form_submissions_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "firm_households"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_forms: {
        Row: {
          active: boolean
          client_id: string
          fields: NonNullable<Json>
          id: string
          intro: string | null
          kind: string
          slug: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          client_id: string
          fields?: NonNullable<Json>
          id?: string
          intro?: string | null
          kind: string
          slug: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          active?: boolean
          client_id?: string
          fields?: NonNullable<Json>
          id?: string
          intro?: string | null
          kind?: string
          slug?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_forms_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_holdings: {
        Row: {
          beneficiary_checked_at: string | null
          client_id: string
          conversion_by: string | null
          created_at: string
          household_id: string
          id: string
          kind: string
          label: string
          notes: string | null
          number_last4: string | null
          opened_at: string | null
          premium_amount: number | null
          provider: string | null
          renewal_at: string | null
          status: string
          updated_at: string
          value_amount: number | null
        }
        ComputedFields: never
        Insert: {
          beneficiary_checked_at?: string | null
          client_id: string
          conversion_by?: string | null
          created_at?: string
          household_id: string
          id?: string
          kind: string
          label: string
          notes?: string | null
          number_last4?: string | null
          opened_at?: string | null
          premium_amount?: number | null
          provider?: string | null
          renewal_at?: string | null
          status?: string
          updated_at?: string
          value_amount?: number | null
        }
        Update: {
          beneficiary_checked_at?: string | null
          client_id?: string
          conversion_by?: string | null
          created_at?: string
          household_id?: string
          id?: string
          kind?: string
          label?: string
          notes?: string | null
          number_last4?: string | null
          opened_at?: string | null
          premium_amount?: number | null
          provider?: string | null
          renewal_at?: string | null
          status?: string
          updated_at?: string
          value_amount?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_holdings_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_holdings_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "firm_households"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_household_members: {
        Row: {
          birth_date: string | null
          client_id: string
          created_at: string
          email: string | null
          full_name: string
          household_id: string
          id: string
          phone: string | null
          relationship: string | null
        }
        ComputedFields: never
        Insert: {
          birth_date?: string | null
          client_id: string
          created_at?: string
          email?: string | null
          full_name: string
          household_id: string
          id?: string
          phone?: string | null
          relationship?: string | null
        }
        Update: {
          birth_date?: string | null
          client_id?: string
          created_at?: string
          email?: string | null
          full_name?: string
          household_id?: string
          id?: string
          phone?: string | null
          relationship?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_household_members_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_household_members_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "firm_households"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_households: {
        Row: {
          advisor_user_id: string | null
          city: string | null
          client_id: string
          created_at: string
          created_by: string | null
          external_id: string | null
          external_source: string | null
          id: string
          kind: string
          last_contact_at: string | null
          last_review_at: string | null
          name: string
          notes: string | null
          primary_email: string | null
          primary_phone: string | null
          review_every_months: number | null
          source: string | null
          stage: string | null
          state: string | null
          status: string
          tags: string[]
          updated_at: string
          value_amount: number | null
        }
        ComputedFields: never
        Insert: {
          advisor_user_id?: string | null
          city?: string | null
          client_id: string
          created_at?: string
          created_by?: string | null
          external_id?: string | null
          external_source?: string | null
          id?: string
          kind?: string
          last_contact_at?: string | null
          last_review_at?: string | null
          name: string
          notes?: string | null
          primary_email?: string | null
          primary_phone?: string | null
          review_every_months?: number | null
          source?: string | null
          stage?: string | null
          state?: string | null
          status?: string
          tags?: string[]
          updated_at?: string
          value_amount?: number | null
        }
        Update: {
          advisor_user_id?: string | null
          city?: string | null
          client_id?: string
          created_at?: string
          created_by?: string | null
          external_id?: string | null
          external_source?: string | null
          id?: string
          kind?: string
          last_contact_at?: string | null
          last_review_at?: string | null
          name?: string
          notes?: string | null
          primary_email?: string | null
          primary_phone?: string | null
          review_every_months?: number | null
          source?: string | null
          stage?: string | null
          state?: string | null
          status?: string
          tags?: string[]
          updated_at?: string
          value_amount?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_households_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_intake_sources: {
        Row: {
          active: boolean
          assign_to: string | null
          client_id: string
          contact_basis: string
          created_at: string
          created_by: string | null
          id: string
          last_received_at: string | null
          mapping: NonNullable<Json>
          name: string
          token_hash: string
          vendor: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          assign_to?: string | null
          client_id: string
          contact_basis?: string
          created_at?: string
          created_by?: string | null
          id?: string
          last_received_at?: string | null
          mapping?: NonNullable<Json>
          name: string
          token_hash: string
          vendor?: string | null
        }
        Update: {
          active?: boolean
          assign_to?: string | null
          client_id?: string
          contact_basis?: string
          created_at?: string
          created_by?: string | null
          id?: string
          last_received_at?: string | null
          mapping?: NonNullable<Json>
          name?: string
          token_hash?: string
          vendor?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_intake_sources_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_lead_intake: {
        Row: {
          client_id: string
          id: string
          is_test: boolean
          lead_id: string | null
          normalized: Json | null
          note: string | null
          pipe: string
          raw: Json | null
          received_at: string
          source_id: string | null
          status: string
          vendor: string | null
          vendor_lead_id: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          id?: string
          is_test?: boolean
          lead_id?: string | null
          normalized?: Json | null
          note?: string | null
          pipe?: string
          raw?: Json | null
          received_at?: string
          source_id?: string | null
          status?: string
          vendor?: string | null
          vendor_lead_id?: string | null
        }
        Update: {
          client_id?: string
          id?: string
          is_test?: boolean
          lead_id?: string | null
          normalized?: Json | null
          note?: string | null
          pipe?: string
          raw?: Json | null
          received_at?: string
          source_id?: string | null
          status?: string
          vendor?: string | null
          vendor_lead_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_lead_intake_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_lead_intake_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "firm_intake_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_lead_pool: {
        Row: {
          address: string | null
          assigned_to: string | null
          attempts: number
          business_name: string | null
          callback_at: string | null
          city: string | null
          client_id: string
          closed_at: string | null
          closed_reason: string | null
          consent_source: string | null
          contact_name: string | null
          crd: string | null
          created_at: string
          created_by: string | null
          data: NonNullable<Json>
          dnc_checked_at: string | null
          email: string | null
          external_id: string | null
          fit_score: number | null
          household_id: string | null
          id: string
          is_business: boolean
          lane: string | null
          last_called_at: string | null
          last_signal_at: string | null
          list_kind: string | null
          medicare_flag: boolean
          origins: string[]
          phone: string | null
          phone_normalized: string | null
          search_id: string | null
          signals: NonNullable<Json>
          source: string
          state: string | null
          status: string
          tier: string | null
          tier_rank: number | null
          title: string | null
          updated_at: string
          why_now: string | null
          zip: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          assigned_to?: string | null
          attempts?: number
          business_name?: string | null
          callback_at?: string | null
          city?: string | null
          client_id: string
          closed_at?: string | null
          closed_reason?: string | null
          consent_source?: string | null
          contact_name?: string | null
          crd?: string | null
          created_at?: string
          created_by?: string | null
          data?: NonNullable<Json>
          dnc_checked_at?: string | null
          email?: string | null
          external_id?: string | null
          fit_score?: number | null
          household_id?: string | null
          id?: string
          is_business?: boolean
          lane?: string | null
          last_called_at?: string | null
          last_signal_at?: string | null
          list_kind?: string | null
          medicare_flag?: boolean
          origins?: string[]
          phone?: string | null
          phone_normalized?: string | null
          search_id?: string | null
          signals?: NonNullable<Json>
          source: string
          state?: string | null
          status?: string
          tier?: string | null
          tier_rank?: number | null
          title?: string | null
          updated_at?: string
          why_now?: string | null
          zip?: string | null
        }
        Update: {
          address?: string | null
          assigned_to?: string | null
          attempts?: number
          business_name?: string | null
          callback_at?: string | null
          city?: string | null
          client_id?: string
          closed_at?: string | null
          closed_reason?: string | null
          consent_source?: string | null
          contact_name?: string | null
          crd?: string | null
          created_at?: string
          created_by?: string | null
          data?: NonNullable<Json>
          dnc_checked_at?: string | null
          email?: string | null
          external_id?: string | null
          fit_score?: number | null
          household_id?: string | null
          id?: string
          is_business?: boolean
          lane?: string | null
          last_called_at?: string | null
          last_signal_at?: string | null
          list_kind?: string | null
          medicare_flag?: boolean
          origins?: string[]
          phone?: string | null
          phone_normalized?: string | null
          search_id?: string | null
          signals?: NonNullable<Json>
          source?: string
          state?: string | null
          status?: string
          tier?: string | null
          tier_rank?: number | null
          title?: string | null
          updated_at?: string
          why_now?: string | null
          zip?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_lead_pool_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_lead_pool_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "firm_households"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_lead_rules: {
        Row: {
          active: boolean
          auto_refill: boolean
          cities: string[]
          client_id: string
          daily_dials: number | null
          id: string
          pull_size: number
          refill_below: number | null
          rep_email: string
          rep_name: string | null
          rep_user_id: string | null
          sources: string[]
          specialties: string[]
          states: string[]
          updated_at: string
          updated_by: string | null
          weekly_meetings: number | null
          zips: string[]
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          auto_refill?: boolean
          cities?: string[]
          client_id: string
          daily_dials?: number | null
          id?: string
          pull_size?: number
          refill_below?: number | null
          rep_email: string
          rep_name?: string | null
          rep_user_id?: string | null
          sources?: string[]
          specialties?: string[]
          states?: string[]
          updated_at?: string
          updated_by?: string | null
          weekly_meetings?: number | null
          zips?: string[]
        }
        Update: {
          active?: boolean
          auto_refill?: boolean
          cities?: string[]
          client_id?: string
          daily_dials?: number | null
          id?: string
          pull_size?: number
          refill_below?: number | null
          rep_email?: string
          rep_name?: string | null
          rep_user_id?: string | null
          sources?: string[]
          specialties?: string[]
          states?: string[]
          updated_at?: string
          updated_by?: string | null
          weekly_meetings?: number | null
          zips?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "firm_lead_rules_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_login_log: {
        Row: {
          aal: string | null
          client_id: string
          id: number
          signed_in_at: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          aal?: string | null
          client_id: string
          id?: never
          signed_in_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          aal?: string | null
          client_id?: string
          id?: never
          signed_in_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      firm_marketing_approvals: {
        Row: {
          ai_assisted: boolean
          ai_tool: string | null
          approved_at: string | null
          archived: boolean
          bd_approved_at: string | null
          bd_reviewer: string | null
          channel: string
          client_id: string
          compliance_checked_at: string | null
          compliance_hash: string | null
          compliance_scan: Json | null
          compliance_verdict: string | null
          content: string | null
          created_by: string | null
          decision_note: string | null
          endorsement_check: NonNullable<Json>
          expires_at: string | null
          first_used_at: string | null
          id: string
          in_library: boolean
          kind: string
          last_used_at: string | null
          link: string | null
          next_review_at: string | null
          notes: string | null
          published_at: string | null
          reviewer: string | null
          status: string
          submitted_at: string
          submitted_by: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_assisted?: boolean
          ai_tool?: string | null
          approved_at?: string | null
          archived?: boolean
          bd_approved_at?: string | null
          bd_reviewer?: string | null
          channel?: string
          client_id: string
          compliance_checked_at?: string | null
          compliance_hash?: string | null
          compliance_scan?: Json | null
          compliance_verdict?: string | null
          content?: string | null
          created_by?: string | null
          decision_note?: string | null
          endorsement_check?: NonNullable<Json>
          expires_at?: string | null
          first_used_at?: string | null
          id?: string
          in_library?: boolean
          kind?: string
          last_used_at?: string | null
          link?: string | null
          next_review_at?: string | null
          notes?: string | null
          published_at?: string | null
          reviewer?: string | null
          status?: string
          submitted_at?: string
          submitted_by?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          ai_assisted?: boolean
          ai_tool?: string | null
          approved_at?: string | null
          archived?: boolean
          bd_approved_at?: string | null
          bd_reviewer?: string | null
          channel?: string
          client_id?: string
          compliance_checked_at?: string | null
          compliance_hash?: string | null
          compliance_scan?: Json | null
          compliance_verdict?: string | null
          content?: string | null
          created_by?: string | null
          decision_note?: string | null
          endorsement_check?: NonNullable<Json>
          expires_at?: string | null
          first_used_at?: string | null
          id?: string
          in_library?: boolean
          kind?: string
          last_used_at?: string | null
          link?: string | null
          next_review_at?: string | null
          notes?: string | null
          published_at?: string | null
          reviewer?: string | null
          status?: string
          submitted_at?: string
          submitted_by?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "firm_marketing_approvals_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_meetings: {
        Row: {
          client_id: string
          created_at: string
          household_id: string | null
          id: string
          kind: string
          lead_id: string | null
          next_stage: string | null
          notes: string | null
          objections: string[]
          outcome: string | null
          outcome_at: string | null
          rep_id: string | null
          starts_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          household_id?: string | null
          id?: string
          kind: string
          lead_id?: string | null
          next_stage?: string | null
          notes?: string | null
          objections?: string[]
          outcome?: string | null
          outcome_at?: string | null
          rep_id?: string | null
          starts_at: string
        }
        Update: {
          client_id?: string
          created_at?: string
          household_id?: string | null
          id?: string
          kind?: string
          lead_id?: string | null
          next_stage?: string | null
          notes?: string | null
          objections?: string[]
          outcome?: string | null
          outcome_at?: string | null
          rep_id?: string | null
          starts_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "firm_meetings_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_meetings_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "firm_households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_meetings_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "firm_lead_pool"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_monitor_items: {
        Row: {
          assigned_to: string | null
          client_id: string
          created_at: string
          done_at: string | null
          done_by: string | null
          due_at: string | null
          household_id: string | null
          id: string
          kind: string
          note: string | null
          snoozed_until: string | null
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          client_id: string
          created_at?: string
          done_at?: string | null
          done_by?: string | null
          due_at?: string | null
          household_id?: string | null
          id?: string
          kind: string
          note?: string | null
          snoozed_until?: string | null
          status?: string
          title: string
        }
        Update: {
          assigned_to?: string | null
          client_id?: string
          created_at?: string
          done_at?: string | null
          done_by?: string | null
          due_at?: string | null
          household_id?: string | null
          id?: string
          kind?: string
          note?: string | null
          snoozed_until?: string | null
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "firm_monitor_items_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_monitor_items_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "firm_households"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_nl_bdr_dial_log: {
        Row: {
          bdr_user_id: string
          client_id: string
          created_at: string
          dialed_at: string
          id: string
          lead_id: string
        }
        ComputedFields: never
        Insert: {
          bdr_user_id: string
          client_id: string
          created_at?: string
          dialed_at?: string
          id?: string
          lead_id: string
        }
        Update: {
          bdr_user_id?: string
          client_id?: string
          created_at?: string
          dialed_at?: string
          id?: string
          lead_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "firm_nl_bdr_dial_log_client_fk"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_nl_bdr_dial_log_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "firm_nl_bdr_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_nl_bdr_leads: {
        Row: {
          booking_link: string | null
          booking_link_is_owner: boolean | null
          booking_platform: string | null
          booking_system_checked_at: string | null
          booking_system_exists: boolean | null
          booking_system_methods: string[]
          booking_system_platform: string | null
          business_name: string
          callback_at: string | null
          callback_set_at: string | null
          called: boolean
          city: string | null
          city_normalized: string | null
          client_id: string
          close_product: string | null
          close_record: NonNullable<Json>
          closed_out_at: string | null
          closed_out_reason: string | null
          contact_basis: string | null
          crd: string | null
          created_at: string
          crm_contact_id: string | null
          crm_deal_id: string | null
          customer_notes: string | null
          dead_at: string | null
          dead_meetings: number | null
          dead_reason: string | null
          dead_stage: string | null
          dialed_at: string | null
          dialer_bookable: boolean | null
          email: string | null
          estimated_annual_value: number | null
          firm_step: string | null
          front_desk_phone: string | null
          front_desk_phone_normalized: string | null
          has_booking_system: boolean | null
          has_sales_team: boolean | null
          id: string
          intake: Json | null
          lead_source: string
          list_name: string | null
          logo_url: string | null
          meeting_booked: string | null
          modules_of_interest: string[] | null
          name_normalized: string | null
          niche: string | null
          notes: string | null
          objection_category: string | null
          outcome_history: NonNullable<Json>
          outreach_channel: string | null
          outreach_template_id: string | null
          owner_booking_link: string | null
          owner_booking_link_send_ready: string | null
          owner_calendar_confirmed: boolean | null
          owner_direct_phone: string | null
          owner_direct_phone_normalized: string | null
          owner_name: string | null
          phone: string | null
          phone_normalized: string | null
          phone_type: string | null
          pipeline_stage: string | null
          pool_firm_id: string | null
          provisioned_client_id: string | null
          received_at: string | null
          released_at: string | null
          sales_team_size: string | null
          search_id: string | null
          self_booking_widget_non_owner: boolean | null
          signal_closed_at: string | null
          signal_closed_reason: string | null
          signal_lane: string | null
          signal_list: string | null
          signal_origins: string[] | null
          signal_pool_id: string | null
          signal_tier: string | null
          skipped_discovery: boolean
          source_type: string | null
          state: string | null
          status: string
          street_address: string | null
          unattended_return_stage: string | null
          unattended_since: string | null
          unattended_warned_at: string | null
          updated_at: string
          user_id: string
          vendor: string | null
          vendor_lead_id: string | null
          website: string | null
          website_host: string | null
          why_now: string | null
        }
        ComputedFields: never
        Insert: {
          booking_link?: string | null
          booking_link_is_owner?: boolean | null
          booking_platform?: string | null
          booking_system_checked_at?: string | null
          booking_system_exists?: boolean | null
          booking_system_methods?: string[]
          booking_system_platform?: string | null
          business_name: string
          callback_at?: string | null
          callback_set_at?: string | null
          called?: boolean
          city?: string | null
          city_normalized?: never
          client_id: string
          close_product?: string | null
          close_record?: NonNullable<Json>
          closed_out_at?: string | null
          closed_out_reason?: string | null
          contact_basis?: string | null
          crd?: string | null
          created_at?: string
          crm_contact_id?: string | null
          crm_deal_id?: string | null
          customer_notes?: string | null
          dead_at?: string | null
          dead_meetings?: number | null
          dead_reason?: string | null
          dead_stage?: string | null
          dialed_at?: string | null
          dialer_bookable?: boolean | null
          email?: string | null
          estimated_annual_value?: number | null
          firm_step?: string | null
          front_desk_phone?: string | null
          front_desk_phone_normalized?: string | null
          has_booking_system?: boolean | null
          has_sales_team?: boolean | null
          id?: string
          intake?: Json | null
          lead_source?: string
          list_name?: string | null
          logo_url?: string | null
          meeting_booked?: string | null
          modules_of_interest?: string[] | null
          name_normalized?: never
          niche?: string | null
          notes?: string | null
          objection_category?: string | null
          outcome_history?: NonNullable<Json>
          outreach_channel?: string | null
          outreach_template_id?: string | null
          owner_booking_link?: string | null
          owner_booking_link_send_ready?: string | null
          owner_calendar_confirmed?: boolean | null
          owner_direct_phone?: string | null
          owner_direct_phone_normalized?: string | null
          owner_name?: string | null
          phone?: string | null
          phone_normalized?: string | null
          phone_type?: string | null
          pipeline_stage?: string | null
          pool_firm_id?: string | null
          provisioned_client_id?: string | null
          received_at?: string | null
          released_at?: string | null
          sales_team_size?: string | null
          search_id?: string | null
          self_booking_widget_non_owner?: boolean | null
          signal_closed_at?: string | null
          signal_closed_reason?: string | null
          signal_lane?: string | null
          signal_list?: string | null
          signal_origins?: string[] | null
          signal_pool_id?: string | null
          signal_tier?: string | null
          skipped_discovery?: boolean
          source_type?: string | null
          state?: string | null
          status?: string
          street_address?: string | null
          unattended_return_stage?: string | null
          unattended_since?: string | null
          unattended_warned_at?: string | null
          updated_at?: string
          user_id: string
          vendor?: string | null
          vendor_lead_id?: string | null
          website?: string | null
          website_host?: string | null
          why_now?: string | null
        }
        Update: {
          booking_link?: string | null
          booking_link_is_owner?: boolean | null
          booking_platform?: string | null
          booking_system_checked_at?: string | null
          booking_system_exists?: boolean | null
          booking_system_methods?: string[]
          booking_system_platform?: string | null
          business_name?: string
          callback_at?: string | null
          callback_set_at?: string | null
          called?: boolean
          city?: string | null
          city_normalized?: never
          client_id?: string
          close_product?: string | null
          close_record?: NonNullable<Json>
          closed_out_at?: string | null
          closed_out_reason?: string | null
          contact_basis?: string | null
          crd?: string | null
          created_at?: string
          crm_contact_id?: string | null
          crm_deal_id?: string | null
          customer_notes?: string | null
          dead_at?: string | null
          dead_meetings?: number | null
          dead_reason?: string | null
          dead_stage?: string | null
          dialed_at?: string | null
          dialer_bookable?: boolean | null
          email?: string | null
          estimated_annual_value?: number | null
          firm_step?: string | null
          front_desk_phone?: string | null
          front_desk_phone_normalized?: string | null
          has_booking_system?: boolean | null
          has_sales_team?: boolean | null
          id?: string
          intake?: Json | null
          lead_source?: string
          list_name?: string | null
          logo_url?: string | null
          meeting_booked?: string | null
          modules_of_interest?: string[] | null
          name_normalized?: never
          niche?: string | null
          notes?: string | null
          objection_category?: string | null
          outcome_history?: NonNullable<Json>
          outreach_channel?: string | null
          outreach_template_id?: string | null
          owner_booking_link?: string | null
          owner_booking_link_send_ready?: string | null
          owner_calendar_confirmed?: boolean | null
          owner_direct_phone?: string | null
          owner_direct_phone_normalized?: string | null
          owner_name?: string | null
          phone?: string | null
          phone_normalized?: string | null
          phone_type?: string | null
          pipeline_stage?: string | null
          pool_firm_id?: string | null
          provisioned_client_id?: string | null
          received_at?: string | null
          released_at?: string | null
          sales_team_size?: string | null
          search_id?: string | null
          self_booking_widget_non_owner?: boolean | null
          signal_closed_at?: string | null
          signal_closed_reason?: string | null
          signal_lane?: string | null
          signal_list?: string | null
          signal_origins?: string[] | null
          signal_pool_id?: string | null
          signal_tier?: string | null
          skipped_discovery?: boolean
          source_type?: string | null
          state?: string | null
          status?: string
          street_address?: string | null
          unattended_return_stage?: string | null
          unattended_since?: string | null
          unattended_warned_at?: string | null
          updated_at?: string
          user_id?: string
          vendor?: string | null
          vendor_lead_id?: string | null
          website?: string | null
          website_host?: string | null
          why_now?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_nl_bdr_leads_client_fk"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_nl_bdr_leads_crm_contact_id_fkey"
            columns: ["crm_contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_nl_bdr_leads_crm_deal_id_fkey"
            columns: ["crm_deal_id"]
            isOneToOne: false
            referencedRelation: "firm_crm_deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_nl_bdr_leads_pool_firm_id_fkey"
            columns: ["pool_firm_id"]
            isOneToOne: false
            referencedRelation: "nl_lead_pool_firms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_nl_bdr_leads_provisioned_client_id_fkey"
            columns: ["provisioned_client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_nl_bdr_objections: {
        Row: {
          business_name: string | null
          client_id: string
          created_at: string
          id: string
          lead_id: string
          meeting_kind: string | null
          objection_category: string
          outcome_logged: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          business_name?: string | null
          client_id: string
          created_at?: string
          id?: string
          lead_id: string
          meeting_kind?: string | null
          objection_category: string
          outcome_logged?: string | null
          user_id: string
        }
        Update: {
          business_name?: string | null
          client_id?: string
          created_at?: string
          id?: string
          lead_id?: string
          meeting_kind?: string | null
          objection_category?: string
          outcome_logged?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "firm_nl_bdr_objections_client_fk"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_nl_bdr_objections_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "firm_nl_bdr_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_nl_discovery_numbers: {
        Row: {
          client_id: string
          created_at: string
          current_clients: number | null
          current_revenue: number | null
          current_revenue_period: string
          event_id: string | null
          firm_type: string
          goal_clients: number | null
          goal_revenue: number | null
          goal_revenue_period: string
          id: string
          lead_id: string
          leads_per_client: number | null
          ltv_retention: number | null
          ltv_years: number | null
          model_close_rate: number | null
          model_leads: number | null
          model_ticket: number | null
          new_clients_12m: number | null
          new_leads: number | null
          new_leads_period: string
          their_number: number | null
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          current_clients?: number | null
          current_revenue?: number | null
          current_revenue_period?: string
          event_id?: string | null
          firm_type?: string
          goal_clients?: number | null
          goal_revenue?: number | null
          goal_revenue_period?: string
          id?: string
          lead_id: string
          leads_per_client?: number | null
          ltv_retention?: number | null
          ltv_years?: number | null
          model_close_rate?: number | null
          model_leads?: number | null
          model_ticket?: number | null
          new_clients_12m?: number | null
          new_leads?: number | null
          new_leads_period?: string
          their_number?: number | null
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          current_clients?: number | null
          current_revenue?: number | null
          current_revenue_period?: string
          event_id?: string | null
          firm_type?: string
          goal_clients?: number | null
          goal_revenue?: number | null
          goal_revenue_period?: string
          id?: string
          lead_id?: string
          leads_per_client?: number | null
          ltv_retention?: number | null
          ltv_years?: number | null
          model_close_rate?: number | null
          model_leads?: number | null
          model_ticket?: number | null
          new_clients_12m?: number | null
          new_leads?: number | null
          new_leads_period?: string
          their_number?: number | null
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "firm_nl_discovery_numbers_client_fk"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_nl_discovery_numbers_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "firm_bdr_calendar_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_nl_discovery_numbers_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: true
            referencedRelation: "firm_nl_bdr_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_positions: {
        Row: {
          archived: boolean
          based_on: string | null
          client_id: string
          created_at: string
          created_by: string | null
          home: string | null
          id: string
          manages_team: boolean
          modules: string[] | null
          name: string
          nav_order: string[]
          own_leads_only: boolean
          sells: boolean
          sort: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          based_on?: string | null
          client_id: string
          created_at?: string
          created_by?: string | null
          home?: string | null
          id?: string
          manages_team?: boolean
          modules?: string[] | null
          name: string
          nav_order?: string[]
          own_leads_only?: boolean
          sells?: boolean
          sort?: number
          updated_at?: string
        }
        Update: {
          archived?: boolean
          based_on?: string | null
          client_id?: string
          created_at?: string
          created_by?: string | null
          home?: string | null
          id?: string
          manages_team?: boolean
          modules?: string[] | null
          name?: string
          nav_order?: string[]
          own_leads_only?: boolean
          sells?: boolean
          sort?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "firm_positions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_post_ideas: {
        Row: {
          client_id: string
          created_at: string
          drafted_at: string | null
          drafted_count: number
          id: string
          ideas: string
          submitted_by: string | null
          week_start: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          drafted_at?: string | null
          drafted_count?: number
          id?: string
          ideas: string
          submitted_by?: string | null
          week_start: string
        }
        Update: {
          client_id?: string
          created_at?: string
          drafted_at?: string | null
          drafted_count?: number
          id?: string
          ideas?: string
          submitted_by?: string | null
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "firm_post_ideas_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_practice_sessions: {
        Row: {
          audio_path: string | null
          client_id: string
          created_at: string
          duration_sec: number | null
          id: string
          is_example: boolean
          niche: string | null
          rep_name: string | null
          scenario: string
          score: NonNullable<Json>
          tip: string | null
          total: number | null
          transcript: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          audio_path?: string | null
          client_id: string
          created_at?: string
          duration_sec?: number | null
          id?: string
          is_example?: boolean
          niche?: string | null
          rep_name?: string | null
          scenario: string
          score?: NonNullable<Json>
          tip?: string | null
          total?: number | null
          transcript?: NonNullable<Json>
          user_id: string
        }
        Update: {
          audio_path?: string | null
          client_id?: string
          created_at?: string
          duration_sec?: number | null
          id?: string
          is_example?: boolean
          niche?: string | null
          rep_name?: string | null
          scenario?: string
          score?: NonNullable<Json>
          tip?: string | null
          total?: number | null
          transcript?: NonNullable<Json>
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "firm_practice_sessions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_recruiter_settings: {
        Row: {
          addons: NonNullable<Json>
          ats: string | null
          ats_history_import: boolean
          candidate_cadence: string
          candidate_share: number
          candidates_on: boolean
          claude_pull_enabled: boolean
          client_id: string
          daily_max: number
          daily_min: number
          data_provider_ack_at: string | null
          dialing_days: number[]
          fill_short_with_b: boolean
          firm_share: number
          import_key_hash: string | null
          import_key_set_at: string | null
          last_cleanup_on: string | null
          lead_owner: string | null
          lead_source: string
          leads_per_pull: number
          linkedin_url: string | null
          ma_pct: number
          min_tier: string
          pulls_per_night: number
          push_calls_to_ats: boolean
          recording_announcement_ok: boolean
          released_on: string | null
          search_run_dow: number
          shortfall_loaded: number | null
          shortfall_on: string | null
          shortfall_resolved_at: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          addons?: NonNullable<Json>
          ats?: string | null
          ats_history_import?: boolean
          candidate_cadence?: string
          candidate_share?: number
          candidates_on?: boolean
          claude_pull_enabled?: boolean
          client_id: string
          daily_max?: number
          daily_min?: number
          data_provider_ack_at?: string | null
          dialing_days?: number[]
          fill_short_with_b?: boolean
          firm_share?: number
          import_key_hash?: string | null
          import_key_set_at?: string | null
          last_cleanup_on?: string | null
          lead_owner?: string | null
          lead_source?: string
          leads_per_pull?: number
          linkedin_url?: string | null
          ma_pct?: number
          min_tier?: string
          pulls_per_night?: number
          push_calls_to_ats?: boolean
          recording_announcement_ok?: boolean
          released_on?: string | null
          search_run_dow?: number
          shortfall_loaded?: number | null
          shortfall_on?: string | null
          shortfall_resolved_at?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          addons?: NonNullable<Json>
          ats?: string | null
          ats_history_import?: boolean
          candidate_cadence?: string
          candidate_share?: number
          candidates_on?: boolean
          claude_pull_enabled?: boolean
          client_id?: string
          daily_max?: number
          daily_min?: number
          data_provider_ack_at?: string | null
          dialing_days?: number[]
          fill_short_with_b?: boolean
          firm_share?: number
          import_key_hash?: string | null
          import_key_set_at?: string | null
          last_cleanup_on?: string | null
          lead_owner?: string | null
          lead_source?: string
          leads_per_pull?: number
          linkedin_url?: string | null
          ma_pct?: number
          min_tier?: string
          pulls_per_night?: number
          push_calls_to_ats?: boolean
          recording_announcement_ok?: boolean
          released_on?: string | null
          search_run_dow?: number
          shortfall_loaded?: number | null
          shortfall_on?: string | null
          shortfall_resolved_at?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_recruiter_settings_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_referral_sources: {
        Row: {
          client_id: string
          company: string | null
          created_at: string
          email: string | null
          household_id: string | null
          id: string
          kind: string
          last_contact_at: string | null
          name: string
          notes: string | null
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          company?: string | null
          created_at?: string
          email?: string | null
          household_id?: string | null
          id?: string
          kind?: string
          last_contact_at?: string | null
          name: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
        }
        Update: {
          client_id?: string
          company?: string | null
          created_at?: string
          email?: string | null
          household_id?: string | null
          id?: string
          kind?: string
          last_contact_at?: string | null
          name?: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "firm_referral_sources_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_referral_sources_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "firm_households"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_referrals: {
        Row: {
          client_id: string
          created_at: string
          email: string | null
          household_id: string | null
          id: string
          notes: string | null
          person_name: string
          phone: string | null
          source_id: string | null
          status: string
          updated_at: string
          value_amount: number | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          email?: string | null
          household_id?: string | null
          id?: string
          notes?: string | null
          person_name: string
          phone?: string | null
          source_id?: string | null
          status?: string
          updated_at?: string
          value_amount?: number | null
        }
        Update: {
          client_id?: string
          created_at?: string
          email?: string | null
          household_id?: string | null
          id?: string
          notes?: string | null
          person_name?: string
          phone?: string | null
          source_id?: string | null
          status?: string
          updated_at?: string
          value_amount?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_referrals_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_referrals_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "firm_households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_referrals_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "firm_referral_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_reps: {
        Row: {
          active: boolean
          client_id: string
          created_at: string
          created_by: string | null
          email: string
          full_name: string | null
          id: string
          role: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          client_id: string
          created_at?: string
          created_by?: string | null
          email: string
          full_name?: string | null
          id?: string
          role?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          active?: boolean
          client_id?: string
          created_at?: string
          created_by?: string | null
          email?: string
          full_name?: string | null
          id?: string
          role?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_reps_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_sales_rep_days_off: {
        Row: {
          client_id: string
          created_at: string
          day: string
          id: string
          logged_by: string | null
          reason: string | null
          tz: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          day: string
          id?: string
          logged_by?: string | null
          reason?: string | null
          tz?: string | null
          user_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          day?: string
          id?: string
          logged_by?: string | null
          reason?: string | null
          tz?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "firm_sales_rep_days_off_client_fk"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_searches: {
        Row: {
          boost_until: string | null
          can_name_client: boolean
          client_id: string
          closed_at: string | null
          comp_max: number | null
          comp_min: number | null
          confidential: boolean
          created_by: string | null
          filled_at: string | null
          hiring_firm: string
          hiring_firm_lead_id: string | null
          household_id: string | null
          id: string
          location: string | null
          opened_at: string
          remote: boolean
          requirements: NonNullable<Json>
          status: string
          target: number
          title: string
          updated_at: string
          urgent_until: string | null
          weight: number
        }
        ComputedFields: never
        Insert: {
          boost_until?: string | null
          can_name_client?: boolean
          client_id: string
          closed_at?: string | null
          comp_max?: number | null
          comp_min?: number | null
          confidential?: boolean
          created_by?: string | null
          filled_at?: string | null
          hiring_firm: string
          hiring_firm_lead_id?: string | null
          household_id?: string | null
          id?: string
          location?: string | null
          opened_at?: string
          remote?: boolean
          requirements?: NonNullable<Json>
          status?: string
          target?: number
          title: string
          updated_at?: string
          urgent_until?: string | null
          weight?: number
        }
        Update: {
          boost_until?: string | null
          can_name_client?: boolean
          client_id?: string
          closed_at?: string | null
          comp_max?: number | null
          comp_min?: number | null
          confidential?: boolean
          created_by?: string | null
          filled_at?: string | null
          hiring_firm?: string
          hiring_firm_lead_id?: string | null
          household_id?: string | null
          id?: string
          location?: string | null
          opened_at?: string
          remote?: boolean
          requirements?: NonNullable<Json>
          status?: string
          target?: number
          title?: string
          updated_at?: string
          urgent_until?: string | null
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "firm_searches_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_searches_hiring_firm_lead_id_fkey"
            columns: ["hiring_firm_lead_id"]
            isOneToOne: false
            referencedRelation: "firm_nl_bdr_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_sign_requests: {
        Row: {
          amount_due: number | null
          client_id: string
          created_at: string
          created_by: string | null
          doc_name: string | null
          doc_path: string | null
          doc_url: string | null
          due_on: string | null
          id: string
          lead_id: string | null
          paid_amount: number | null
          paid_at: string | null
          paid_note: string | null
          receipt_path: string | null
          signature: string | null
          signed_at: string | null
          signed_name: string | null
          signer_agent: string | null
          signer_email: string | null
          signer_name: string | null
          status: string
          title: string
          token_hash: string
          updated_at: string
          viewed_at: string | null
          wire_url: string | null
        }
        ComputedFields: never
        Insert: {
          amount_due?: number | null
          client_id: string
          created_at?: string
          created_by?: string | null
          doc_name?: string | null
          doc_path?: string | null
          doc_url?: string | null
          due_on?: string | null
          id?: string
          lead_id?: string | null
          paid_amount?: number | null
          paid_at?: string | null
          paid_note?: string | null
          receipt_path?: string | null
          signature?: string | null
          signed_at?: string | null
          signed_name?: string | null
          signer_agent?: string | null
          signer_email?: string | null
          signer_name?: string | null
          status?: string
          title: string
          token_hash: string
          updated_at?: string
          viewed_at?: string | null
          wire_url?: string | null
        }
        Update: {
          amount_due?: number | null
          client_id?: string
          created_at?: string
          created_by?: string | null
          doc_name?: string | null
          doc_path?: string | null
          doc_url?: string | null
          due_on?: string | null
          id?: string
          lead_id?: string | null
          paid_amount?: number | null
          paid_at?: string | null
          paid_note?: string | null
          receipt_path?: string | null
          signature?: string | null
          signed_at?: string | null
          signed_name?: string | null
          signer_agent?: string | null
          signer_email?: string | null
          signer_name?: string | null
          status?: string
          title?: string
          token_hash?: string
          updated_at?: string
          viewed_at?: string | null
          wire_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_sign_requests_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_signal_closures: {
        Row: {
          applied_at: string | null
          client_id: string
          crd: string | null
          created_at: string
          detail: string | null
          email: string | null
          event_date: string | null
          id: string
          kind: string
          phone: string | null
          result: string | null
          source: string | null
        }
        ComputedFields: never
        Insert: {
          applied_at?: string | null
          client_id: string
          crd?: string | null
          created_at?: string
          detail?: string | null
          email?: string | null
          event_date?: string | null
          id?: string
          kind: string
          phone?: string | null
          result?: string | null
          source?: string | null
        }
        Update: {
          applied_at?: string | null
          client_id?: string
          crd?: string | null
          created_at?: string
          detail?: string | null
          email?: string | null
          event_date?: string | null
          id?: string
          kind?: string
          phone?: string | null
          result?: string | null
          source?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_signal_closures_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_signal_pulls: {
        Row: {
          added: number
          client_id: string
          closures: number
          created_at: string
          id: string
          moved_to_dialer: number
          received: number
          shortfall_reason: string | null
          skipped: NonNullable<Json>
          source: string
          stacked: number
        }
        ComputedFields: never
        Insert: {
          added?: number
          client_id: string
          closures?: number
          created_at?: string
          id?: string
          moved_to_dialer?: number
          received?: number
          shortfall_reason?: string | null
          skipped?: NonNullable<Json>
          source?: string
          stacked?: number
        }
        Update: {
          added?: number
          client_id?: string
          closures?: number
          created_at?: string
          id?: string
          moved_to_dialer?: number
          received?: number
          shortfall_reason?: string | null
          skipped?: NonNullable<Json>
          source?: string
          stacked?: number
        }
        Relationships: [
          {
            foreignKeyName: "firm_signal_pulls_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_team_members: {
        Row: {
          backup_user_id: string | null
          calendar_ics_url: string | null
          client_id: string
          created_at: string
          email: string
          extra_modules: string[]
          full_name: string | null
          id: string
          invited_at: string | null
          invited_by: string | null
          left_at: string | null
          license: string | null
          meeting_room_url: string | null
          paused_at: string | null
          paused_by: string | null
          phone: string | null
          position: string
          removed_modules: string[]
          sells: boolean
          states: string | null
          status: string
          team_id: string | null
          title: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          backup_user_id?: string | null
          calendar_ics_url?: string | null
          client_id: string
          created_at?: string
          email: string
          extra_modules?: string[]
          full_name?: string | null
          id?: string
          invited_at?: string | null
          invited_by?: string | null
          left_at?: string | null
          license?: string | null
          meeting_room_url?: string | null
          paused_at?: string | null
          paused_by?: string | null
          phone?: string | null
          position: string
          removed_modules?: string[]
          sells?: boolean
          states?: string | null
          status?: string
          team_id?: string | null
          title?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          backup_user_id?: string | null
          calendar_ics_url?: string | null
          client_id?: string
          created_at?: string
          email?: string
          extra_modules?: string[]
          full_name?: string | null
          id?: string
          invited_at?: string | null
          invited_by?: string | null
          left_at?: string | null
          license?: string | null
          meeting_room_url?: string | null
          paused_at?: string | null
          paused_by?: string | null
          phone?: string | null
          position?: string
          removed_modules?: string[]
          sells?: boolean
          states?: string | null
          status?: string
          team_id?: string | null
          title?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_team_members_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "nl_sales_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_templates: {
        Row: {
          client_id: string
          content: NonNullable<Json>
          id: string
          kind: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          content?: NonNullable<Json>
          id?: string
          kind: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          client_id?: string
          content?: NonNullable<Json>
          id?: string
          kind?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_templates_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_training_done: {
        Row: {
          client_id: string
          done_at: string
          item_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          done_at?: string
          item_id: string
          user_id: string
        }
        Update: {
          client_id?: string
          done_at?: string
          item_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "firm_training_done_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_training_done_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "firm_training_items"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_training_items: {
        Row: {
          client_id: string
          content: string | null
          created_at: string
          id: string
          kind: string
          meta: NonNullable<Json>
          positions: string[]
          required: boolean
          sort: number
          title: string
          updated_at: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          content?: string | null
          created_at?: string
          id?: string
          kind?: string
          meta?: NonNullable<Json>
          positions?: string[]
          required?: boolean
          sort?: number
          title: string
          updated_at?: string
          url?: string | null
        }
        Update: {
          client_id?: string
          content?: string | null
          created_at?: string
          id?: string
          kind?: string
          meta?: NonNullable<Json>
          positions?: string[]
          required?: boolean
          sort?: number
          title?: string
          updated_at?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_training_items_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_two_step_codes: {
        Row: {
          attempts: number
          client_id: string
          code_hash: string
          created_at: string
          expires_at: string
          id: number
          method: string
          sent_to: string | null
          session_id: string
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          client_id: string
          code_hash: string
          created_at?: string
          expires_at: string
          id?: never
          method: string
          sent_to?: string | null
          session_id: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          attempts?: number
          client_id?: string
          code_hash?: string
          created_at?: string
          expires_at?: string
          id?: never
          method?: string
          sent_to?: string | null
          session_id?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      firm_two_step_sessions: {
        Row: {
          expires_at: string
          session_id: string
          user_id: string
          verified_at: string
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          session_id: string
          user_id: string
          verified_at?: string
        }
        Update: {
          expires_at?: string
          session_id?: string
          user_id?: string
          verified_at?: string
        }
        Relationships: []
      }
      firm_vault_items: {
        Row: {
          category: string
          client_id: string
          created_at: string
          household_id: string | null
          id: string
          legal_hold: boolean
          mime_type: string | null
          retain_until: string | null
          size_bytes: number | null
          storage_path: string
          title: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          client_id: string
          created_at?: string
          household_id?: string | null
          id?: string
          legal_hold?: boolean
          mime_type?: string | null
          retain_until?: string | null
          size_bytes?: number | null
          storage_path: string
          title: string
          uploaded_by?: string | null
        }
        Update: {
          category?: string
          client_id?: string
          created_at?: string
          household_id?: string | null
          id?: string
          legal_hold?: boolean
          mime_type?: string | null
          retain_until?: string | null
          size_bytes?: number | null
          storage_path?: string
          title?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_vault_items_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "firm_vault_items_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "firm_households"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_weekly_reports: {
        Row: {
          agenda: NonNullable<Json>
          client_id: string
          created_at: string
          id: string
          notes: NonNullable<Json>
          period_end: string
          period_label: string | null
          saved_at: string | null
          saved_by: string | null
          snapshot: Json | null
          status: string
          title: string | null
          updated_at: string
          updated_by: string | null
          vault_item_id: string | null
        }
        ComputedFields: never
        Insert: {
          agenda?: NonNullable<Json>
          client_id: string
          created_at?: string
          id?: string
          notes?: NonNullable<Json>
          period_end: string
          period_label?: string | null
          saved_at?: string | null
          saved_by?: string | null
          snapshot?: Json | null
          status?: string
          title?: string | null
          updated_at?: string
          updated_by?: string | null
          vault_item_id?: string | null
        }
        Update: {
          agenda?: NonNullable<Json>
          client_id?: string
          created_at?: string
          id?: string
          notes?: NonNullable<Json>
          period_end?: string
          period_label?: string | null
          saved_at?: string | null
          saved_by?: string | null
          snapshot?: Json | null
          status?: string
          title?: string | null
          updated_at?: string
          updated_by?: string | null
          vault_item_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_weekly_reports_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      fix_now_items: {
        Row: {
          assigned_operator: string | null
          client_id: string
          created_at: string
          id: string
          issue: string
          module: string | null
          severity: string | null
          status: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_operator?: string | null
          client_id: string
          created_at?: string
          id?: string
          issue: string
          module?: string | null
          severity?: string | null
          status?: string | null
          updated_at?: string
        }
        Update: {
          assigned_operator?: string | null
          client_id?: string
          created_at?: string
          id?: string
          issue?: string
          module?: string | null
          severity?: string | null
          status?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fix_now_items_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      fl_insurance_licensees: {
        Row: {
          address1: string | null
          address2: string | null
          business_name: string
          city: string | null
          county: string | null
          created_at: string
          email: string | null
          id: string
          imported_at: string
          license_issue_date: string | null
          license_number: string
          license_status: string | null
          license_tycl: string | null
          license_type: string | null
          npn: string | null
          phone: string | null
          residency_type: string | null
          state: string | null
          updated_at: string
          zip: string | null
        }
        ComputedFields: never
        Insert: {
          address1?: string | null
          address2?: string | null
          business_name: string
          city?: string | null
          county?: string | null
          created_at?: string
          email?: string | null
          id?: string
          imported_at?: string
          license_issue_date?: string | null
          license_number: string
          license_status?: string | null
          license_tycl?: string | null
          license_type?: string | null
          npn?: string | null
          phone?: string | null
          residency_type?: string | null
          state?: string | null
          updated_at?: string
          zip?: string | null
        }
        Update: {
          address1?: string | null
          address2?: string | null
          business_name?: string
          city?: string | null
          county?: string | null
          created_at?: string
          email?: string | null
          id?: string
          imported_at?: string
          license_issue_date?: string | null
          license_number?: string
          license_status?: string | null
          license_tycl?: string | null
          license_type?: string | null
          npn?: string | null
          phone?: string | null
          residency_type?: string | null
          state?: string | null
          updated_at?: string
          zip?: string | null
        }
        Relationships: []
      }
      follow_up_queues: {
        Row: {
          assigned_user_id: string | null
          client_id: string | null
          created_at: string | null
          due_at: string | null
          id: string
          notes: string | null
          priority: string
          queue_type: string
          related_id: string | null
          related_type: string | null
          status: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_user_id?: string | null
          client_id?: string | null
          created_at?: string | null
          due_at?: string | null
          id?: string
          notes?: string | null
          priority?: string
          queue_type?: string
          related_id?: string | null
          related_type?: string | null
          status?: string
          updated_at?: string | null
        }
        Update: {
          assigned_user_id?: string | null
          client_id?: string | null
          created_at?: string | null
          due_at?: string | null
          id?: string
          notes?: string | null
          priority?: string
          queue_type?: string
          related_id?: string | null
          related_type?: string | null
          status?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "follow_up_queues_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      form_fields: {
        Row: {
          client_id: string | null
          conditional_logic_json: Json | null
          created_at: string
          field_key: string
          field_label: string
          field_order: number
          field_type: string
          form_id: string
          help_text: string | null
          id: string
          is_required: boolean
          options_json: Json | null
          placeholder_text: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          conditional_logic_json?: Json | null
          created_at?: string
          field_key: string
          field_label: string
          field_order?: number
          field_type?: string
          form_id: string
          help_text?: string | null
          id?: string
          is_required?: boolean
          options_json?: Json | null
          placeholder_text?: string | null
          updated_at?: string
        }
        Update: {
          client_id?: string | null
          conditional_logic_json?: Json | null
          created_at?: string
          field_key?: string
          field_label?: string
          field_order?: number
          field_type?: string
          form_id?: string
          help_text?: string | null
          id?: string
          is_required?: boolean
          options_json?: Json | null
          placeholder_text?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "form_fields_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "form_fields_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "forms"
            referencedColumns: ["id"]
          },
        ]
      }
      form_submissions: {
        Row: {
          appointment_id: string | null
          client_id: string | null
          company_id: string | null
          contact_id: string | null
          created_at: string
          form_id: string
          id: string
          submission_data: NonNullable<Json>
          submitted_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          appointment_id?: string | null
          client_id?: string | null
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          form_id: string
          id?: string
          submission_data?: NonNullable<Json>
          submitted_at?: string
          updated_at?: string
        }
        Update: {
          appointment_id?: string | null
          client_id?: string | null
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          form_id?: string
          id?: string
          submission_data?: NonNullable<Json>
          submitted_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "form_submissions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "form_submissions_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "forms"
            referencedColumns: ["id"]
          },
        ]
      }
      form_templates: {
        Row: {
          created_at: string
          form_type: string
          id: string
          is_active: boolean
          template_config: NonNullable<Json>
          template_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          form_type?: string
          id?: string
          is_active?: boolean
          template_config?: NonNullable<Json>
          template_name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          form_type?: string
          id?: string
          is_active?: boolean
          template_config?: NonNullable<Json>
          template_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      forms: {
        Row: {
          booking_mode: string | null
          button_text: string | null
          client_id: string | null
          collect_notes: boolean
          confirmation_message: string | null
          create_contact_on_submit: boolean
          create_task_on_submit: boolean
          created_at: string
          description: string | null
          external_route: string | null
          form_name: string
          form_slug: string | null
          form_type: string
          id: string
          intro_text: string | null
          is_active: boolean
          is_global: boolean
          linked_appointment_type_id: string | null
          linked_calendar_id: string | null
          linked_notification_owner_id: string | null
          linked_pipeline_stage_id: string | null
          page_title: string | null
          sequence_number: number | null
          show_logo: boolean
          show_timezone: boolean
          update_existing_contact: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booking_mode?: string | null
          button_text?: string | null
          client_id?: string | null
          collect_notes?: boolean
          confirmation_message?: string | null
          create_contact_on_submit?: boolean
          create_task_on_submit?: boolean
          created_at?: string
          description?: string | null
          external_route?: string | null
          form_name: string
          form_slug?: string | null
          form_type?: string
          id?: string
          intro_text?: string | null
          is_active?: boolean
          is_global?: boolean
          linked_appointment_type_id?: string | null
          linked_calendar_id?: string | null
          linked_notification_owner_id?: string | null
          linked_pipeline_stage_id?: string | null
          page_title?: string | null
          sequence_number?: number | null
          show_logo?: boolean
          show_timezone?: boolean
          update_existing_contact?: boolean
          updated_at?: string
        }
        Update: {
          booking_mode?: string | null
          button_text?: string | null
          client_id?: string | null
          collect_notes?: boolean
          confirmation_message?: string | null
          create_contact_on_submit?: boolean
          create_task_on_submit?: boolean
          created_at?: string
          description?: string | null
          external_route?: string | null
          form_name?: string
          form_slug?: string | null
          form_type?: string
          id?: string
          intro_text?: string | null
          is_active?: boolean
          is_global?: boolean
          linked_appointment_type_id?: string | null
          linked_calendar_id?: string | null
          linked_notification_owner_id?: string | null
          linked_pipeline_stage_id?: string | null
          page_title?: string | null
          sequence_number?: number | null
          show_logo?: boolean
          show_timezone?: boolean
          update_existing_contact?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "forms_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forms_linked_appointment_type_id_fkey"
            columns: ["linked_appointment_type_id"]
            isOneToOne: false
            referencedRelation: "calendar_appointment_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forms_linked_calendar_id_fkey"
            columns: ["linked_calendar_id"]
            isOneToOne: false
            referencedRelation: "calendars"
            referencedColumns: ["id"]
          },
        ]
      }
      growth_actions: {
        Row: {
          client_id: string
          created_at: string
          created_by: string | null
          done_at: string | null
          due_date: string | null
          id: string
          is_private: boolean
          module: string
          note_id: string | null
          owner_user_id: string | null
          priority: string
          rule_key: string | null
          source: string
          status: string
          title: string
          updated_at: string
          why: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          created_by?: string | null
          done_at?: string | null
          due_date?: string | null
          id?: string
          is_private?: boolean
          module: string
          note_id?: string | null
          owner_user_id?: string | null
          priority?: string
          rule_key?: string | null
          source?: string
          status?: string
          title: string
          updated_at?: string
          why?: string | null
        }
        Update: {
          client_id?: string
          created_at?: string
          created_by?: string | null
          done_at?: string | null
          due_date?: string | null
          id?: string
          is_private?: boolean
          module?: string
          note_id?: string | null
          owner_user_id?: string | null
          priority?: string
          rule_key?: string | null
          source?: string
          status?: string
          title?: string
          updated_at?: string
          why?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "growth_actions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "growth_actions_note_id_fkey"
            columns: ["note_id"]
            isOneToOne: false
            referencedRelation: "growth_notes"
            referencedColumns: ["id"]
          },
        ]
      }
      growth_campaigns: {
        Row: {
          client_id: string
          created_at: string
          created_by: string | null
          end_date: string | null
          goal: string | null
          id: string
          is_private: boolean
          module: string
          name: string
          plan: string | null
          start_date: string | null
          status: string
          targets: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          created_by?: string | null
          end_date?: string | null
          goal?: string | null
          id?: string
          is_private?: boolean
          module: string
          name: string
          plan?: string | null
          start_date?: string | null
          status?: string
          targets?: string[]
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          created_by?: string | null
          end_date?: string | null
          goal?: string | null
          id?: string
          is_private?: boolean
          module?: string
          name?: string
          plan?: string | null
          start_date?: string | null
          status?: string
          targets?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "growth_campaigns_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      growth_competitors: {
        Row: {
          avg_rating: number | null
          client_id: string | null
          competitor_name: string | null
          created_at: string
          estimated_share_of_voice: number | null
          id: string
          notes: string | null
          review_count: number | null
        }
        ComputedFields: never
        Insert: {
          avg_rating?: number | null
          client_id?: string | null
          competitor_name?: string | null
          created_at?: string
          estimated_share_of_voice?: number | null
          id?: string
          notes?: string | null
          review_count?: number | null
        }
        Update: {
          avg_rating?: number | null
          client_id?: string | null
          competitor_name?: string | null
          created_at?: string
          estimated_share_of_voice?: number | null
          id?: string
          notes?: string | null
          review_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "growth_competitors_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      growth_notes: {
        Row: {
          author_user_id: string | null
          body: string
          client_id: string
          created_at: string
          id: string
          is_private: boolean
          kind: string
          meeting_date: string | null
          module: string
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_user_id?: string | null
          body?: string
          client_id: string
          created_at?: string
          id?: string
          is_private?: boolean
          kind?: string
          meeting_date?: string | null
          module?: string
          title?: string | null
          updated_at?: string
        }
        Update: {
          author_user_id?: string | null
          body?: string
          client_id?: string
          created_at?: string
          id?: string
          is_private?: boolean
          kind?: string
          meeting_date?: string | null
          module?: string
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "growth_notes_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      growth_opportunities: {
        Row: {
          assumptions: string | null
          client_id: string | null
          confidence_pct: number | null
          effort_level: string | null
          generated_at: string
          id: string
          narrative: string | null
          opportunity_type: string | null
          sized_revenue_expected: number | null
          sized_revenue_high: number | null
          sized_revenue_low: number | null
          status: string
          title: string | null
        }
        ComputedFields: never
        Insert: {
          assumptions?: string | null
          client_id?: string | null
          confidence_pct?: number | null
          effort_level?: string | null
          generated_at?: string
          id?: string
          narrative?: string | null
          opportunity_type?: string | null
          sized_revenue_expected?: number | null
          sized_revenue_high?: number | null
          sized_revenue_low?: number | null
          status?: string
          title?: string | null
        }
        Update: {
          assumptions?: string | null
          client_id?: string | null
          confidence_pct?: number | null
          effort_level?: string | null
          generated_at?: string
          id?: string
          narrative?: string | null
          opportunity_type?: string | null
          sized_revenue_expected?: number | null
          sized_revenue_high?: number | null
          sized_revenue_low?: number | null
          status?: string
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "growth_opportunities_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      growth_research: {
        Row: {
          angle: string | null
          approved_at: string | null
          approved_by: string | null
          audience: string | null
          client_id: string
          competitors: string | null
          created_at: string
          created_by: string | null
          hypothesis: string | null
          id: string
          is_private: boolean
          notes: string | null
          sources: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          angle?: string | null
          approved_at?: string | null
          approved_by?: string | null
          audience?: string | null
          client_id: string
          competitors?: string | null
          created_at?: string
          created_by?: string | null
          hypothesis?: string | null
          id?: string
          is_private?: boolean
          notes?: string | null
          sources?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          angle?: string | null
          approved_at?: string | null
          approved_by?: string | null
          audience?: string | null
          client_id?: string
          competitors?: string | null
          created_at?: string
          created_by?: string | null
          hypothesis?: string | null
          id?: string
          is_private?: boolean
          notes?: string | null
          sources?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "growth_research_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      growth_strategies: {
        Row: {
          category: string
          client_id: string | null
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          playbook: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          client_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          playbook?: string | null
          updated_at?: string
        }
        Update: {
          category?: string
          client_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          playbook?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "growth_strategies_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      growth_vault_items: {
        Row: {
          campaign_id: string | null
          clicks: number | null
          client_id: string
          compliance_approved_at: string | null
          compliance_approved_by: string | null
          compliance_status: string
          conversions: number | null
          copy: string | null
          created_at: string
          created_by: string | null
          drive_url: string | null
          id: string
          impressions: number | null
          kind: string
          landing_url: string | null
          leads: number | null
          media_path: string | null
          notes: string | null
          platform: string | null
          research_id: string | null
          source_post_id: string | null
          spend: number | null
          status: string
          strategy_id: string | null
          title: string
          updated_at: string
          visits: number | null
        }
        ComputedFields: never
        Insert: {
          campaign_id?: string | null
          clicks?: number | null
          client_id: string
          compliance_approved_at?: string | null
          compliance_approved_by?: string | null
          compliance_status?: string
          conversions?: number | null
          copy?: string | null
          created_at?: string
          created_by?: string | null
          drive_url?: string | null
          id?: string
          impressions?: number | null
          kind: string
          landing_url?: string | null
          leads?: number | null
          media_path?: string | null
          notes?: string | null
          platform?: string | null
          research_id?: string | null
          source_post_id?: string | null
          spend?: number | null
          status?: string
          strategy_id?: string | null
          title: string
          updated_at?: string
          visits?: number | null
        }
        Update: {
          campaign_id?: string | null
          clicks?: number | null
          client_id?: string
          compliance_approved_at?: string | null
          compliance_approved_by?: string | null
          compliance_status?: string
          conversions?: number | null
          copy?: string | null
          created_at?: string
          created_by?: string | null
          drive_url?: string | null
          id?: string
          impressions?: number | null
          kind?: string
          landing_url?: string | null
          leads?: number | null
          media_path?: string | null
          notes?: string | null
          platform?: string | null
          research_id?: string | null
          source_post_id?: string | null
          spend?: number | null
          status?: string
          strategy_id?: string | null
          title?: string
          updated_at?: string
          visits?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "growth_vault_items_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "ad_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "growth_vault_items_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "growth_vault_items_research_id_fkey"
            columns: ["research_id"]
            isOneToOne: false
            referencedRelation: "growth_research"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "growth_vault_items_source_post_id_fkey"
            columns: ["source_post_id"]
            isOneToOne: false
            referencedRelation: "social_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "growth_vault_items_strategy_id_fkey"
            columns: ["strategy_id"]
            isOneToOne: false
            referencedRelation: "growth_strategies"
            referencedColumns: ["id"]
          },
        ]
      }
      household_members: {
        Row: {
          contact_id: string
          created_at: string
          household_id: string
          id: string
          relationship_role: Database["public"]["Enums"]["household_relationship_role"]
        }
        ComputedFields: never
        Insert: {
          contact_id: string
          created_at?: string
          household_id: string
          id?: string
          relationship_role?: Database["public"]["Enums"]["household_relationship_role"]
        }
        Update: {
          contact_id?: string
          created_at?: string
          household_id?: string
          id?: string
          relationship_role?: Database["public"]["Enums"]["household_relationship_role"]
        }
        Relationships: [
          {
            foreignKeyName: "household_members_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "household_members_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      households: {
        Row: {
          client_id: string
          created_at: string
          household_name: string
          id: string
          last_review_completed_at: string | null
          next_review_due_at: string | null
          primary_advisor_user_id: string | null
          review_cadence: Database["public"]["Enums"]["household_review_cadence"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          household_name: string
          id?: string
          last_review_completed_at?: string | null
          next_review_due_at?: string | null
          primary_advisor_user_id?: string | null
          review_cadence?: Database["public"]["Enums"]["household_review_cadence"]
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          household_name?: string
          id?: string
          last_review_completed_at?: string | null
          next_review_due_at?: string | null
          primary_advisor_user_id?: string | null
          review_cadence?: Database["public"]["Enums"]["household_review_cadence"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "households_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      implementation_request_events: {
        Row: {
          client_id: string
          created_at: string
          created_by: string | null
          event_summary: string | null
          event_type: string
          id: string
          request_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          created_by?: string | null
          event_summary?: string | null
          event_type: string
          id?: string
          request_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          created_by?: string | null
          event_summary?: string | null
          event_type?: string
          id?: string
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "implementation_request_events_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "implementation_request_events_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "implementation_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      implementation_requests: {
        Row: {
          assigned_admin_user_id: string | null
          client_id: string
          created_at: string
          default_monthly_fee: number | null
          default_setup_fee: number | null
          id: string
          internal_notes: string | null
          package_id: string | null
          package_name: string | null
          projected_annual: number | null
          projected_monthly: number | null
          recommendation_id: string | null
          recommendation_key: string | null
          recommendation_name: string | null
          related_contact_id: string | null
          related_deal_id: string | null
          request_message: string | null
          request_status: string
          request_type: string
          requested_by_user_id: string | null
          updated_at: string
          urgency_level: string
        }
        ComputedFields: never
        Insert: {
          assigned_admin_user_id?: string | null
          client_id: string
          created_at?: string
          default_monthly_fee?: number | null
          default_setup_fee?: number | null
          id?: string
          internal_notes?: string | null
          package_id?: string | null
          package_name?: string | null
          projected_annual?: number | null
          projected_monthly?: number | null
          recommendation_id?: string | null
          recommendation_key?: string | null
          recommendation_name?: string | null
          related_contact_id?: string | null
          related_deal_id?: string | null
          request_message?: string | null
          request_status?: string
          request_type?: string
          requested_by_user_id?: string | null
          updated_at?: string
          urgency_level?: string
        }
        Update: {
          assigned_admin_user_id?: string | null
          client_id?: string
          created_at?: string
          default_monthly_fee?: number | null
          default_setup_fee?: number | null
          id?: string
          internal_notes?: string | null
          package_id?: string | null
          package_name?: string | null
          projected_annual?: number | null
          projected_monthly?: number | null
          recommendation_id?: string | null
          recommendation_key?: string | null
          recommendation_name?: string | null
          related_contact_id?: string | null
          related_deal_id?: string | null
          request_message?: string | null
          request_status?: string
          request_type?: string
          requested_by_user_id?: string | null
          updated_at?: string
          urgency_level?: string
        }
        Relationships: [
          {
            foreignKeyName: "implementation_requests_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "implementation_requests_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "offer_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "implementation_requests_related_contact_id_fkey"
            columns: ["related_contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "implementation_requests_related_deal_id_fkey"
            columns: ["related_deal_id"]
            isOneToOne: false
            referencedRelation: "crm_deals"
            referencedColumns: ["id"]
          },
        ]
      }
      implementation_tasks: {
        Row: {
          assigned_to: string | null
          blocked_by: string | null
          category: string
          client_id: string
          completed_at: string | null
          completed_by: string | null
          created_at: string
          due_date: string | null
          id: string
          internal_notes: string | null
          priority: string
          source_profile: string | null
          source_setup_item_id: string | null
          task_key: string
          task_label: string
          task_status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          blocked_by?: string | null
          category?: string
          client_id: string
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          internal_notes?: string | null
          priority?: string
          source_profile?: string | null
          source_setup_item_id?: string | null
          task_key: string
          task_label: string
          task_status?: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          blocked_by?: string | null
          category?: string
          client_id?: string
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          internal_notes?: string | null
          priority?: string
          source_profile?: string | null
          source_setup_item_id?: string | null
          task_key?: string
          task_label?: string
          task_status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "implementation_tasks_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "implementation_tasks_source_setup_item_id_fkey"
            columns: ["source_setup_item_id"]
            isOneToOne: false
            referencedRelation: "client_setup_items"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_line_items: {
        Row: {
          created_at: string
          id: string
          invoice_id: string
          item_description: string | null
          item_name: string
          item_type: string | null
          quantity: number | null
          total_price: number | null
          unit_price: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          invoice_id: string
          item_description?: string | null
          item_name: string
          item_type?: string | null
          quantity?: number | null
          total_price?: number | null
          unit_price?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          invoice_id?: string
          item_description?: string | null
          item_name?: string
          item_type?: string | null
          quantity?: number | null
          total_price?: number | null
          unit_price?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_line_items_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          amount_paid: number | null
          billing_account_id: string
          client_id: string
          created_at: string
          deal_id: string | null
          due_date: string | null
          failed_at: string | null
          failure_notification_sent: boolean
          failure_reason: string | null
          id: string
          invoice_number: string
          invoice_status: string
          invoice_type: string
          issued_at: string | null
          paid_at: string | null
          payment_confirmation_sent: boolean
          payment_link_url: string | null
          payment_method: string | null
          payment_notes: string | null
          period_end: string | null
          period_start: string | null
          proposal_id: string | null
          provisioned_client_id: string | null
          sent_at: string | null
          stripe_checkout_session_id: string | null
          stripe_payment_intent_id: string | null
          subscription_id: string | null
          subtotal_amount: number | null
          tax_amount: number | null
          total_amount: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_paid?: number | null
          billing_account_id: string
          client_id: string
          created_at?: string
          deal_id?: string | null
          due_date?: string | null
          failed_at?: string | null
          failure_notification_sent?: boolean
          failure_reason?: string | null
          id?: string
          invoice_number: string
          invoice_status?: string
          invoice_type?: string
          issued_at?: string | null
          paid_at?: string | null
          payment_confirmation_sent?: boolean
          payment_link_url?: string | null
          payment_method?: string | null
          payment_notes?: string | null
          period_end?: string | null
          period_start?: string | null
          proposal_id?: string | null
          provisioned_client_id?: string | null
          sent_at?: string | null
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          subscription_id?: string | null
          subtotal_amount?: number | null
          tax_amount?: number | null
          total_amount?: number | null
          updated_at?: string
        }
        Update: {
          amount_paid?: number | null
          billing_account_id?: string
          client_id?: string
          created_at?: string
          deal_id?: string | null
          due_date?: string | null
          failed_at?: string | null
          failure_notification_sent?: boolean
          failure_reason?: string | null
          id?: string
          invoice_number?: string
          invoice_status?: string
          invoice_type?: string
          issued_at?: string | null
          paid_at?: string | null
          payment_confirmation_sent?: boolean
          payment_link_url?: string | null
          payment_method?: string | null
          payment_notes?: string | null
          period_end?: string | null
          period_start?: string | null
          proposal_id?: string | null
          provisioned_client_id?: string | null
          sent_at?: string | null
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          subscription_id?: string | null
          subtotal_amount?: number | null
          tax_amount?: number | null
          total_amount?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoices_billing_account_id_fkey"
            columns: ["billing_account_id"]
            isOneToOne: false
            referencedRelation: "billing_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "crm_deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_provisioned_client_id_fkey"
            columns: ["provisioned_client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      labor_cost_records: {
        Row: {
          client_id: string
          created_at: string
          entry_date: string
          hourly_cost_rate: number
          hours: number
          id: string
          labor_category: string | null
          linked_module: string | null
          linked_record_id: string | null
          time_entry_id: string | null
          total_labor_cost: number
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          entry_date?: string
          hourly_cost_rate?: number
          hours?: number
          id?: string
          labor_category?: string | null
          linked_module?: string | null
          linked_record_id?: string | null
          time_entry_id?: string | null
          total_labor_cost?: number
          worker_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          entry_date?: string
          hourly_cost_rate?: number
          hours?: number
          id?: string
          labor_category?: string | null
          linked_module?: string | null
          linked_record_id?: string | null
          time_entry_id?: string | null
          total_labor_cost?: number
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "labor_cost_records_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "labor_cost_records_time_entry_id_fkey"
            columns: ["time_entry_id"]
            isOneToOne: false
            referencedRelation: "time_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "labor_cost_records_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_notes: {
        Row: {
          author: string | null
          author_name: string | null
          body: string
          category: string
          client_id: string | null
          corrects: string | null
          created_at: string
          external_id: string | null
          household_id: string | null
          id: string
          lead_id: string | null
          occurred_at: string
          pinned: boolean
          source: string
        }
        ComputedFields: never
        Insert: {
          author?: string | null
          author_name?: string | null
          body: string
          category?: string
          client_id?: string | null
          corrects?: string | null
          created_at?: string
          external_id?: string | null
          household_id?: string | null
          id?: string
          lead_id?: string | null
          occurred_at?: string
          pinned?: boolean
          source?: string
        }
        Update: {
          author?: string | null
          author_name?: string | null
          body?: string
          category?: string
          client_id?: string | null
          corrects?: string | null
          created_at?: string
          external_id?: string | null
          household_id?: string | null
          id?: string
          lead_id?: string | null
          occurred_at?: string
          pinned?: boolean
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_notes_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_notes_corrects_fkey"
            columns: ["corrects"]
            isOneToOne: false
            referencedRelation: "lead_notes"
            referencedColumns: ["id"]
          },
        ]
      }
      lifecycle_send_logs: {
        Row: {
          action: string
          artifact_id: string | null
          artifact_type: string
          client_id: string
          created_at: string
          id: string
          method: string | null
          notes: string | null
          recipient_email: string | null
          sent_by: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          artifact_id?: string | null
          artifact_type: string
          client_id: string
          created_at?: string
          id?: string
          method?: string | null
          notes?: string | null
          recipient_email?: string | null
          sent_by?: string | null
        }
        Update: {
          action?: string
          artifact_id?: string | null
          artifact_type?: string
          client_id?: string
          created_at?: string
          id?: string
          method?: string | null
          notes?: string | null
          recipient_email?: string | null
          sent_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lifecycle_send_logs_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_content_templates: {
        Row: {
          category: string
          created_at: string
          id: string
          is_active: boolean
          material_type: string
          template_text: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          id?: string
          is_active?: boolean
          material_type: string
          template_text: string
          title: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          is_active?: boolean
          material_type?: string
          template_text?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      marketing_disclosures: {
        Row: {
          client_id: string
          created_at: string
          disclosure_text: string
          disclosure_type: Database["public"]["Enums"]["marketing_disclosure_type"]
          id: string
          is_required: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          disclosure_text: string
          disclosure_type?: Database["public"]["Enums"]["marketing_disclosure_type"]
          id?: string
          is_required?: boolean
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          disclosure_text?: string
          disclosure_type?: Database["public"]["Enums"]["marketing_disclosure_type"]
          id?: string
          is_required?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      marketing_material_versions: {
        Row: {
          client_id: string
          content_snapshot: NonNullable<Json>
          created_at: string
          disclosure_ids: string[]
          id: string
          material_id: string
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["marketing_material_status"]
          submitted_at: string
          submitted_by: string | null
          version_number: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          content_snapshot?: NonNullable<Json>
          created_at?: string
          disclosure_ids?: string[]
          id?: string
          material_id: string
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["marketing_material_status"]
          submitted_at?: string
          submitted_by?: string | null
          version_number: number
        }
        Update: {
          client_id?: string
          content_snapshot?: NonNullable<Json>
          created_at?: string
          disclosure_ids?: string[]
          id?: string
          material_id?: string
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["marketing_material_status"]
          submitted_at?: string
          submitted_by?: string | null
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "marketing_material_versions_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "marketing_materials"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_materials: {
        Row: {
          client_id: string
          compliance_flags: NonNullable<Json>
          content_text: string | null
          content_url: string | null
          created_at: string
          created_by: string | null
          current_version_id: string | null
          has_testimonial: boolean
          id: string
          material_type: Database["public"]["Enums"]["marketing_material_type"]
          related_social_post_id: string | null
          status: Database["public"]["Enums"]["marketing_material_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          compliance_flags?: NonNullable<Json>
          content_text?: string | null
          content_url?: string | null
          created_at?: string
          created_by?: string | null
          current_version_id?: string | null
          has_testimonial?: boolean
          id?: string
          material_type?: Database["public"]["Enums"]["marketing_material_type"]
          related_social_post_id?: string | null
          status?: Database["public"]["Enums"]["marketing_material_status"]
          title: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          compliance_flags?: NonNullable<Json>
          content_text?: string | null
          content_url?: string | null
          created_at?: string
          created_by?: string | null
          current_version_id?: string | null
          has_testimonial?: boolean
          id?: string
          material_type?: Database["public"]["Enums"]["marketing_material_type"]
          related_social_post_id?: string | null
          status?: Database["public"]["Enums"]["marketing_material_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketing_materials_related_social_post_id_fkey"
            columns: ["related_social_post_id"]
            isOneToOne: false
            referencedRelation: "social_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_substantiation_files: {
        Row: {
          claim_text: string
          client_id: string
          file_url: string | null
          id: string
          material_id: string
          uploaded_at: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          claim_text: string
          client_id: string
          file_url?: string | null
          id?: string
          material_id: string
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Update: {
          claim_text?: string
          client_id?: string
          file_url?: string | null
          id?: string
          material_id?: string
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "marketing_substantiation_files_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "marketing_materials"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting_intelligence: {
        Row: {
          action_items: Json | null
          client_id: string
          contact_id: string | null
          created_at: string
          duration_minutes: number | null
          external_meeting_id: string | null
          follow_up_date: string | null
          id: string
          interests: Json | null
          meeting_date: string | null
          next_steps: Json | null
          notetaker_vendor: string | null
          objections: Json | null
          scanned_for_opportunities: boolean
          score: number | null
          sentiment: string | null
          summary: string | null
          title: string
          transcript: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action_items?: Json | null
          client_id: string
          contact_id?: string | null
          created_at?: string
          duration_minutes?: number | null
          external_meeting_id?: string | null
          follow_up_date?: string | null
          id?: string
          interests?: Json | null
          meeting_date?: string | null
          next_steps?: Json | null
          notetaker_vendor?: string | null
          objections?: Json | null
          scanned_for_opportunities?: boolean
          score?: number | null
          sentiment?: string | null
          summary?: string | null
          title: string
          transcript?: string | null
          updated_at?: string
        }
        Update: {
          action_items?: Json | null
          client_id?: string
          contact_id?: string | null
          created_at?: string
          duration_minutes?: number | null
          external_meeting_id?: string | null
          follow_up_date?: string | null
          id?: string
          interests?: Json | null
          meeting_date?: string | null
          next_steps?: Json | null
          notetaker_vendor?: string | null
          objections?: Json | null
          scanned_for_opportunities?: boolean
          score?: number | null
          sentiment?: string | null
          summary?: string | null
          title?: string
          transcript?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "meeting_intelligence_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meeting_intelligence_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting_intelligence_access: {
        Row: {
          can_view_ai_actions: boolean
          can_view_recordings: boolean
          can_view_summaries: boolean
          can_view_transcripts: boolean
          client_id: string
          created_at: string
          id: string
          scope_type: string
          updated_at: string
          workspace_user_id: string
        }
        ComputedFields: never
        Insert: {
          can_view_ai_actions?: boolean
          can_view_recordings?: boolean
          can_view_summaries?: boolean
          can_view_transcripts?: boolean
          client_id: string
          created_at?: string
          id?: string
          scope_type?: string
          updated_at?: string
          workspace_user_id: string
        }
        Update: {
          can_view_ai_actions?: boolean
          can_view_recordings?: boolean
          can_view_summaries?: boolean
          can_view_transcripts?: boolean
          client_id?: string
          created_at?: string
          id?: string
          scope_type?: string
          updated_at?: string
          workspace_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meeting_intelligence_access_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meeting_intelligence_access_workspace_user_id_fkey"
            columns: ["workspace_user_id"]
            isOneToOne: true
            referencedRelation: "workspace_users"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting_notetaker_configs: {
        Row: {
          client_id: string
          created_at: string
          id: string
          is_active: boolean
          updated_at: string
          vendor_name: string
          webhook_secret: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          updated_at?: string
          vendor_name?: string
          webhook_secret: string
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          updated_at?: string
          vendor_name?: string
          webhook_secret?: string
        }
        Relationships: [
          {
            foreignKeyName: "meeting_notetaker_configs_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting_reminders: {
        Row: {
          channel: string
          created_at: string
          error_message: string | null
          id: string
          message_content: string | null
          metadata: Json | null
          prospect_id: string
          reminder_type: string
          scheduled_at: string | null
          sent_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          created_at?: string
          error_message?: string | null
          id?: string
          message_content?: string | null
          metadata?: Json | null
          prospect_id: string
          reminder_type: string
          scheduled_at?: string | null
          sent_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          channel?: string
          created_at?: string
          error_message?: string | null
          id?: string
          message_content?: string | null
          metadata?: Json | null
          prospect_id?: string
          reminder_type?: string
          scheduled_at?: string | null
          sent_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "meeting_reminders_prospect_id_fkey"
            columns: ["prospect_id"]
            isOneToOne: false
            referencedRelation: "prospects"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting_status: {
        Row: {
          assets_sent: boolean | null
          assigned_salesman: string | null
          audit_link: string | null
          audit_ready: boolean | null
          cancellation_reason: string | null
          cancellation_token: string | null
          confirmation_sent: boolean | null
          created_at: string
          demo_app_link: string | null
          demo_app_ready: boolean | null
          demo_website_link: string | null
          demo_website_ready: boolean | null
          id: string
          meeting_date: string | null
          new_requested_date: string | null
          prospect_id: string
          reminder_24h_sent: boolean | null
          reminder_30m_sent: boolean | null
          reminder_3h_sent: boolean | null
          reschedule_requested: boolean | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assets_sent?: boolean | null
          assigned_salesman?: string | null
          audit_link?: string | null
          audit_ready?: boolean | null
          cancellation_reason?: string | null
          cancellation_token?: string | null
          confirmation_sent?: boolean | null
          created_at?: string
          demo_app_link?: string | null
          demo_app_ready?: boolean | null
          demo_website_link?: string | null
          demo_website_ready?: boolean | null
          id?: string
          meeting_date?: string | null
          new_requested_date?: string | null
          prospect_id: string
          reminder_24h_sent?: boolean | null
          reminder_30m_sent?: boolean | null
          reminder_3h_sent?: boolean | null
          reschedule_requested?: boolean | null
          status?: string
          updated_at?: string
        }
        Update: {
          assets_sent?: boolean | null
          assigned_salesman?: string | null
          audit_link?: string | null
          audit_ready?: boolean | null
          cancellation_reason?: string | null
          cancellation_token?: string | null
          confirmation_sent?: boolean | null
          created_at?: string
          demo_app_link?: string | null
          demo_app_ready?: boolean | null
          demo_website_link?: string | null
          demo_website_ready?: boolean | null
          id?: string
          meeting_date?: string | null
          new_requested_date?: string | null
          prospect_id?: string
          reminder_24h_sent?: boolean | null
          reminder_30m_sent?: boolean | null
          reminder_3h_sent?: boolean | null
          reschedule_requested?: boolean | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "meeting_status_prospect_id_fkey"
            columns: ["prospect_id"]
            isOneToOne: false
            referencedRelation: "prospects"
            referencedColumns: ["id"]
          },
        ]
      }
      message_send_log: {
        Row: {
          channel: string
          client_id: string | null
          created_at: string
          error_message: string | null
          id: string
          message_body: string | null
          metadata: Json | null
          prospect_id: string | null
          recipient: string
          status: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          client_id?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          message_body?: string | null
          metadata?: Json | null
          prospect_id?: string | null
          recipient: string
          status?: string
          template_name: string
        }
        Update: {
          channel?: string
          client_id?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          message_body?: string | null
          metadata?: Json | null
          prospect_id?: string | null
          recipient?: string
          status?: string
          template_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_send_log_prospect_id_fkey"
            columns: ["prospect_id"]
            isOneToOne: false
            referencedRelation: "prospects"
            referencedColumns: ["id"]
          },
        ]
      }
      message_templates: {
        Row: {
          body_template: string
          channel: string
          client_id: string | null
          created_at: string | null
          created_by: string | null
          id: string
          is_active: boolean | null
          subject_template: string | null
          template_category: string
          template_name: string
          template_scope_type: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          body_template?: string
          channel?: string
          client_id?: string | null
          created_at?: string | null
          created_by?: string | null
          id?: string
          is_active?: boolean | null
          subject_template?: string | null
          template_category?: string
          template_name: string
          template_scope_type?: string
          updated_at?: string | null
        }
        Update: {
          body_template?: string
          channel?: string
          client_id?: string | null
          created_at?: string | null
          created_by?: string | null
          id?: string
          is_active?: boolean | null
          subject_template?: string | null
          template_category?: string
          template_name?: string
          template_scope_type?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "message_templates_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_alert_marks: {
        Row: {
          at: string
          key: string
        }
        ComputedFields: never
        Insert: {
          at?: string
          key: string
        }
        Update: {
          at?: string
          key?: string
        }
        Relationships: []
      }
      nl_attributed_revenue: {
        Row: {
          client_id: string | null
          client_started_on: string
          created_at: string
          deal_id: string
          entered_by: string | null
          entry_kind: string
          id: string
          month: string
          new_client_label: string
          revenue: number
          source: string | null
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          client_started_on: string
          created_at?: string
          deal_id: string
          entered_by?: string | null
          entry_kind?: string
          id?: string
          month: string
          new_client_label: string
          revenue: number
          source?: string | null
        }
        Update: {
          client_id?: string | null
          client_started_on?: string
          created_at?: string
          deal_id?: string
          entered_by?: string | null
          entry_kind?: string
          id?: string
          month?: string
          new_client_label?: string
          revenue?: number
          source?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nl_attributed_revenue_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nl_attributed_revenue_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "crm_deals"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_bank_holidays: {
        Row: {
          d: string
          name: string
        }
        ComputedFields: never
        Insert: {
          d: string
          name: string
        }
        Update: {
          d?: string
          name?: string
        }
        Relationships: []
      }
      nl_bdr_dial_log: {
        Row: {
          bdr_user_id: string
          created_at: string
          dialed_at: string
          id: string
          lead_id: string
        }
        ComputedFields: never
        Insert: {
          bdr_user_id: string
          created_at?: string
          dialed_at?: string
          id?: string
          lead_id: string
        }
        Update: {
          bdr_user_id?: string
          created_at?: string
          dialed_at?: string
          id?: string
          lead_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nl_bdr_dial_log_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "nl_bdr_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_bdr_leads: {
        Row: {
          booking_link: string | null
          booking_link_is_owner: boolean | null
          booking_platform: string | null
          booking_system_checked_at: string | null
          booking_system_exists: boolean | null
          booking_system_methods: string[]
          booking_system_platform: string | null
          business_name: string
          callback_at: string | null
          callback_set_at: string | null
          called: boolean
          city: string | null
          city_normalized: string | null
          client_id: string | null
          closed_out_at: string | null
          closed_out_reason: string | null
          crd: string | null
          created_at: string
          crm_contact_id: string | null
          crm_deal_id: string | null
          customer_notes: string | null
          dead_at: string | null
          dead_meetings: number | null
          dead_reason: string | null
          dead_stage: string | null
          dialed_at: string | null
          dialer_bookable: boolean | null
          email: string | null
          estimated_annual_value: number | null
          front_desk_phone: string | null
          front_desk_phone_normalized: string | null
          has_booking_system: boolean | null
          has_sales_team: boolean | null
          id: string
          intake: Json | null
          lead_source: string
          list_name: string | null
          logo_url: string | null
          meeting_booked: string | null
          modules_of_interest: string[] | null
          name_normalized: string | null
          niche: string | null
          notes: string | null
          objection_category: string | null
          outcome_history: NonNullable<Json>
          outreach_channel: string | null
          outreach_template_id: string | null
          owner_booking_link: string | null
          owner_booking_link_send_ready: string | null
          owner_calendar_confirmed: boolean | null
          owner_direct_phone: string | null
          owner_direct_phone_normalized: string | null
          owner_name: string | null
          phone: string | null
          phone_normalized: string | null
          phone_type: string | null
          pipeline_stage: string | null
          pool_firm_id: string | null
          provisioned_client_id: string | null
          released_at: string | null
          sales_team_size: string | null
          search_id: string | null
          self_booking_widget_non_owner: boolean | null
          signal_closed_at: string | null
          signal_closed_reason: string | null
          signal_lane: string | null
          signal_list: string | null
          signal_origins: string[] | null
          signal_pool_id: string | null
          signal_tier: string | null
          skipped_discovery: boolean
          source_type: string | null
          state: string | null
          status: string
          street_address: string | null
          unattended_return_stage: string | null
          unattended_since: string | null
          unattended_warned_at: string | null
          updated_at: string
          user_id: string
          website: string | null
          website_host: string | null
          why_now: string | null
        }
        ComputedFields: never
        Insert: {
          booking_link?: string | null
          booking_link_is_owner?: boolean | null
          booking_platform?: string | null
          booking_system_checked_at?: string | null
          booking_system_exists?: boolean | null
          booking_system_methods?: string[]
          booking_system_platform?: string | null
          business_name: string
          callback_at?: string | null
          callback_set_at?: string | null
          called?: boolean
          city?: string | null
          city_normalized?: never
          client_id?: string | null
          closed_out_at?: string | null
          closed_out_reason?: string | null
          crd?: string | null
          created_at?: string
          crm_contact_id?: string | null
          crm_deal_id?: string | null
          customer_notes?: string | null
          dead_at?: string | null
          dead_meetings?: number | null
          dead_reason?: string | null
          dead_stage?: string | null
          dialed_at?: string | null
          dialer_bookable?: boolean | null
          email?: string | null
          estimated_annual_value?: number | null
          front_desk_phone?: string | null
          front_desk_phone_normalized?: string | null
          has_booking_system?: boolean | null
          has_sales_team?: boolean | null
          id?: string
          intake?: Json | null
          lead_source?: string
          list_name?: string | null
          logo_url?: string | null
          meeting_booked?: string | null
          modules_of_interest?: string[] | null
          name_normalized?: never
          niche?: string | null
          notes?: string | null
          objection_category?: string | null
          outcome_history?: NonNullable<Json>
          outreach_channel?: string | null
          outreach_template_id?: string | null
          owner_booking_link?: string | null
          owner_booking_link_send_ready?: string | null
          owner_calendar_confirmed?: boolean | null
          owner_direct_phone?: string | null
          owner_direct_phone_normalized?: string | null
          owner_name?: string | null
          phone?: string | null
          phone_normalized?: string | null
          phone_type?: string | null
          pipeline_stage?: string | null
          pool_firm_id?: string | null
          provisioned_client_id?: string | null
          released_at?: string | null
          sales_team_size?: string | null
          search_id?: string | null
          self_booking_widget_non_owner?: boolean | null
          signal_closed_at?: string | null
          signal_closed_reason?: string | null
          signal_lane?: string | null
          signal_list?: string | null
          signal_origins?: string[] | null
          signal_pool_id?: string | null
          signal_tier?: string | null
          skipped_discovery?: boolean
          source_type?: string | null
          state?: string | null
          status?: string
          street_address?: string | null
          unattended_return_stage?: string | null
          unattended_since?: string | null
          unattended_warned_at?: string | null
          updated_at?: string
          user_id: string
          website?: string | null
          website_host?: string | null
          why_now?: string | null
        }
        Update: {
          booking_link?: string | null
          booking_link_is_owner?: boolean | null
          booking_platform?: string | null
          booking_system_checked_at?: string | null
          booking_system_exists?: boolean | null
          booking_system_methods?: string[]
          booking_system_platform?: string | null
          business_name?: string
          callback_at?: string | null
          callback_set_at?: string | null
          called?: boolean
          city?: string | null
          city_normalized?: never
          client_id?: string | null
          closed_out_at?: string | null
          closed_out_reason?: string | null
          crd?: string | null
          created_at?: string
          crm_contact_id?: string | null
          crm_deal_id?: string | null
          customer_notes?: string | null
          dead_at?: string | null
          dead_meetings?: number | null
          dead_reason?: string | null
          dead_stage?: string | null
          dialed_at?: string | null
          dialer_bookable?: boolean | null
          email?: string | null
          estimated_annual_value?: number | null
          front_desk_phone?: string | null
          front_desk_phone_normalized?: string | null
          has_booking_system?: boolean | null
          has_sales_team?: boolean | null
          id?: string
          intake?: Json | null
          lead_source?: string
          list_name?: string | null
          logo_url?: string | null
          meeting_booked?: string | null
          modules_of_interest?: string[] | null
          name_normalized?: never
          niche?: string | null
          notes?: string | null
          objection_category?: string | null
          outcome_history?: NonNullable<Json>
          outreach_channel?: string | null
          outreach_template_id?: string | null
          owner_booking_link?: string | null
          owner_booking_link_send_ready?: string | null
          owner_calendar_confirmed?: boolean | null
          owner_direct_phone?: string | null
          owner_direct_phone_normalized?: string | null
          owner_name?: string | null
          phone?: string | null
          phone_normalized?: string | null
          phone_type?: string | null
          pipeline_stage?: string | null
          pool_firm_id?: string | null
          provisioned_client_id?: string | null
          released_at?: string | null
          sales_team_size?: string | null
          search_id?: string | null
          self_booking_widget_non_owner?: boolean | null
          signal_closed_at?: string | null
          signal_closed_reason?: string | null
          signal_lane?: string | null
          signal_list?: string | null
          signal_origins?: string[] | null
          signal_pool_id?: string | null
          signal_tier?: string | null
          skipped_discovery?: boolean
          source_type?: string | null
          state?: string | null
          status?: string
          street_address?: string | null
          unattended_return_stage?: string | null
          unattended_since?: string | null
          unattended_warned_at?: string | null
          updated_at?: string
          user_id?: string
          website?: string | null
          website_host?: string | null
          why_now?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nl_bdr_leads_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nl_bdr_leads_crm_contact_id_fkey"
            columns: ["crm_contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nl_bdr_leads_crm_deal_id_fkey"
            columns: ["crm_deal_id"]
            isOneToOne: false
            referencedRelation: "crm_deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nl_bdr_leads_pool_firm_id_fkey"
            columns: ["pool_firm_id"]
            isOneToOne: false
            referencedRelation: "nl_lead_pool_firms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nl_bdr_leads_provisioned_client_id_fkey"
            columns: ["provisioned_client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_bdr_objections: {
        Row: {
          business_name: string | null
          created_at: string
          id: string
          lead_id: string
          meeting_kind: string | null
          objection_category: string
          outcome_logged: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          business_name?: string | null
          created_at?: string
          id?: string
          lead_id: string
          meeting_kind?: string | null
          objection_category: string
          outcome_logged?: string | null
          user_id: string
        }
        Update: {
          business_name?: string | null
          created_at?: string
          id?: string
          lead_id?: string
          meeting_kind?: string | null
          objection_category?: string
          outcome_logged?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nl_bdr_objections_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "nl_bdr_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_billing_events: {
        Row: {
          created_at: string
          deal_id: string | null
          dedupe_key: string | null
          detail: Json | null
          id: string
          kind: string
          schedule_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deal_id?: string | null
          dedupe_key?: string | null
          detail?: Json | null
          id?: string
          kind: string
          schedule_id?: string | null
        }
        Update: {
          created_at?: string
          deal_id?: string | null
          dedupe_key?: string | null
          detail?: Json | null
          id?: string
          kind?: string
          schedule_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nl_billing_events_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "crm_deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nl_billing_events_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "nl_billing_schedule"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_billing_schedule: {
        Row: {
          amount: number | null
          attempts: number
          client_id: string | null
          covers: string | null
          created_at: string
          deal_id: string
          due_date: string
          failure_reason: string | null
          id: string
          invoice_id: string | null
          kind: string
          label: string | null
          last_attempt_at: string | null
          method: string
          next_retry_at: string | null
          paid_at: string | null
          paid_marked_by: string | null
          period_end: string | null
          period_start: string | null
          reminders_sent: NonNullable<Json>
          status: string
          stripe_checkout_session_id: string | null
          stripe_payment_intent_id: string | null
          tax_amount: number
          updated_at: string
          wire_amount_received: number | null
          wire_confirmation: string | null
          wire_note: string | null
          wire_received_on: string | null
          wire_reference: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          attempts?: number
          client_id?: string | null
          covers?: string | null
          created_at?: string
          deal_id: string
          due_date: string
          failure_reason?: string | null
          id?: string
          invoice_id?: string | null
          kind: string
          label?: string | null
          last_attempt_at?: string | null
          method: string
          next_retry_at?: string | null
          paid_at?: string | null
          paid_marked_by?: string | null
          period_end?: string | null
          period_start?: string | null
          reminders_sent?: NonNullable<Json>
          status?: string
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          tax_amount?: number
          updated_at?: string
          wire_amount_received?: number | null
          wire_confirmation?: string | null
          wire_note?: string | null
          wire_received_on?: string | null
          wire_reference?: string | null
        }
        Update: {
          amount?: number | null
          attempts?: number
          client_id?: string | null
          covers?: string | null
          created_at?: string
          deal_id?: string
          due_date?: string
          failure_reason?: string | null
          id?: string
          invoice_id?: string | null
          kind?: string
          label?: string | null
          last_attempt_at?: string | null
          method?: string
          next_retry_at?: string | null
          paid_at?: string | null
          paid_marked_by?: string | null
          period_end?: string | null
          period_start?: string | null
          reminders_sent?: NonNullable<Json>
          status?: string
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          tax_amount?: number
          updated_at?: string
          wire_amount_received?: number | null
          wire_confirmation?: string | null
          wire_note?: string | null
          wire_received_on?: string | null
          wire_reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nl_billing_schedule_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nl_billing_schedule_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "crm_deals"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_certifications: {
        Row: {
          answers_snapshot: Json | null
          attempt_number: number
          completed_at: string
          id: string
          passed: boolean
          questions_snapshot: Json | null
          score: number
          user_id: string
          weak_modules: Json | null
        }
        ComputedFields: never
        Insert: {
          answers_snapshot?: Json | null
          attempt_number?: number
          completed_at?: string
          id?: string
          passed?: boolean
          questions_snapshot?: Json | null
          score?: number
          user_id: string
          weak_modules?: Json | null
        }
        Update: {
          answers_snapshot?: Json | null
          attempt_number?: number
          completed_at?: string
          id?: string
          passed?: boolean
          questions_snapshot?: Json | null
          score?: number
          user_id?: string
          weak_modules?: Json | null
        }
        Relationships: []
      }
      nl_closer_commission_owed: {
        Row: {
          amount: number | null
          client_name: string | null
          created_at: string
          deal_id: string
          id: string
          kind: string
          notified_at: string | null
          paid_by: string | null
          paid_note: string | null
          paid_on: string | null
          payment_amount: number | null
          payment_label: string | null
          payment_received_on: string | null
          salesman_name: string | null
          salesman_user_id: string | null
          schedule_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          client_name?: string | null
          created_at?: string
          deal_id: string
          id?: string
          kind: string
          notified_at?: string | null
          paid_by?: string | null
          paid_note?: string | null
          paid_on?: string | null
          payment_amount?: number | null
          payment_label?: string | null
          payment_received_on?: string | null
          salesman_name?: string | null
          salesman_user_id?: string | null
          schedule_id?: string | null
          status?: string
        }
        Update: {
          amount?: number | null
          client_name?: string | null
          created_at?: string
          deal_id?: string
          id?: string
          kind?: string
          notified_at?: string | null
          paid_by?: string | null
          paid_note?: string | null
          paid_on?: string | null
          payment_amount?: number | null
          payment_label?: string | null
          payment_received_on?: string | null
          salesman_name?: string | null
          salesman_user_id?: string | null
          schedule_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "nl_closer_commission_owed_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "crm_deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nl_closer_commission_owed_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: true
            referencedRelation: "nl_billing_schedule"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_closer_commission_terms: {
        Row: {
          deal_id: string
          monthly_amount: number | null
          setup_amount: number | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          deal_id: string
          monthly_amount?: number | null
          setup_amount?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          deal_id?: string
          monthly_amount?: number | null
          setup_amount?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nl_closer_commission_terms_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: true
            referencedRelation: "crm_deals"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_coaching_notes: {
        Row: {
          author_id: string
          created_at: string
          id: string
          note: string
          rep_user_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string
          created_at?: string
          id?: string
          note: string
          rep_user_id: string
        }
        Update: {
          author_id?: string
          created_at?: string
          id?: string
          note?: string
          rep_user_id?: string
        }
        Relationships: []
      }
      nl_commission_client_payments: {
        Row: {
          amount: number
          bank_reference: string | null
          billing_schedule_id: string | null
          cleared_on: string
          created_at: string
          created_by: string | null
          id: string
          installment_no: number
          method: string
          received_on: string
          refund_reason: string | null
          refunded_at: string | null
          sale_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          bank_reference?: string | null
          billing_schedule_id?: string | null
          cleared_on: string
          created_at?: string
          created_by?: string | null
          id?: string
          installment_no?: number
          method: string
          received_on: string
          refund_reason?: string | null
          refunded_at?: string | null
          sale_id: string
        }
        Update: {
          amount?: number
          bank_reference?: string | null
          billing_schedule_id?: string | null
          cleared_on?: string
          created_at?: string
          created_by?: string | null
          id?: string
          installment_no?: number
          method?: string
          received_on?: string
          refund_reason?: string | null
          refunded_at?: string | null
          sale_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nl_commission_client_payments_billing_schedule_id_fkey"
            columns: ["billing_schedule_id"]
            isOneToOne: true
            referencedRelation: "nl_billing_schedule"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nl_commission_client_payments_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "nl_commission_sales"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_commission_credits: {
        Row: {
          created_at: string
          hire_id: string
          id: string
          rate: number
          role: string
          sale_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hire_id: string
          id?: string
          rate: number
          role: string
          sale_id: string
        }
        Update: {
          created_at?: string
          hire_id?: string
          id?: string
          rate?: number
          role?: string
          sale_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nl_commission_credits_hire_id_fkey"
            columns: ["hire_id"]
            isOneToOne: false
            referencedRelation: "nl_contractor_hires"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nl_commission_credits_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "nl_commission_sales"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_commission_entries: {
        Row: {
          amount: number
          base_amount: number
          client_payment_id: string | null
          created_at: string
          due_on: string
          earned_on: string
          hire_id: string
          id: string
          note: string | null
          payout_id: string | null
          rate: number
          reverses_entry_id: string | null
          role: string
          sale_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          base_amount: number
          client_payment_id?: string | null
          created_at?: string
          due_on: string
          earned_on: string
          hire_id: string
          id?: string
          note?: string | null
          payout_id?: string | null
          rate: number
          reverses_entry_id?: string | null
          role: string
          sale_id: string
          status?: string
        }
        Update: {
          amount?: number
          base_amount?: number
          client_payment_id?: string | null
          created_at?: string
          due_on?: string
          earned_on?: string
          hire_id?: string
          id?: string
          note?: string | null
          payout_id?: string | null
          rate?: number
          reverses_entry_id?: string | null
          role?: string
          sale_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "nl_commission_entries_client_payment_id_fkey"
            columns: ["client_payment_id"]
            isOneToOne: false
            referencedRelation: "nl_commission_client_payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nl_commission_entries_hire_id_fkey"
            columns: ["hire_id"]
            isOneToOne: false
            referencedRelation: "nl_contractor_hires"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nl_commission_entries_payout_fk"
            columns: ["payout_id"]
            isOneToOne: false
            referencedRelation: "nl_commission_payouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nl_commission_entries_reverses_entry_id_fkey"
            columns: ["reverses_entry_id"]
            isOneToOne: false
            referencedRelation: "nl_commission_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nl_commission_entries_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "nl_commission_sales"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_commission_payouts: {
        Row: {
          bank_reference: string
          created_at: string
          created_by: string | null
          hire_id: string | null
          id: string
          method: string
          note: string | null
          payee_name: string | null
          reconciled_at: string | null
          reconciled_by: string | null
          sent_on: string
          total: number
        }
        ComputedFields: never
        Insert: {
          bank_reference: string
          created_at?: string
          created_by?: string | null
          hire_id?: string | null
          id?: string
          method: string
          note?: string | null
          payee_name?: string | null
          reconciled_at?: string | null
          reconciled_by?: string | null
          sent_on: string
          total: number
        }
        Update: {
          bank_reference?: string
          created_at?: string
          created_by?: string | null
          hire_id?: string | null
          id?: string
          method?: string
          note?: string | null
          payee_name?: string | null
          reconciled_at?: string | null
          reconciled_by?: string | null
          sent_on?: string
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "nl_commission_payouts_hire_id_fkey"
            columns: ["hire_id"]
            isOneToOne: false
            referencedRelation: "nl_contractor_hires"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_commission_sales: {
        Row: {
          client_name: string
          created_at: string
          created_by: string | null
          deal_id: string | null
          id: string
          installments: number
          notes: string | null
          setup_fee: number
          signed_on: string
        }
        ComputedFields: never
        Insert: {
          client_name: string
          created_at?: string
          created_by?: string | null
          deal_id?: string | null
          id?: string
          installments?: number
          notes?: string | null
          setup_fee: number
          signed_on?: string
        }
        Update: {
          client_name?: string
          created_at?: string
          created_by?: string | null
          deal_id?: string | null
          id?: string
          installments?: number
          notes?: string | null
          setup_fee?: number
          signed_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "nl_commission_sales_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "crm_deals"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_contractor_audit: {
        Row: {
          action: string
          actor: string | null
          at: string
          changes: Json | null
          id: number
          row_id: string | null
          table_name: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string | null
          at?: string
          changes?: Json | null
          id?: never
          row_id?: string | null
          table_name: string
        }
        Update: {
          action?: string
          actor?: string | null
          at?: string
          changes?: Json | null
          id?: never
          row_id?: string | null
          table_name?: string
        }
        Relationships: []
      }
      nl_contractor_docs: {
        Row: {
          active: boolean
          after_countersign: boolean
          applies_cities: string[] | null
          applies_states: string[] | null
          body_md: string
          created_at: string
          created_by: string | null
          id: string
          renew_months: number | null
          slug: string
          sort_order: number
          summary: string | null
          title: string
          version: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          after_countersign?: boolean
          applies_cities?: string[] | null
          applies_states?: string[] | null
          body_md: string
          created_at?: string
          created_by?: string | null
          id?: string
          renew_months?: number | null
          slug: string
          sort_order?: number
          summary?: string | null
          title: string
          version: number
        }
        Update: {
          active?: boolean
          after_countersign?: boolean
          applies_cities?: string[] | null
          applies_states?: string[] | null
          body_md?: string
          created_at?: string
          created_by?: string | null
          id?: string
          renew_months?: number | null
          slug?: string
          sort_order?: number
          summary?: string | null
          title?: string
          version?: number
        }
        Relationships: []
      }
      nl_contractor_hires: {
        Row: {
          business_name: string | null
          commission_terms: string
          countersign_name: string | null
          countersigned_at: string | null
          countersigned_by: string | null
          created_at: string
          created_by: string | null
          email: string
          ended_at: string | null
          entity_type: string | null
          full_name: string
          id: string
          mailing_address: string | null
          notes: string | null
          offboarding: NonNullable<Json>
          phone: string | null
          state_code: string
          state_report_confirmation: string | null
          state_report_filed_at: string | null
          status: string
          tin_matched_at: string | null
          updated_at: string
          user_id: string | null
          w9_received_at: string | null
          w9_received_by: string | null
          w9_requested_at: string | null
          work_city: string | null
        }
        ComputedFields: never
        Insert: {
          business_name?: string | null
          commission_terms: string
          countersign_name?: string | null
          countersigned_at?: string | null
          countersigned_by?: string | null
          created_at?: string
          created_by?: string | null
          email: string
          ended_at?: string | null
          entity_type?: string | null
          full_name: string
          id?: string
          mailing_address?: string | null
          notes?: string | null
          offboarding?: NonNullable<Json>
          phone?: string | null
          state_code: string
          state_report_confirmation?: string | null
          state_report_filed_at?: string | null
          status?: string
          tin_matched_at?: string | null
          updated_at?: string
          user_id?: string | null
          w9_received_at?: string | null
          w9_received_by?: string | null
          w9_requested_at?: string | null
          work_city?: string | null
        }
        Update: {
          business_name?: string | null
          commission_terms?: string
          countersign_name?: string | null
          countersigned_at?: string | null
          countersigned_by?: string | null
          created_at?: string
          created_by?: string | null
          email?: string
          ended_at?: string | null
          entity_type?: string | null
          full_name?: string
          id?: string
          mailing_address?: string | null
          notes?: string | null
          offboarding?: NonNullable<Json>
          phone?: string | null
          state_code?: string
          state_report_confirmation?: string | null
          state_report_filed_at?: string | null
          status?: string
          tin_matched_at?: string | null
          updated_at?: string
          user_id?: string | null
          w9_received_at?: string | null
          w9_received_by?: string | null
          w9_requested_at?: string | null
          work_city?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nl_contractor_hires_state_code_fkey"
            columns: ["state_code"]
            isOneToOne: false
            referencedRelation: "nl_contractor_states"
            referencedColumns: ["state_code"]
          },
        ]
      }
      nl_contractor_settings: {
        Row: {
          key: string
          updated_at: string
          value: string | null
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value?: string | null
        }
        Update: {
          key?: string
          updated_at?: string
          value?: string | null
        }
        Relationships: []
      }
      nl_contractor_signatures: {
        Row: {
          body_sha256: string
          body_snapshot: string
          doc_id: string
          doc_slug: string
          doc_title: string
          doc_version: number
          esign_consent: boolean
          hire_id: string
          id: string
          ip: string | null
          signed_at: string
          typed_name: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body_sha256: string
          body_snapshot: string
          doc_id: string
          doc_slug: string
          doc_title: string
          doc_version: number
          esign_consent: boolean
          hire_id: string
          id?: string
          ip?: string | null
          signed_at?: string
          typed_name: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          body_sha256?: string
          body_snapshot?: string
          doc_id?: string
          doc_slug?: string
          doc_title?: string
          doc_version?: number
          esign_consent?: boolean
          hire_id?: string
          id?: string
          ip?: string | null
          signed_at?: string
          typed_name?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nl_contractor_signatures_doc_id_fkey"
            columns: ["doc_id"]
            isOneToOne: false
            referencedRelation: "nl_contractor_docs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nl_contractor_signatures_hire_id_fkey"
            columns: ["hire_id"]
            isOneToOne: false
            referencedRelation: "nl_contractor_hires"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_contractor_states: {
        Row: {
          allowed: boolean
          note: string | null
          report_days: number | null
          report_note: string | null
          state_code: string
          state_name: string
          tax_note: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allowed?: boolean
          note?: string | null
          report_days?: number | null
          report_note?: string | null
          state_code: string
          state_name: string
          tax_note?: string | null
          updated_at?: string
        }
        Update: {
          allowed?: boolean
          note?: string | null
          report_days?: number | null
          report_note?: string | null
          state_code?: string
          state_name?: string
          tax_note?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      nl_demo_state: {
        Row: {
          as_of: string
          client_id: string
          last_rolled_at: string | null
        }
        ComputedFields: never
        Insert: {
          as_of: string
          client_id: string
          last_rolled_at?: string | null
        }
        Update: {
          as_of?: string
          client_id?: string
          last_rolled_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nl_demo_state_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_discovery_numbers: {
        Row: {
          created_at: string
          current_clients: number | null
          current_revenue: number | null
          current_revenue_period: string
          event_id: string | null
          firm_type: string
          goal_clients: number | null
          goal_revenue: number | null
          goal_revenue_period: string
          id: string
          lead_id: string
          leads_per_client: number | null
          ltv_retention: number | null
          ltv_years: number | null
          model_close_rate: number | null
          model_leads: number | null
          model_ticket: number | null
          new_clients_12m: number | null
          new_leads: number | null
          new_leads_period: string
          their_number: number | null
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_clients?: number | null
          current_revenue?: number | null
          current_revenue_period?: string
          event_id?: string | null
          firm_type?: string
          goal_clients?: number | null
          goal_revenue?: number | null
          goal_revenue_period?: string
          id?: string
          lead_id: string
          leads_per_client?: number | null
          ltv_retention?: number | null
          ltv_years?: number | null
          model_close_rate?: number | null
          model_leads?: number | null
          model_ticket?: number | null
          new_clients_12m?: number | null
          new_leads?: number | null
          new_leads_period?: string
          their_number?: number | null
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          current_clients?: number | null
          current_revenue?: number | null
          current_revenue_period?: string
          event_id?: string | null
          firm_type?: string
          goal_clients?: number | null
          goal_revenue?: number | null
          goal_revenue_period?: string
          id?: string
          lead_id?: string
          leads_per_client?: number | null
          ltv_retention?: number | null
          ltv_years?: number | null
          model_close_rate?: number | null
          model_leads?: number | null
          model_ticket?: number | null
          new_clients_12m?: number | null
          new_leads?: number | null
          new_leads_period?: string
          their_number?: number | null
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nl_discovery_numbers_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "bdr_calendar_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nl_discovery_numbers_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: true
            referencedRelation: "nl_bdr_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_dnc_numbers: {
        Row: {
          added_by: string | null
          contact_id: string | null
          created_at: string
          phone_normalized: string
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          contact_id?: string | null
          created_at?: string
          phone_normalized: string
          reason?: string | null
        }
        Update: {
          added_by?: string | null
          contact_id?: string | null
          created_at?: string
          phone_normalized?: string
          reason?: string | null
        }
        Relationships: []
      }
      nl_email_optouts: {
        Row: {
          created_at: string
          created_by: string | null
          email: string
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          email: string
          reason?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          email?: string
          reason?: string | null
        }
        Relationships: []
      }
      nl_firm_types: {
        Row: {
          crd: string
          firm_type: string
          source: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          crd: string
          firm_type: string
          source?: string
          updated_at?: string
        }
        Update: {
          crd?: string
          firm_type?: string
          source?: string
          updated_at?: string
        }
        Relationships: []
      }
      nl_health_check_log: {
        Row: {
          chapters_under_threshold: NonNullable<Json>
          checked_at: string
          details: NonNullable<Json>
          duplicate_count: number
          id: string
          lock_chain_ok: boolean
          orphan_count: number
          overall_status: string
          total_chapters: number
          total_questions: number
        }
        ComputedFields: never
        Insert: {
          chapters_under_threshold?: NonNullable<Json>
          checked_at?: string
          details?: NonNullable<Json>
          duplicate_count?: number
          id?: string
          lock_chain_ok?: boolean
          orphan_count?: number
          overall_status?: string
          total_chapters?: number
          total_questions?: number
        }
        Update: {
          chapters_under_threshold?: NonNullable<Json>
          checked_at?: string
          details?: NonNullable<Json>
          duplicate_count?: number
          id?: string
          lock_chain_ok?: boolean
          orphan_count?: number
          overall_status?: string
          total_chapters?: number
          total_questions?: number
        }
        Relationships: []
      }
      nl_ingest_keys: {
        Row: {
          key_hash: string
          last_note: string | null
          last_used_at: string | null
          name: string
          set_at: string
          set_by: string | null
        }
        ComputedFields: never
        Insert: {
          key_hash: string
          last_note?: string | null
          last_used_at?: string | null
          name: string
          set_at?: string
          set_by?: string | null
        }
        Update: {
          key_hash?: string
          last_note?: string | null
          last_used_at?: string | null
          name?: string
          set_at?: string
          set_by?: string | null
        }
        Relationships: []
      }
      nl_isolation_runs: {
        Row: {
          checked_tables: number
          id: string
          leaks: NonNullable<Json>
          ok: boolean
          people: NonNullable<Json>
          ran_at: string
        }
        ComputedFields: never
        Insert: {
          checked_tables?: number
          id?: string
          leaks?: NonNullable<Json>
          ok?: boolean
          people?: NonNullable<Json>
          ran_at?: string
        }
        Update: {
          checked_tables?: number
          id?: string
          leaks?: NonNullable<Json>
          ok?: boolean
          people?: NonNullable<Json>
          ran_at?: string
        }
        Relationships: []
      }
      nl_lead_auto_pull_log: {
        Row: {
          channel: string
          cities: string[]
          id: string
          note: string | null
          pulled: number
          rep_user_id: string
          requested: number
          run_at: string
        }
        ComputedFields: never
        Insert: {
          channel?: string
          cities?: string[]
          id?: string
          note?: string | null
          pulled: number
          rep_user_id: string
          requested: number
          run_at?: string
        }
        Update: {
          channel?: string
          cities?: string[]
          id?: string
          note?: string | null
          pulled?: number
          rep_user_id?: string
          requested?: number
          run_at?: string
        }
        Relationships: []
      }
      nl_lead_auto_pull_settings: {
        Row: {
          enabled: boolean
          id: number
          leads_per_day: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          id?: number
          leads_per_day?: number
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          id?: number
          leads_per_day?: number
          updated_at?: string
        }
        Relationships: []
      }
      nl_lead_call_log: {
        Row: {
          called_at: string
          contact_id: string | null
          id: string
          lead_id: string
          notes: string | null
          outcome: string | null
          phone: string | null
          phone_kind: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          called_at?: string
          contact_id?: string | null
          id?: string
          lead_id: string
          notes?: string | null
          outcome?: string | null
          phone?: string | null
          phone_kind?: string | null
          user_id: string
        }
        Update: {
          called_at?: string
          contact_id?: string | null
          id?: string
          lead_id?: string
          notes?: string | null
          outcome?: string | null
          phone?: string | null
          phone_kind?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nl_lead_call_log_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "nl_lead_pool_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_lead_form_marks: {
        Row: {
          created_at: string
          details: NonNullable<Json>
          form: number
          id: string
          lead_id: string
          marked_by: string | null
          reason: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: NonNullable<Json>
          form: number
          id?: string
          lead_id: string
          marked_by?: string | null
          reason?: string | null
          status: string
        }
        Update: {
          created_at?: string
          details?: NonNullable<Json>
          form?: number
          id?: string
          lead_id?: string
          marked_by?: string | null
          reason?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "nl_lead_form_marks_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "nl_bdr_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_lead_import_batches: {
        Row: {
          contacts_added: number | null
          created_at: string
          export_kind: string | null
          file_name: string | null
          firms_added: number | null
          firms_updated: number | null
          id: string
          rows_skipped: number | null
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          contacts_added?: number | null
          created_at?: string
          export_kind?: string | null
          file_name?: string | null
          firms_added?: number | null
          firms_updated?: number | null
          id?: string
          rows_skipped?: number | null
          uploaded_by?: string | null
        }
        Update: {
          contacts_added?: number | null
          created_at?: string
          export_kind?: string | null
          file_name?: string | null
          firms_added?: number | null
          firms_updated?: number | null
          id?: string
          rows_skipped?: number | null
          uploaded_by?: string | null
        }
        Relationships: []
      }
      nl_lead_import_mappings: {
        Row: {
          column_map: NonNullable<Json>
          export_kind: string
          id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          column_map?: NonNullable<Json>
          export_kind: string
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          column_map?: NonNullable<Json>
          export_kind?: string
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      nl_lead_pool_contacts: {
        Row: {
          breakaway_date: string | null
          created_at: string
          data_source: string | null
          designations: string[] | null
          disclosure_count: number | null
          do_not_call: boolean
          education: string[] | null
          email: string | null
          est_age: number | null
          extra: NonNullable<Json>
          firm_id: string
          first_name: string | null
          full_name: string
          hobbies: string[] | null
          id: string
          individual_crd: string | null
          is_advisor: boolean | null
          is_broker: boolean | null
          is_owner: boolean
          job_start_date: string | null
          landline_phone: string | null
          last_name: string | null
          linkedin_url: string | null
          mobile_phone: string | null
          personal_email: string | null
          phone: string | null
          prior_firm: string | null
          rank: number
          title: string | null
          titles: string[] | null
          updated_at: string
          years_experience: number | null
        }
        ComputedFields: never
        Insert: {
          breakaway_date?: string | null
          created_at?: string
          data_source?: string | null
          designations?: string[] | null
          disclosure_count?: number | null
          do_not_call?: boolean
          education?: string[] | null
          email?: string | null
          est_age?: number | null
          extra?: NonNullable<Json>
          firm_id: string
          first_name?: string | null
          full_name: string
          hobbies?: string[] | null
          id?: string
          individual_crd?: string | null
          is_advisor?: boolean | null
          is_broker?: boolean | null
          is_owner?: boolean
          job_start_date?: string | null
          landline_phone?: string | null
          last_name?: string | null
          linkedin_url?: string | null
          mobile_phone?: string | null
          personal_email?: string | null
          phone?: string | null
          prior_firm?: string | null
          rank?: number
          title?: string | null
          titles?: string[] | null
          updated_at?: string
          years_experience?: number | null
        }
        Update: {
          breakaway_date?: string | null
          created_at?: string
          data_source?: string | null
          designations?: string[] | null
          disclosure_count?: number | null
          do_not_call?: boolean
          education?: string[] | null
          email?: string | null
          est_age?: number | null
          extra?: NonNullable<Json>
          firm_id?: string
          first_name?: string | null
          full_name?: string
          hobbies?: string[] | null
          id?: string
          individual_crd?: string | null
          is_advisor?: boolean | null
          is_broker?: boolean | null
          is_owner?: boolean
          job_start_date?: string | null
          landline_phone?: string | null
          last_name?: string | null
          linkedin_url?: string | null
          mobile_phone?: string | null
          personal_email?: string | null
          phone?: string | null
          prior_firm?: string | null
          rank?: number
          title?: string | null
          titles?: string[] | null
          updated_at?: string
          years_experience?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "nl_lead_pool_contacts_firm_id_fkey"
            columns: ["firm_id"]
            isOneToOne: false
            referencedRelation: "nl_lead_pool_firms"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_lead_pool_firms: {
        Row: {
          address: string | null
          advisory_clients: number | null
          alt_names: string[] | null
          attempt_count: number
          aum: number | null
          aum_growth_1y_pct: number | null
          aum_growth_3y_pct: number | null
          avg_account_size: number | null
          city: string | null
          claimed_at: string | null
          client_personas: string[] | null
          cooldown_until: string | null
          crd: string | null
          created_at: string
          crm_tags: string[] | null
          custodians: string[] | null
          data_source: string | null
          description: string | null
          employees: number | null
          extra: NonNullable<Json>
          facebook_url: string | null
          fee_structures: string[] | null
          firm_type: string | null
          general_email: string | null
          id: string
          import_batch_id: string | null
          last_activity_at: string | null
          lead_id: string | null
          linkedin_url: string | null
          main_phone: string | null
          name: string
          owner_rep_id: string | null
          previous_owner_ids: string[]
          reactivated_at: string | null
          recycle_count: number
          rest_reason: string | null
          rested_at: string | null
          services: string[] | null
          signal: string | null
          signal_date: string | null
          size_tier: string | null
          source: string
          state: string | null
          status: string
          team_avg_age: number | null
          technology_tags: string[] | null
          total_reps: number | null
          updated_at: string
          website: string | null
          x_url: string | null
          year_founded: number | null
          zip: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          advisory_clients?: number | null
          alt_names?: string[] | null
          attempt_count?: number
          aum?: number | null
          aum_growth_1y_pct?: number | null
          aum_growth_3y_pct?: number | null
          avg_account_size?: number | null
          city?: string | null
          claimed_at?: string | null
          client_personas?: string[] | null
          cooldown_until?: string | null
          crd?: string | null
          created_at?: string
          crm_tags?: string[] | null
          custodians?: string[] | null
          data_source?: string | null
          description?: string | null
          employees?: number | null
          extra?: NonNullable<Json>
          facebook_url?: string | null
          fee_structures?: string[] | null
          firm_type?: string | null
          general_email?: string | null
          id?: string
          import_batch_id?: string | null
          last_activity_at?: string | null
          lead_id?: string | null
          linkedin_url?: string | null
          main_phone?: string | null
          name: string
          owner_rep_id?: string | null
          previous_owner_ids?: string[]
          reactivated_at?: string | null
          recycle_count?: number
          rest_reason?: string | null
          rested_at?: string | null
          services?: string[] | null
          signal?: string | null
          signal_date?: string | null
          size_tier?: string | null
          source?: string
          state?: string | null
          status?: string
          team_avg_age?: number | null
          technology_tags?: string[] | null
          total_reps?: number | null
          updated_at?: string
          website?: string | null
          x_url?: string | null
          year_founded?: number | null
          zip?: string | null
        }
        Update: {
          address?: string | null
          advisory_clients?: number | null
          alt_names?: string[] | null
          attempt_count?: number
          aum?: number | null
          aum_growth_1y_pct?: number | null
          aum_growth_3y_pct?: number | null
          avg_account_size?: number | null
          city?: string | null
          claimed_at?: string | null
          client_personas?: string[] | null
          cooldown_until?: string | null
          crd?: string | null
          created_at?: string
          crm_tags?: string[] | null
          custodians?: string[] | null
          data_source?: string | null
          description?: string | null
          employees?: number | null
          extra?: NonNullable<Json>
          facebook_url?: string | null
          fee_structures?: string[] | null
          firm_type?: string | null
          general_email?: string | null
          id?: string
          import_batch_id?: string | null
          last_activity_at?: string | null
          lead_id?: string | null
          linkedin_url?: string | null
          main_phone?: string | null
          name?: string
          owner_rep_id?: string | null
          previous_owner_ids?: string[]
          reactivated_at?: string | null
          recycle_count?: number
          rest_reason?: string | null
          rested_at?: string | null
          services?: string[] | null
          signal?: string | null
          signal_date?: string | null
          size_tier?: string | null
          source?: string
          state?: string | null
          status?: string
          team_avg_age?: number | null
          technology_tags?: string[] | null
          total_reps?: number | null
          updated_at?: string
          website?: string | null
          x_url?: string | null
          year_founded?: number | null
          zip?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nl_lead_pool_firms_import_batch_id_fkey"
            columns: ["import_batch_id"]
            isOneToOne: false
            referencedRelation: "nl_lead_import_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_lead_territories: {
        Row: {
          active: boolean
          area: string | null
          city: string | null
          created_at: string
          done_at: string | null
          id: string
          position: number | null
          rep_user_id: string
          source_exhausted: boolean
          started_at: string | null
          state: string
          status: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          area?: string | null
          city?: string | null
          created_at?: string
          done_at?: string | null
          id?: string
          position?: number | null
          rep_user_id: string
          source_exhausted?: boolean
          started_at?: string | null
          state: string
          status?: string
        }
        Update: {
          active?: boolean
          area?: string | null
          city?: string | null
          created_at?: string
          done_at?: string | null
          id?: string
          position?: number | null
          rep_user_id?: string
          source_exhausted?: boolean
          started_at?: string | null
          state?: string
          status?: string
        }
        Relationships: []
      }
      nl_lead_texts: {
        Row: {
          created_at: string
          id: string
          lead_id: string | null
          phone: string
          rep_user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          lead_id?: string | null
          phone: string
          rep_user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          lead_id?: string | null
          phone?: string
          rep_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nl_lead_texts_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "nl_bdr_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_legal_documents: {
        Row: {
          archived_at: string | null
          category: string
          doc_date: string | null
          file_name: string
          id: string
          legal_hold: boolean
          mime_type: string | null
          notes: string | null
          sha256: string | null
          size_bytes: number | null
          storage_path: string
          title: string
          uploaded_at: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          category: string
          doc_date?: string | null
          file_name: string
          id?: string
          legal_hold?: boolean
          mime_type?: string | null
          notes?: string | null
          sha256?: string | null
          size_bytes?: number | null
          storage_path: string
          title: string
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Update: {
          archived_at?: string | null
          category?: string
          doc_date?: string | null
          file_name?: string
          id?: string
          legal_hold?: boolean
          mime_type?: string | null
          notes?: string | null
          sha256?: string | null
          size_bytes?: number | null
          storage_path?: string
          title?: string
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Relationships: []
      }
      nl_meeting_message_marks: {
        Row: {
          channel: string
          created_at: string
          key: string
          step: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          created_at?: string
          key: string
          step: string
        }
        Update: {
          channel?: string
          created_at?: string
          key?: string
          step?: string
        }
        Relationships: []
      }
      nl_meeting_recordings: {
        Row: {
          audio_path: string | null
          client_id: string | null
          created_at: string
          duration_minutes: number | null
          error: string | null
          event_id: string | null
          id: string
          lead_id: string | null
          meeting_kind: string | null
          notes: string | null
          owner_user_id: string | null
          size_bytes: number | null
          source: string
          started_at: string | null
          status: string
          title: string | null
          transcript: string | null
          updated_at: string
          video_path: string | null
          zoom_meeting_id: string | null
          zoom_share_password: string | null
          zoom_share_url: string | null
          zoom_uuid: string | null
        }
        ComputedFields: never
        Insert: {
          audio_path?: string | null
          client_id?: string | null
          created_at?: string
          duration_minutes?: number | null
          error?: string | null
          event_id?: string | null
          id?: string
          lead_id?: string | null
          meeting_kind?: string | null
          notes?: string | null
          owner_user_id?: string | null
          size_bytes?: number | null
          source?: string
          started_at?: string | null
          status?: string
          title?: string | null
          transcript?: string | null
          updated_at?: string
          video_path?: string | null
          zoom_meeting_id?: string | null
          zoom_share_password?: string | null
          zoom_share_url?: string | null
          zoom_uuid?: string | null
        }
        Update: {
          audio_path?: string | null
          client_id?: string | null
          created_at?: string
          duration_minutes?: number | null
          error?: string | null
          event_id?: string | null
          id?: string
          lead_id?: string | null
          meeting_kind?: string | null
          notes?: string | null
          owner_user_id?: string | null
          size_bytes?: number | null
          source?: string
          started_at?: string | null
          status?: string
          title?: string | null
          transcript?: string | null
          updated_at?: string
          video_path?: string | null
          zoom_meeting_id?: string | null
          zoom_share_password?: string | null
          zoom_share_url?: string | null
          zoom_uuid?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nl_meeting_recordings_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nl_meeting_recordings_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "bdr_calendar_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nl_meeting_recordings_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "nl_bdr_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_meeting_sync_queue: {
        Row: {
          action: string
          attempts: number
          claimed_at: string | null
          created_at: string
          event_id: string
          id: string
          processed_at: string | null
          result: Json | null
          snapshot: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          action: string
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          event_id: string
          id?: string
          processed_at?: string | null
          result?: Json | null
          snapshot?: NonNullable<Json>
        }
        Update: {
          action?: string
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          event_id?: string
          id?: string
          processed_at?: string | null
          result?: Json | null
          snapshot?: NonNullable<Json>
        }
        Relationships: []
      }
      nl_module_completion: {
        Row: {
          completed_at: string
          id: string
          module_id: string
          score_average: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          id?: string
          module_id: string
          score_average?: number | null
          user_id: string
        }
        Update: {
          completed_at?: string
          id?: string
          module_id?: string
          score_average?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nl_module_completion_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "nl_training_modules"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_module_exams: {
        Row: {
          answers_snapshot: Json | null
          attempt_number: number
          completed_at: string | null
          created_at: string
          duration_seconds: number | null
          id: string
          module_id: string
          passed: boolean
          questions_snapshot: Json | null
          score: number
          started_at: string
          user_id: string
          weak_chapters: Json | null
        }
        ComputedFields: never
        Insert: {
          answers_snapshot?: Json | null
          attempt_number?: number
          completed_at?: string | null
          created_at?: string
          duration_seconds?: number | null
          id?: string
          module_id: string
          passed?: boolean
          questions_snapshot?: Json | null
          score?: number
          started_at?: string
          user_id: string
          weak_chapters?: Json | null
        }
        Update: {
          answers_snapshot?: Json | null
          attempt_number?: number
          completed_at?: string | null
          created_at?: string
          duration_seconds?: number | null
          id?: string
          module_id?: string
          passed?: boolean
          questions_snapshot?: Json | null
          score?: number
          started_at?: string
          user_id?: string
          weak_chapters?: Json | null
        }
        Relationships: []
      }
      nl_my_why: {
        Row: {
          created_at: string
          deadline: string
          dream_life: string | null
          favorite_quotes: NonNullable<Json>
          goal: string
          goal_amount: number | null
          id: string
          is_current: boolean
          quotes: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deadline: string
          dream_life?: string | null
          favorite_quotes?: NonNullable<Json>
          goal: string
          goal_amount?: number | null
          id?: string
          is_current?: boolean
          quotes?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          deadline?: string
          dream_life?: string | null
          favorite_quotes?: NonNullable<Json>
          goal?: string
          goal_amount?: number | null
          id?: string
          is_current?: boolean
          quotes?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      nl_objection_unlocks: {
        Row: {
          advanced_passed: boolean
          advanced_unlocked: boolean
          completed: boolean
          foundation_passed: boolean
          foundation_unlocked: boolean
          id: string
          intermediate_passed: boolean
          intermediate_unlocked: boolean
          objection_category: string
          triggered_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          advanced_passed?: boolean
          advanced_unlocked?: boolean
          completed?: boolean
          foundation_passed?: boolean
          foundation_unlocked?: boolean
          id?: string
          intermediate_passed?: boolean
          intermediate_unlocked?: boolean
          objection_category: string
          triggered_at?: string
          user_id: string
        }
        Update: {
          advanced_passed?: boolean
          advanced_unlocked?: boolean
          completed?: boolean
          foundation_passed?: boolean
          foundation_unlocked?: boolean
          id?: string
          intermediate_passed?: boolean
          intermediate_unlocked?: boolean
          objection_category?: string
          triggered_at?: string
          user_id?: string
        }
        Relationships: []
      }
      nl_package_defaults: {
        Row: {
          annual_discount_pct: number | null
          commission_rate: number | null
          commission_rate_ongoing: number | null
          discount_approval_pct: number | null
          guarantee_days: number | null
          key: string
          label: string | null
          min_ad_budget: number | null
          min_avg_client: number | null
          monthly_fee: number | null
          monthly_multiplier: number | null
          payment_plan_markup_pct: number | null
          setup_fee: number | null
          setup_multiplier: number | null
          steps: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          annual_discount_pct?: number | null
          commission_rate?: number | null
          commission_rate_ongoing?: number | null
          discount_approval_pct?: number | null
          guarantee_days?: number | null
          key: string
          label?: string | null
          min_ad_budget?: number | null
          min_avg_client?: number | null
          monthly_fee?: number | null
          monthly_multiplier?: number | null
          payment_plan_markup_pct?: number | null
          setup_fee?: number | null
          setup_multiplier?: number | null
          steps?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          annual_discount_pct?: number | null
          commission_rate?: number | null
          commission_rate_ongoing?: number | null
          discount_approval_pct?: number | null
          guarantee_days?: number | null
          key?: string
          label?: string | null
          min_ad_budget?: number | null
          min_avg_client?: number | null
          monthly_fee?: number | null
          monthly_multiplier?: number | null
          payment_plan_markup_pct?: number | null
          setup_fee?: number | null
          setup_multiplier?: number | null
          steps?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      nl_plan_sponsors: {
        Row: {
          ack_id: string | null
          address: string | null
          admin_name: string | null
          business_code: string | null
          change_note: string | null
          changed_at: string | null
          city: string | null
          contact_name: string | null
          dba_name: string | null
          ein: string | null
          filed_at: string | null
          form: string | null
          loaded_at: string
          participants: number | null
          phone: string | null
          plan_assets: number | null
          plan_key: string
          plan_name: string | null
          plan_num: string | null
          plan_type: string | null
          plan_year: number | null
          prev_participants: number | null
          prev_plan_assets: number | null
          prev_plan_year: number | null
          sponsor_name: string
          state: string | null
          zip: string | null
        }
        ComputedFields: never
        Insert: {
          ack_id?: string | null
          address?: string | null
          admin_name?: string | null
          business_code?: string | null
          change_note?: string | null
          changed_at?: string | null
          city?: string | null
          contact_name?: string | null
          dba_name?: string | null
          ein?: string | null
          filed_at?: string | null
          form?: string | null
          loaded_at?: string
          participants?: number | null
          phone?: string | null
          plan_assets?: number | null
          plan_key: string
          plan_name?: string | null
          plan_num?: string | null
          plan_type?: string | null
          plan_year?: number | null
          prev_participants?: number | null
          prev_plan_assets?: number | null
          prev_plan_year?: number | null
          sponsor_name: string
          state?: string | null
          zip?: string | null
        }
        Update: {
          ack_id?: string | null
          address?: string | null
          admin_name?: string | null
          business_code?: string | null
          change_note?: string | null
          changed_at?: string | null
          city?: string | null
          contact_name?: string | null
          dba_name?: string | null
          ein?: string | null
          filed_at?: string | null
          form?: string | null
          loaded_at?: string
          participants?: number | null
          phone?: string | null
          plan_assets?: number | null
          plan_key?: string
          plan_name?: string | null
          plan_num?: string | null
          plan_type?: string | null
          plan_year?: number | null
          prev_participants?: number | null
          prev_plan_assets?: number | null
          prev_plan_year?: number | null
          sponsor_name?: string
          state?: string | null
          zip?: string | null
        }
        Relationships: []
      }
      nl_pool_signals: {
        Row: {
          crd: string
          created_at: string
          detail: string
          id: string
          kind: string
          pool_firm_id: string | null
          signal_date: string
          source: string
        }
        ComputedFields: never
        Insert: {
          crd: string
          created_at?: string
          detail: string
          id?: string
          kind: string
          pool_firm_id?: string | null
          signal_date?: string
          source?: string
        }
        Update: {
          crd?: string
          created_at?: string
          detail?: string
          id?: string
          kind?: string
          pool_firm_id?: string | null
          signal_date?: string
          source?: string
        }
        Relationships: []
      }
      nl_post_log: {
        Row: {
          id: string
          post_n: number
          posted_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          post_n: number
          posted_at?: string
          user_id: string
        }
        Update: {
          id?: string
          post_n?: number
          posted_at?: string
          user_id?: string
        }
        Relationships: []
      }
      nl_practice_recordings: {
        Row: {
          chapter_id: string
          content_type: string | null
          created_at: string
          duration_seconds: number | null
          file_name: string | null
          file_size: number
          file_url: string
          id: string
          notes: string | null
          recording_type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chapter_id: string
          content_type?: string | null
          created_at?: string
          duration_seconds?: number | null
          file_name?: string | null
          file_size?: number
          file_url: string
          id?: string
          notes?: string | null
          recording_type: string
          updated_at?: string
          user_id: string
        }
        Update: {
          chapter_id?: string
          content_type?: string | null
          created_at?: string
          duration_seconds?: number | null
          file_name?: string | null
          file_size?: number
          file_url?: string
          id?: string
          notes?: string | null
          recording_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nl_practice_recordings_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "nl_training_chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_push_config: {
        Row: {
          created_at: string
          id: number
          private_jwk: NonNullable<Json>
          public_key: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: number
          private_jwk: NonNullable<Json>
          public_key: string
        }
        Update: {
          created_at?: string
          id?: number
          private_jwk?: NonNullable<Json>
          public_key?: string
        }
        Relationships: []
      }
      nl_removed_salesmen: {
        Row: {
          email: string | null
          full_name: string | null
          removed_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          email?: string | null
          full_name?: string | null
          removed_at?: string
          user_id: string
        }
        Update: {
          email?: string | null
          full_name?: string | null
          removed_at?: string
          user_id?: string
        }
        Relationships: []
      }
      nl_rep_bank: {
        Row: {
          account_holder: string
          account_last4: string
          account_type: string
          bank_name: string
          hire_id: string
          routing_last4: string
          secret_id: string
          submitted_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_holder: string
          account_last4: string
          account_type: string
          bank_name: string
          hire_id: string
          routing_last4: string
          secret_id: string
          submitted_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          account_holder?: string
          account_last4?: string
          account_type?: string
          bank_name?: string
          hire_id?: string
          routing_last4?: string
          secret_id?: string
          submitted_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nl_rep_bank_hire_id_fkey"
            columns: ["hire_id"]
            isOneToOne: true
            referencedRelation: "nl_contractor_hires"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_rep_bank_access_log: {
        Row: {
          action: string
          admin_id: string
          at: string
          hire_id: string
          id: string
        }
        ComputedFields: never
        Insert: {
          action?: string
          admin_id: string
          at?: string
          hire_id: string
          id?: string
        }
        Update: {
          action?: string
          admin_id?: string
          at?: string
          hire_id?: string
          id?: string
        }
        Relationships: []
      }
      nl_rep_onboarding_items: {
        Row: {
          done: boolean
          done_at: string
          done_by: string | null
          item_key: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          done?: boolean
          done_at?: string
          done_by?: string | null
          item_key: string
          user_id: string
        }
        Update: {
          done?: boolean
          done_at?: string
          done_by?: string | null
          item_key?: string
          user_id?: string
        }
        Relationships: []
      }
      nl_rep_onboarding_status: {
        Row: {
          completed_at: string
          completed_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          completed_by?: string | null
          user_id: string
        }
        Update: {
          completed_at?: string
          completed_by?: string | null
          user_id?: string
        }
        Relationships: []
      }
      nl_sales_team_members: {
        Row: {
          client_id: string | null
          created_at: string
          team_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          created_at?: string
          team_id: string
          user_id: string
        }
        Update: {
          client_id?: string | null
          created_at?: string
          team_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nl_sales_team_members_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nl_sales_team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "nl_sales_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_sales_teams: {
        Row: {
          client_id: string | null
          created_at: string
          id: string
          manager_user_id: string | null
          name: string
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          created_at?: string
          id?: string
          manager_user_id?: string | null
          name: string
        }
        Update: {
          client_id?: string | null
          created_at?: string
          id?: string
          manager_user_id?: string | null
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "nl_sales_teams_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_sending_inboxes: {
        Row: {
          active: boolean
          already_warm: boolean
          created_at: string
          daily_limit: number
          email: string
          id: string
          limit_override: number | null
          position: number
          rep_user_id: string
          warm_start: string
          nl_inbox_effective_limit: number | null
        }
        ComputedFields: "nl_inbox_effective_limit"
        Insert: {
          active?: boolean
          already_warm?: boolean
          created_at?: string
          daily_limit?: number
          email: string
          id?: string
          limit_override?: number | null
          position?: number
          rep_user_id?: string
          warm_start?: string
        }
        Update: {
          active?: boolean
          already_warm?: boolean
          created_at?: string
          daily_limit?: number
          email?: string
          id?: string
          limit_override?: number | null
          position?: number
          rep_user_id?: string
          warm_start?: string
        }
        Relationships: []
      }
      nl_seo_backup_20261204: {
        Row: {
          kind: string | null
          row_data: Json | null
        }
        ComputedFields: never
        Insert: {
          kind?: string | null
          row_data?: Json | null
        }
        Update: {
          kind?: string | null
          row_data?: Json | null
        }
        Relationships: []
      }
      nl_sms_optouts: {
        Row: {
          client_id: string | null
          detail: string | null
          opted_out_at: string
          phone_normalized: string
          source: string
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          detail?: string | null
          opted_out_at?: string
          phone_normalized: string
          source?: string
        }
        Update: {
          client_id?: string | null
          detail?: string | null
          opted_out_at?: string
          phone_normalized?: string
          source?: string
        }
        Relationships: []
      }
      nl_sourced_leads: {
        Row: {
          business_name: string
          city: string | null
          client_id: string | null
          crd: string | null
          created_at: string
          focus_label: string | null
          id: string
          imported_at: string | null
          imported_lead_id: string | null
          queued_at: string | null
          researched_at: string | null
          source: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          business_name: string
          city?: string | null
          client_id?: string | null
          crd?: string | null
          created_at?: string
          focus_label?: string | null
          id?: string
          imported_at?: string | null
          imported_lead_id?: string | null
          queued_at?: string | null
          researched_at?: string | null
          source?: string | null
          status?: string
          user_id: string
        }
        Update: {
          business_name?: string
          city?: string | null
          client_id?: string | null
          crd?: string | null
          created_at?: string
          focus_label?: string | null
          id?: string
          imported_at?: string | null
          imported_lead_id?: string | null
          queued_at?: string | null
          researched_at?: string | null
          source?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nl_sourced_leads_imported_lead_id_fkey"
            columns: ["imported_lead_id"]
            isOneToOne: false
            referencedRelation: "nl_bdr_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_speed_alerts: {
        Row: {
          created_at: string
          id: string
          kind: string
          ref_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          ref_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          ref_id?: string
        }
        Relationships: []
      }
      nl_text_leads: {
        Row: {
          aum: number | null
          city: string | null
          contact_id: string | null
          contact_name: string | null
          created_at: string
          dnc_at: string | null
          firm_name: string
          first_name: string | null
          id: string
          lead_id: string | null
          li_accepted_at: string | null
          li_sent_at: string | null
          li_status: string
          linkedin_url: string | null
          outcome: string | null
          outcome_at: string | null
          outcome_channel: string | null
          phone: string | null
          pool_firm_id: string | null
          released_at: string | null
          rep_user_id: string
          result: string | null
          seq: number
          signal: string | null
          source: string
          state: string | null
          text_sent_at: string | null
          text_status: string
          text_template_id: string | null
          nl_text_lead_untouched: boolean | null
        }
        ComputedFields: "nl_text_lead_untouched"
        Insert: {
          aum?: number | null
          city?: string | null
          contact_id?: string | null
          contact_name?: string | null
          created_at?: string
          dnc_at?: string | null
          firm_name: string
          first_name?: string | null
          id?: string
          lead_id?: string | null
          li_accepted_at?: string | null
          li_sent_at?: string | null
          li_status?: string
          linkedin_url?: string | null
          outcome?: string | null
          outcome_at?: string | null
          outcome_channel?: string | null
          phone?: string | null
          pool_firm_id?: string | null
          released_at?: string | null
          rep_user_id: string
          result?: string | null
          seq?: number
          signal?: string | null
          source?: string
          state?: string | null
          text_sent_at?: string | null
          text_status?: string
          text_template_id?: string | null
        }
        Update: {
          aum?: number | null
          city?: string | null
          contact_id?: string | null
          contact_name?: string | null
          created_at?: string
          dnc_at?: string | null
          firm_name?: string
          first_name?: string | null
          id?: string
          lead_id?: string | null
          li_accepted_at?: string | null
          li_sent_at?: string | null
          li_status?: string
          linkedin_url?: string | null
          outcome?: string | null
          outcome_at?: string | null
          outcome_channel?: string | null
          phone?: string | null
          pool_firm_id?: string | null
          released_at?: string | null
          rep_user_id?: string
          result?: string | null
          seq?: number
          signal?: string | null
          source?: string
          state?: string | null
          text_sent_at?: string | null
          text_status?: string
          text_template_id?: string | null
        }
        Relationships: []
      }
      nl_text_outcomes: {
        Row: {
          channel: string
          id: string
          logged_at: string
          outcome: string
          rep_user_id: string
          text_lead_id: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          id?: string
          logged_at?: string
          outcome: string
          rep_user_id: string
          text_lead_id: string
        }
        Update: {
          channel?: string
          id?: string
          logged_at?: string
          outcome?: string
          rep_user_id?: string
          text_lead_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nl_text_outcomes_text_lead_id_fkey"
            columns: ["text_lead_id"]
            isOneToOne: false
            referencedRelation: "nl_text_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_text_sends: {
        Row: {
          body: string | null
          channel: string
          created_at: string
          id: string
          rep_user_id: string
          sent_at: string
          template_id: string | null
          text_lead_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          channel: string
          created_at?: string
          id?: string
          rep_user_id: string
          sent_at?: string
          template_id?: string | null
          text_lead_id: string
        }
        Update: {
          body?: string | null
          channel?: string
          created_at?: string
          id?: string
          rep_user_id?: string
          sent_at?: string
          template_id?: string | null
          text_lead_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nl_text_sends_text_lead_id_fkey"
            columns: ["text_lead_id"]
            isOneToOne: false
            referencedRelation: "nl_text_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_text_settings: {
        Row: {
          li_message_cap: number | null
          li_request_cap: number | null
          phone_type: string
          text_cap: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          li_message_cap?: number | null
          li_request_cap?: number | null
          phone_type?: string
          text_cap?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          li_message_cap?: number | null
          li_request_cap?: number | null
          phone_type?: string
          text_cap?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      nl_text_templates: {
        Row: {
          active: boolean
          body: string
          channel: string
          created_at: string
          id: string
          name: string
          position: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          body: string
          channel: string
          created_at?: string
          id?: string
          name: string
          position?: number
        }
        Update: {
          active?: boolean
          body?: string
          channel?: string
          created_at?: string
          id?: string
          name?: string
          position?: number
        }
        Relationships: []
      }
      nl_todos: {
        Row: {
          created_at: string
          created_by: string | null
          done_at: string | null
          due_on: string
          ended_on: string | null
          id: string
          is_template: boolean
          list: string
          notes: string | null
          recur: string | null
          remind_at: string | null
          reminded_at: string | null
          source: string
          support_request_id: string | null
          template_id: string | null
          title: string
          updated_at: string
          urgent: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          done_at?: string | null
          due_on?: string
          ended_on?: string | null
          id?: string
          is_template?: boolean
          list?: string
          notes?: string | null
          recur?: string | null
          remind_at?: string | null
          reminded_at?: string | null
          source?: string
          support_request_id?: string | null
          template_id?: string | null
          title: string
          updated_at?: string
          urgent?: boolean
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          done_at?: string | null
          due_on?: string
          ended_on?: string | null
          id?: string
          is_template?: boolean
          list?: string
          notes?: string | null
          recur?: string | null
          remind_at?: string | null
          reminded_at?: string | null
          source?: string
          support_request_id?: string | null
          template_id?: string | null
          title?: string
          updated_at?: string
          urgent?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nl_todos_support_request_id_fkey"
            columns: ["support_request_id"]
            isOneToOne: false
            referencedRelation: "support_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nl_todos_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "nl_todos"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_training_activity_days: {
        Row: {
          created_at: string
          day: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day: string
          user_id: string
        }
        Update: {
          created_at?: string
          day?: string
          user_id?: string
        }
        Relationships: []
      }
      nl_training_certifications: {
        Row: {
          certificate_number: string | null
          created_at: string
          id: string
          issued_at: string
          passed: boolean
          rep_name: string | null
          score: number
          total_questions: number
          track_id: string
          track_key: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          certificate_number?: string | null
          created_at?: string
          id?: string
          issued_at?: string
          passed?: boolean
          rep_name?: string | null
          score: number
          total_questions?: number
          track_id: string
          track_key: string
          user_id: string
        }
        Update: {
          certificate_number?: string | null
          created_at?: string
          id?: string
          issued_at?: string
          passed?: boolean
          rep_name?: string | null
          score?: number
          total_questions?: number
          track_id?: string
          track_key?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nl_training_certifications_track_id_fkey"
            columns: ["track_id"]
            isOneToOne: false
            referencedRelation: "nl_training_tracks"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_training_chapter_level_progress: {
        Row: {
          attempts: number
          chapter_id: string
          completed_at: string | null
          created_at: string
          id: string
          last_attempt_at: string | null
          module_id: string
          quiz_level: number
          score: number | null
          status: string
          track_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          chapter_id: string
          completed_at?: string | null
          created_at?: string
          id?: string
          last_attempt_at?: string | null
          module_id: string
          quiz_level: number
          score?: number | null
          status?: string
          track_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          attempts?: number
          chapter_id?: string
          completed_at?: string | null
          created_at?: string
          id?: string
          last_attempt_at?: string | null
          module_id?: string
          quiz_level?: number
          score?: number | null
          status?: string
          track_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nl_training_chapter_level_progress_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "nl_training_chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nl_training_chapter_level_progress_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "nl_training_modules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nl_training_chapter_level_progress_track_id_fkey"
            columns: ["track_id"]
            isOneToOne: false
            referencedRelation: "nl_training_tracks"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_training_chapters: {
        Row: {
          audience: string
          chapter_description: string | null
          chapter_number: number
          chapter_title: string
          content: string | null
          created_at: string
          est_minutes: number | null
          id: string
          module_id: string
        }
        ComputedFields: never
        Insert: {
          audience?: string
          chapter_description?: string | null
          chapter_number: number
          chapter_title: string
          content?: string | null
          created_at?: string
          est_minutes?: number | null
          id?: string
          module_id: string
        }
        Update: {
          audience?: string
          chapter_description?: string | null
          chapter_number?: number
          chapter_title?: string
          content?: string | null
          created_at?: string
          est_minutes?: number | null
          id?: string
          module_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nl_training_chapters_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "nl_training_modules"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_training_flashcard_progress: {
        Row: {
          created_at: string
          flashcard_id: string
          id: string
          last_seen_at: string | null
          status: string
          times_correct: number
          times_seen: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          flashcard_id: string
          id?: string
          last_seen_at?: string | null
          status?: string
          times_correct?: number
          times_seen?: number
          user_id: string
        }
        Update: {
          created_at?: string
          flashcard_id?: string
          id?: string
          last_seen_at?: string | null
          status?: string
          times_correct?: number
          times_seen?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nl_training_flashcard_progress_flashcard_id_fkey"
            columns: ["flashcard_id"]
            isOneToOne: false
            referencedRelation: "nl_training_flashcards"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_training_flashcards: {
        Row: {
          back: string
          category: string
          created_at: string
          difficulty: string
          front: string
          id: string
          track_key: string
        }
        ComputedFields: never
        Insert: {
          back: string
          category: string
          created_at?: string
          difficulty: string
          front: string
          id?: string
          track_key: string
        }
        Update: {
          back?: string
          category?: string
          created_at?: string
          difficulty?: string
          front?: string
          id?: string
          track_key?: string
        }
        Relationships: []
      }
      nl_training_glossary_terms: {
        Row: {
          category: string
          chapter_id: string | null
          created_at: string
          definition: string
          id: string
          module_id: string
          sort_order: number
          term: string
          track_id: string
          updated_at: string
          usage_example: string
        }
        ComputedFields: never
        Insert: {
          category: string
          chapter_id?: string | null
          created_at?: string
          definition: string
          id?: string
          module_id: string
          sort_order?: number
          term: string
          track_id: string
          updated_at?: string
          usage_example: string
        }
        Update: {
          category?: string
          chapter_id?: string | null
          created_at?: string
          definition?: string
          id?: string
          module_id?: string
          sort_order?: number
          term?: string
          track_id?: string
          updated_at?: string
          usage_example?: string
        }
        Relationships: [
          {
            foreignKeyName: "nl_training_glossary_terms_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "nl_training_chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nl_training_glossary_terms_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "nl_training_modules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nl_training_glossary_terms_track_id_fkey"
            columns: ["track_id"]
            isOneToOne: false
            referencedRelation: "nl_training_tracks"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_training_modules: {
        Row: {
          created_at: string
          has_quiz: boolean
          id: string
          is_locked: boolean
          module_description: string | null
          module_number: number
          module_title: string
          tagline: string | null
          track_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          has_quiz?: boolean
          id?: string
          is_locked?: boolean
          module_description?: string | null
          module_number: number
          module_title: string
          tagline?: string | null
          track_id: string
        }
        Update: {
          created_at?: string
          has_quiz?: boolean
          id?: string
          is_locked?: boolean
          module_description?: string | null
          module_number?: number
          module_title?: string
          tagline?: string | null
          track_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nl_training_modules_track_id_fkey"
            columns: ["track_id"]
            isOneToOne: false
            referencedRelation: "nl_training_tracks"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_training_progress: {
        Row: {
          attempts: number
          chapter_id: string | null
          completed_at: string | null
          created_at: string
          id: string
          last_attempt_at: string | null
          module_id: string
          score: number | null
          status: string
          track_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          chapter_id?: string | null
          completed_at?: string | null
          created_at?: string
          id?: string
          last_attempt_at?: string | null
          module_id: string
          score?: number | null
          status?: string
          track_id: string
          user_id: string
        }
        Update: {
          attempts?: number
          chapter_id?: string | null
          completed_at?: string | null
          created_at?: string
          id?: string
          last_attempt_at?: string | null
          module_id?: string
          score?: number | null
          status?: string
          track_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nl_training_progress_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "nl_training_chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nl_training_progress_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "nl_training_modules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nl_training_progress_track_id_fkey"
            columns: ["track_id"]
            isOneToOne: false
            referencedRelation: "nl_training_tracks"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_training_questions: {
        Row: {
          chapter_id: string | null
          correct_index: number
          created_at: string
          explanation: string | null
          id: string
          is_unlock_question: boolean
          module_id: string
          options: NonNullable<Json>
          question_text: string
          question_type: string
          quiz_level: number
          unlock_category: string | null
          unlock_level: string | null
        }
        ComputedFields: never
        Insert: {
          chapter_id?: string | null
          correct_index: number
          created_at?: string
          explanation?: string | null
          id?: string
          is_unlock_question?: boolean
          module_id: string
          options?: NonNullable<Json>
          question_text: string
          question_type: string
          quiz_level?: number
          unlock_category?: string | null
          unlock_level?: string | null
        }
        Update: {
          chapter_id?: string | null
          correct_index?: number
          created_at?: string
          explanation?: string | null
          id?: string
          is_unlock_question?: boolean
          module_id?: string
          options?: NonNullable<Json>
          question_text?: string
          question_type?: string
          quiz_level?: number
          unlock_category?: string | null
          unlock_level?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nl_training_questions_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "nl_training_chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nl_training_questions_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "nl_training_modules"
            referencedColumns: ["id"]
          },
        ]
      }
      nl_training_tracks: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          track_key: string
          track_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          track_key: string
          track_name: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          track_key?: string
          track_name?: string
        }
        Relationships: []
      }
      nl_user_reflections: {
        Row: {
          chapter_id: string
          field_key: string
          field_value: string
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chapter_id: string
          field_key: string
          field_value?: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          chapter_id?: string
          field_key?: string
          field_value?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      nl_voice_config: {
        Row: {
          account_sid: string | null
          api_key_secret: string | null
          api_key_sid: string | null
          id: number
          set_at: string | null
          set_by: string | null
          twiml_app_sid: string | null
        }
        ComputedFields: never
        Insert: {
          account_sid?: string | null
          api_key_secret?: string | null
          api_key_sid?: string | null
          id?: number
          set_at?: string | null
          set_by?: string | null
          twiml_app_sid?: string | null
        }
        Update: {
          account_sid?: string | null
          api_key_secret?: string | null
          api_key_sid?: string | null
          id?: number
          set_at?: string | null
          set_by?: string | null
          twiml_app_sid?: string | null
        }
        Relationships: []
      }
      nl_wire_settings: {
        Row: {
          account_name: string | null
          account_number: string | null
          bank_address: string | null
          bank_name: string | null
          id: boolean
          note: string | null
          routing_number: string | null
          swift_code: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          account_name?: string | null
          account_number?: string | null
          bank_address?: string | null
          bank_name?: string | null
          id?: boolean
          note?: string | null
          routing_number?: string | null
          swift_code?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          account_name?: string | null
          account_number?: string | null
          bank_address?: string | null
          bank_name?: string | null
          id?: boolean
          note?: string | null
          routing_number?: string | null
          swift_code?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      nl_zip_geo: {
        Row: {
          created_at: string
          lat: number
          lng: number
          zip: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          lat: number
          lng: number
          zip: string
        }
        Update: {
          created_at?: string
          lat?: number
          lng?: number
          zip?: string
        }
        Relationships: []
      }
      nl_zoom_connections: {
        Row: {
          access_token: string
          connected_at: string
          expires_at: string
          refresh_token: string
          scopes: string | null
          updated_at: string
          user_id: string
          zoom_email: string | null
          zoom_user_id: string
        }
        ComputedFields: never
        Insert: {
          access_token: string
          connected_at?: string
          expires_at: string
          refresh_token: string
          scopes?: string | null
          updated_at?: string
          user_id: string
          zoom_email?: string | null
          zoom_user_id: string
        }
        Update: {
          access_token?: string
          connected_at?: string
          expires_at?: string
          refresh_token?: string
          scopes?: string | null
          updated_at?: string
          user_id?: string
          zoom_email?: string | null
          zoom_user_id?: string
        }
        Relationships: []
      }
      notification_send_log: {
        Row: {
          action_type: string
          body_preview: string | null
          channel: string
          client_id: string | null
          created_at: string
          id: string
          metadata: Json | null
          provider_message_id: string | null
          recipient_email: string | null
          recipient_phone: string | null
          send_status: string
          setup_item_id: string | null
          subject: string | null
          triggered_by: string | null
        }
        ComputedFields: never
        Insert: {
          action_type?: string
          body_preview?: string | null
          channel?: string
          client_id?: string | null
          created_at?: string
          id?: string
          metadata?: Json | null
          provider_message_id?: string | null
          recipient_email?: string | null
          recipient_phone?: string | null
          send_status?: string
          setup_item_id?: string | null
          subject?: string | null
          triggered_by?: string | null
        }
        Update: {
          action_type?: string
          body_preview?: string | null
          channel?: string
          client_id?: string | null
          created_at?: string
          id?: string
          metadata?: Json | null
          provider_message_id?: string | null
          recipient_email?: string | null
          recipient_phone?: string | null
          send_status?: string
          setup_item_id?: string | null
          subject?: string | null
          triggered_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notification_send_log_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          client_id: string | null
          created_at: string
          id: string
          is_read: boolean
          linked_id: string | null
          linked_type: string | null
          message: string | null
          recipient_user_id: string | null
          title: string
          type: string
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          linked_id?: string | null
          linked_type?: string | null
          message?: string | null
          recipient_user_id?: string | null
          title: string
          type?: string
        }
        Update: {
          client_id?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          linked_id?: string | null
          linked_type?: string | null
          message?: string | null
          recipient_user_id?: string | null
          title?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      offer_catalog: {
        Row: {
          client_id: string
          created_at: string
          display_order: number
          display_status: string
          id: string
          linked_page_id: string | null
          offer_description: string | null
          offer_name: string
          offer_slug: string | null
          offer_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          display_order?: number
          display_status?: string
          id?: string
          linked_page_id?: string | null
          offer_description?: string | null
          offer_name: string
          offer_slug?: string | null
          offer_type?: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          display_order?: number
          display_status?: string
          id?: string
          linked_page_id?: string | null
          offer_description?: string | null
          offer_name?: string
          offer_slug?: string | null
          offer_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "offer_catalog_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      offer_packages: {
        Row: {
          created_at: string
          created_by: string | null
          default_ad_spend_commitment: number | null
          default_contract_length_months: number | null
          default_monthly_fee: number | null
          default_setup_fee: number | null
          description: string | null
          id: string
          is_active: boolean
          package_category: string
          package_key: string
          package_name: string
          package_status: string
          pricing_model: string
          service_focus: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          default_ad_spend_commitment?: number | null
          default_contract_length_months?: number | null
          default_monthly_fee?: number | null
          default_setup_fee?: number | null
          description?: string | null
          id?: string
          is_active?: boolean
          package_category?: string
          package_key: string
          package_name: string
          package_status?: string
          pricing_model?: string
          service_focus?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          default_ad_spend_commitment?: number | null
          default_contract_length_months?: number | null
          default_monthly_fee?: number | null
          default_setup_fee?: number | null
          description?: string | null
          id?: string
          is_active?: boolean
          package_category?: string
          package_key?: string
          package_name?: string
          package_status?: string
          pricing_model?: string
          service_focus?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      onboarding_progress: {
        Row: {
          ad_account_connected: boolean
          business_info: boolean
          client_id: string
          created_at: string
          crm_setup: boolean
          google_business_connected: boolean
          id: string
          launch_ready: boolean
          review_platform_connected: boolean
          team_setup: boolean
          updated_at: string
          website_connected: boolean
        }
        ComputedFields: never
        Insert: {
          ad_account_connected?: boolean
          business_info?: boolean
          client_id: string
          created_at?: string
          crm_setup?: boolean
          google_business_connected?: boolean
          id?: string
          launch_ready?: boolean
          review_platform_connected?: boolean
          team_setup?: boolean
          updated_at?: string
          website_connected?: boolean
        }
        Update: {
          ad_account_connected?: boolean
          business_info?: boolean
          client_id?: string
          created_at?: string
          crm_setup?: boolean
          google_business_connected?: boolean
          id?: string
          launch_ready?: boolean
          review_platform_connected?: boolean
          team_setup?: boolean
          updated_at?: string
          website_connected?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "onboarding_progress_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      opportunity_records: {
        Row: {
          client_id: string
          created_at: string
          description: string | null
          estimated_value: number | null
          id: string
          opportunity_type: string
          related_id: string | null
          related_type: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          description?: string | null
          estimated_value?: number | null
          id?: string
          opportunity_type: string
          related_id?: string | null
          related_type?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          description?: string | null
          estimated_value?: number | null
          id?: string
          opportunity_type?: string
          related_id?: string | null
          related_type?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "opportunity_records_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      package_activation_defaults: {
        Row: {
          activation_defaults_json: Json | null
          created_at: string
          default_snapshot_id: string | null
          default_template_id: string | null
          id: string
          package_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activation_defaults_json?: Json | null
          created_at?: string
          default_snapshot_id?: string | null
          default_template_id?: string | null
          id?: string
          package_id: string
          updated_at?: string
        }
        Update: {
          activation_defaults_json?: Json | null
          created_at?: string
          default_snapshot_id?: string | null
          default_template_id?: string | null
          id?: string
          package_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "package_activation_defaults_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "offer_packages"
            referencedColumns: ["id"]
          },
        ]
      }
      package_billing_defaults: {
        Row: {
          ad_spend_default: number | null
          auto_renew_default: boolean
          billing_frequency: string
          contract_term_default: number | null
          created_at: string
          id: string
          monthly_fee_default: number | null
          package_id: string
          setup_fee_default: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ad_spend_default?: number | null
          auto_renew_default?: boolean
          billing_frequency?: string
          contract_term_default?: number | null
          created_at?: string
          id?: string
          monthly_fee_default?: number | null
          package_id: string
          setup_fee_default?: number | null
          updated_at?: string
        }
        Update: {
          ad_spend_default?: number | null
          auto_renew_default?: boolean
          billing_frequency?: string
          contract_term_default?: number | null
          created_at?: string
          id?: string
          monthly_fee_default?: number | null
          package_id?: string
          setup_fee_default?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "package_billing_defaults_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "offer_packages"
            referencedColumns: ["id"]
          },
        ]
      }
      package_deliverables: {
        Row: {
          created_at: string
          deliverable_category: string
          deliverable_name: string
          description: string | null
          display_order: number
          id: string
          is_included_by_default: boolean
          package_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deliverable_category?: string
          deliverable_name: string
          description?: string | null
          display_order?: number
          id?: string
          is_included_by_default?: boolean
          package_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deliverable_category?: string
          deliverable_name?: string
          description?: string | null
          display_order?: number
          id?: string
          is_included_by_default?: boolean
          package_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "package_deliverables_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "offer_packages"
            referencedColumns: ["id"]
          },
        ]
      }
      package_proposal_links: {
        Row: {
          created_at: string
          id: string
          is_default: boolean
          package_id: string
          proposal_template_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_default?: boolean
          package_id: string
          proposal_template_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_default?: boolean
          package_id?: string
          proposal_template_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "package_proposal_links_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "offer_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "package_proposal_links_proposal_template_id_fkey"
            columns: ["proposal_template_id"]
            isOneToOne: false
            referencedRelation: "proposal_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      package_relationships: {
        Row: {
          created_at: string
          id: string
          related_package_id: string
          relationship_type: string
          source_package_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          related_package_id: string
          relationship_type?: string
          source_package_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          related_package_id?: string
          relationship_type?: string
          source_package_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "package_relationships_related_package_id_fkey"
            columns: ["related_package_id"]
            isOneToOne: false
            referencedRelation: "offer_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "package_relationships_source_package_id_fkey"
            columns: ["source_package_id"]
            isOneToOne: false
            referencedRelation: "offer_packages"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_records: {
        Row: {
          amount: number | null
          billing_account_id: string
          client_id: string
          created_at: string
          error_message: string | null
          failed_at: string | null
          id: string
          invoice_id: string | null
          paid_at: string | null
          payment_method_type: string | null
          payment_provider: string | null
          payment_status: string
          subscription_id: string | null
          transaction_reference: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          billing_account_id: string
          client_id: string
          created_at?: string
          error_message?: string | null
          failed_at?: string | null
          id?: string
          invoice_id?: string | null
          paid_at?: string | null
          payment_method_type?: string | null
          payment_provider?: string | null
          payment_status?: string
          subscription_id?: string | null
          transaction_reference?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number | null
          billing_account_id?: string
          client_id?: string
          created_at?: string
          error_message?: string | null
          failed_at?: string | null
          id?: string
          invoice_id?: string | null
          paid_at?: string | null
          payment_method_type?: string | null
          payment_provider?: string | null
          payment_status?: string
          subscription_id?: string | null
          transaction_reference?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_records_billing_account_id_fkey"
            columns: ["billing_account_id"]
            isOneToOne: false
            referencedRelation: "billing_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_records_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_records_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_records_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      payouts: {
        Row: {
          client_id: string
          completed_at: string | null
          created_at: string
          id: string
          initiated_at: string | null
          payout_amount: number
          payout_method: string
          payout_reference: string | null
          payout_status: string
          payroll_run_id: string | null
          updated_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          completed_at?: string | null
          created_at?: string
          id?: string
          initiated_at?: string | null
          payout_amount?: number
          payout_method?: string
          payout_reference?: string | null
          payout_status?: string
          payroll_run_id?: string | null
          updated_at?: string
          worker_id: string
        }
        Update: {
          client_id?: string
          completed_at?: string | null
          created_at?: string
          id?: string
          initiated_at?: string | null
          payout_amount?: number
          payout_method?: string
          payout_reference?: string | null
          payout_status?: string
          payroll_run_id?: string | null
          updated_at?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payouts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payouts_payroll_run_id_fkey"
            columns: ["payroll_run_id"]
            isOneToOne: false
            referencedRelation: "payroll_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payouts_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_line_items: {
        Row: {
          adjustments: number | null
          base_pay: number | null
          bonus_pay: number | null
          client_id: string
          commission_pay: number | null
          created_at: string
          deduction_amount: number | null
          final_pay: number | null
          gross_pay: number | null
          hours_worked: number | null
          id: string
          net_pay: number | null
          notes: string | null
          overtime_hours: number | null
          overtime_pay: number | null
          pay_type: string | null
          payroll_run_id: string
          reimbursement_pay: number | null
          status: string | null
          team_member_id: string
          updated_at: string
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          adjustments?: number | null
          base_pay?: number | null
          bonus_pay?: number | null
          client_id: string
          commission_pay?: number | null
          created_at?: string
          deduction_amount?: number | null
          final_pay?: number | null
          gross_pay?: number | null
          hours_worked?: number | null
          id?: string
          net_pay?: number | null
          notes?: string | null
          overtime_hours?: number | null
          overtime_pay?: number | null
          pay_type?: string | null
          payroll_run_id: string
          reimbursement_pay?: number | null
          status?: string | null
          team_member_id: string
          updated_at?: string
          worker_id?: string | null
        }
        Update: {
          adjustments?: number | null
          base_pay?: number | null
          bonus_pay?: number | null
          client_id?: string
          commission_pay?: number | null
          created_at?: string
          deduction_amount?: number | null
          final_pay?: number | null
          gross_pay?: number | null
          hours_worked?: number | null
          id?: string
          net_pay?: number | null
          notes?: string | null
          overtime_hours?: number | null
          overtime_pay?: number | null
          pay_type?: string | null
          payroll_run_id?: string
          reimbursement_pay?: number | null
          status?: string | null
          team_member_id?: string
          updated_at?: string
          worker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payroll_line_items_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_line_items_payroll_run_id_fkey"
            columns: ["payroll_run_id"]
            isOneToOne: false
            referencedRelation: "payroll_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_line_items_team_member_id_fkey"
            columns: ["team_member_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_line_items_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_runs: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          bonus_total: number
          client_id: string
          created_at: string
          deductions_total: number
          gross_pay_total: number
          id: string
          net_pay_total: number
          paid_at: string | null
          pay_period_end: string
          pay_period_start: string
          payroll_frequency: string | null
          payroll_status: string
          reimbursement_total: number
          run_date: string | null
          tax_withholding_total_placeholder: number
          total_adjustments: number | null
          total_final_pay: number | null
          total_gross_pay: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          bonus_total?: number
          client_id: string
          created_at?: string
          deductions_total?: number
          gross_pay_total?: number
          id?: string
          net_pay_total?: number
          paid_at?: string | null
          pay_period_end: string
          pay_period_start: string
          payroll_frequency?: string | null
          payroll_status?: string
          reimbursement_total?: number
          run_date?: string | null
          tax_withholding_total_placeholder?: number
          total_adjustments?: number | null
          total_final_pay?: number | null
          total_gross_pay?: number | null
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          bonus_total?: number
          client_id?: string
          created_at?: string
          deductions_total?: number
          gross_pay_total?: number
          id?: string
          net_pay_total?: number
          paid_at?: string | null
          pay_period_end?: string
          pay_period_start?: string
          payroll_frequency?: string | null
          payroll_status?: string
          reimbursement_total?: number
          run_date?: string | null
          tax_withholding_total_placeholder?: number
          total_adjustments?: number | null
          total_final_pay?: number | null
          total_gross_pay?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_runs_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      pipeline_stages: {
        Row: {
          client_id: string
          color: string | null
          created_at: string
          id: string
          pipeline_type: string
          stage_name: string
          stage_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          color?: string | null
          created_at?: string
          id?: string
          pipeline_type?: string
          stage_name: string
          stage_order?: number
          updated_at?: string
        }
        Update: {
          client_id?: string
          color?: string | null
          created_at?: string
          id?: string
          pipeline_type?: string
          stage_name?: string
          stage_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pipeline_stages_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      product_catalog: {
        Row: {
          client_id: string
          created_at: string
          display_order: number
          display_price_text: string | null
          id: string
          internal_product_key: string | null
          linked_page_id: string | null
          product_category: string | null
          product_description: string | null
          product_name: string
          product_slug: string | null
          product_status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          display_order?: number
          display_price_text?: string | null
          id?: string
          internal_product_key?: string | null
          linked_page_id?: string | null
          product_category?: string | null
          product_description?: string | null
          product_name: string
          product_slug?: string | null
          product_status?: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          display_order?: number
          display_price_text?: string | null
          id?: string
          internal_product_key?: string | null
          linked_page_id?: string | null
          product_category?: string | null
          product_description?: string | null
          product_name?: string
          product_slug?: string | null
          product_status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_catalog_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      promoter_agreements: {
        Row: {
          agreement_url: string | null
          compensation_amount: number | null
          compensation_period:
            | Database["public"]["Enums"]["promoter_compensation_period"]
            | null
          compensation_type: Database["public"]["Enums"]["promoter_compensation_type"]
          created_at: string
          effective_date: string | null
          expiration_date: string | null
          id: string
          promoter_id: string
          status: Database["public"]["Enums"]["promoter_agreement_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agreement_url?: string | null
          compensation_amount?: number | null
          compensation_period?:
            | Database["public"]["Enums"]["promoter_compensation_period"]
            | null
          compensation_type?: Database["public"]["Enums"]["promoter_compensation_type"]
          created_at?: string
          effective_date?: string | null
          expiration_date?: string | null
          id?: string
          promoter_id: string
          status?: Database["public"]["Enums"]["promoter_agreement_status"]
          updated_at?: string
        }
        Update: {
          agreement_url?: string | null
          compensation_amount?: number | null
          compensation_period?:
            | Database["public"]["Enums"]["promoter_compensation_period"]
            | null
          compensation_type?: Database["public"]["Enums"]["promoter_compensation_type"]
          created_at?: string
          effective_date?: string | null
          expiration_date?: string | null
          id?: string
          promoter_id?: string
          status?: Database["public"]["Enums"]["promoter_agreement_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "promoter_agreements_promoter_id_fkey"
            columns: ["promoter_id"]
            isOneToOne: false
            referencedRelation: "promoters"
            referencedColumns: ["id"]
          },
        ]
      }
      promoter_compensation_log: {
        Row: {
          amount: number
          created_at: string
          id: string
          paid_at: string
          promoter_id: string
          twelve_month_running_total: number
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          paid_at?: string
          promoter_id: string
          twelve_month_running_total?: number
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          paid_at?: string
          promoter_id?: string
          twelve_month_running_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "promoter_compensation_log_promoter_id_fkey"
            columns: ["promoter_id"]
            isOneToOne: false
            referencedRelation: "promoters"
            referencedColumns: ["id"]
          },
        ]
      }
      promoters: {
        Row: {
          client_id: string
          created_at: string
          created_by: string | null
          disciplinary_lookback_notes: string | null
          full_name: string
          id: string
          is_ineligible_person: boolean
          is_referral_source: boolean
          promoter_type: Database["public"]["Enums"]["promoter_type"]
          referral_category:
            | Database["public"]["Enums"]["referral_category"]
            | null
          requires_written_agreement: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          created_by?: string | null
          disciplinary_lookback_notes?: string | null
          full_name: string
          id?: string
          is_ineligible_person?: boolean
          is_referral_source?: boolean
          promoter_type?: Database["public"]["Enums"]["promoter_type"]
          referral_category?:
            | Database["public"]["Enums"]["referral_category"]
            | null
          requires_written_agreement?: boolean
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          created_by?: string | null
          disciplinary_lookback_notes?: string | null
          full_name?: string
          id?: string
          is_ineligible_person?: boolean
          is_referral_source?: boolean
          promoter_type?: Database["public"]["Enums"]["promoter_type"]
          referral_category?:
            | Database["public"]["Enums"]["referral_category"]
            | null
          requires_written_agreement?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      proposal_line_items: {
        Row: {
          created_at: string
          id: string
          item_description: string | null
          item_name: string
          item_type: string | null
          proposal_id: string
          quantity: number | null
          sort_order: number | null
          total_price: number | null
          unit_price: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          item_description?: string | null
          item_name: string
          item_type?: string | null
          proposal_id: string
          quantity?: number | null
          sort_order?: number | null
          total_price?: number | null
          unit_price?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          item_description?: string | null
          item_name?: string
          item_type?: string | null
          proposal_id?: string
          quantity?: number | null
          sort_order?: number | null
          total_price?: number | null
          unit_price?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "proposal_line_items_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      proposal_recipients: {
        Row: {
          accepted_at: string | null
          created_at: string
          declined_at: string | null
          delivery_type: string | null
          email: string
          full_name: string
          id: string
          proposal_id: string
          role_label: string | null
          viewed_at: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          declined_at?: string | null
          delivery_type?: string | null
          email: string
          full_name: string
          id?: string
          proposal_id: string
          role_label?: string | null
          viewed_at?: string | null
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          declined_at?: string | null
          delivery_type?: string | null
          email?: string
          full_name?: string
          id?: string
          proposal_id?: string
          role_label?: string | null
          viewed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "proposal_recipients_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      proposal_sections: {
        Row: {
          content: string | null
          created_at: string
          id: string
          proposal_id: string
          section_key: string
          section_order: number | null
          section_title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content?: string | null
          created_at?: string
          id?: string
          proposal_id: string
          section_key: string
          section_order?: number | null
          section_title: string
          updated_at?: string
        }
        Update: {
          content?: string | null
          created_at?: string
          id?: string
          proposal_id?: string
          section_key?: string
          section_order?: number | null
          section_title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "proposal_sections_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      proposal_signatures: {
        Row: {
          created_at: string
          id: string
          ip_address: string | null
          proposal_id: string
          signature_data: string | null
          signed_at: string
          signer_email: string
          signer_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          ip_address?: string | null
          proposal_id: string
          signature_data?: string | null
          signed_at?: string
          signer_email: string
          signer_name: string
        }
        Update: {
          created_at?: string
          id?: string
          ip_address?: string | null
          proposal_id?: string
          signature_data?: string | null
          signed_at?: string
          signer_email?: string
          signer_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "proposal_signatures_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      proposal_templates: {
        Row: {
          created_at: string
          default_contract_term: string | null
          default_monthly_fee: number | null
          default_setup_fee: number | null
          id: string
          industry_scope: string | null
          is_active: boolean | null
          proposal_type: string | null
          service_package: string | null
          template_config: Json | null
          template_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_contract_term?: string | null
          default_monthly_fee?: number | null
          default_setup_fee?: number | null
          id?: string
          industry_scope?: string | null
          is_active?: boolean | null
          proposal_type?: string | null
          service_package?: string | null
          template_config?: Json | null
          template_name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          default_contract_term?: string | null
          default_monthly_fee?: number | null
          default_setup_fee?: number | null
          id?: string
          industry_scope?: string | null
          is_active?: boolean | null
          proposal_type?: string | null
          service_package?: string | null
          template_config?: Json | null
          template_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      proposals: {
        Row: {
          accepted_at: string | null
          ad_spend_commitment: number | null
          assigned_operator_user_id: string | null
          assigned_salesman_user_id: string | null
          client_id: string | null
          company_id: string | null
          contact_id: string | null
          contract_term: string | null
          created_at: string
          created_by: string | null
          deal_id: string | null
          declined_at: string | null
          expires_at: string | null
          id: string
          internal_summary: string | null
          monthly_fee: number | null
          notes_client: string | null
          offer_summary: string | null
          pricing_model: string | null
          proposal_status: string
          proposal_title: string
          proposal_type: string
          prospect_id: string | null
          rejection_reason: string | null
          sent_at: string | null
          service_package_type: string | null
          setup_fee: number | null
          share_token: string | null
          template_id: string | null
          updated_at: string
          version_number: number | null
          viewed_at: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          ad_spend_commitment?: number | null
          assigned_operator_user_id?: string | null
          assigned_salesman_user_id?: string | null
          client_id?: string | null
          company_id?: string | null
          contact_id?: string | null
          contract_term?: string | null
          created_at?: string
          created_by?: string | null
          deal_id?: string | null
          declined_at?: string | null
          expires_at?: string | null
          id?: string
          internal_summary?: string | null
          monthly_fee?: number | null
          notes_client?: string | null
          offer_summary?: string | null
          pricing_model?: string | null
          proposal_status?: string
          proposal_title: string
          proposal_type?: string
          prospect_id?: string | null
          rejection_reason?: string | null
          sent_at?: string | null
          service_package_type?: string | null
          setup_fee?: number | null
          share_token?: string | null
          template_id?: string | null
          updated_at?: string
          version_number?: number | null
          viewed_at?: string | null
        }
        Update: {
          accepted_at?: string | null
          ad_spend_commitment?: number | null
          assigned_operator_user_id?: string | null
          assigned_salesman_user_id?: string | null
          client_id?: string | null
          company_id?: string | null
          contact_id?: string | null
          contract_term?: string | null
          created_at?: string
          created_by?: string | null
          deal_id?: string | null
          declined_at?: string | null
          expires_at?: string | null
          id?: string
          internal_summary?: string | null
          monthly_fee?: number | null
          notes_client?: string | null
          offer_summary?: string | null
          pricing_model?: string | null
          proposal_status?: string
          proposal_title?: string
          proposal_type?: string
          prospect_id?: string | null
          rejection_reason?: string | null
          sent_at?: string | null
          service_package_type?: string | null
          setup_fee?: number | null
          share_token?: string | null
          template_id?: string | null
          updated_at?: string
          version_number?: number | null
          viewed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "proposals_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposals_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "crm_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposals_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposals_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "crm_deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposals_prospect_id_fkey"
            columns: ["prospect_id"]
            isOneToOne: false
            referencedRelation: "prospects"
            referencedColumns: ["id"]
          },
        ]
      }
      prospects: {
        Row: {
          assigned_to: string | null
          budget_range: string | null
          business_name: string
          business_type: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          is_decision_maker: string | null
          meeting_date: string | null
          notes: string | null
          phone: string | null
          primary_location: string | null
          proposal_recipient_email: string | null
          reason_for_inquiry: string | null
          source: string | null
          stage: string
          status: string
          timeline: string | null
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          budget_range?: string | null
          business_name: string
          business_type?: string | null
          created_at?: string
          email: string
          full_name: string
          id?: string
          is_decision_maker?: string | null
          meeting_date?: string | null
          notes?: string | null
          phone?: string | null
          primary_location?: string | null
          proposal_recipient_email?: string | null
          reason_for_inquiry?: string | null
          source?: string | null
          stage?: string
          status?: string
          timeline?: string | null
          updated_at?: string
          website?: string | null
        }
        Update: {
          assigned_to?: string | null
          budget_range?: string | null
          business_name?: string
          business_type?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          is_decision_maker?: string | null
          meeting_date?: string | null
          notes?: string | null
          phone?: string | null
          primary_location?: string | null
          proposal_recipient_email?: string | null
          reason_for_inquiry?: string | null
          source?: string | null
          stage?: string
          status?: string
          timeline?: string | null
          updated_at?: string
          website?: string | null
        }
        Relationships: []
      }
      provision_queue: {
        Row: {
          automation_setup: boolean | null
          client_id: string
          created_at: string
          crm_setup: boolean | null
          errors: string[] | null
          id: string
          integrations_status: string | null
          provision_status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          automation_setup?: boolean | null
          client_id: string
          created_at?: string
          crm_setup?: boolean | null
          errors?: string[] | null
          id?: string
          integrations_status?: string | null
          provision_status?: string
          updated_at?: string
        }
        Update: {
          automation_setup?: boolean | null
          client_id?: string
          created_at?: string
          crm_setup?: boolean | null
          errors?: string[] | null
          id?: string
          integrations_status?: string | null
          provision_status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "provision_queue_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      public_upload_rate_limit: {
        Row: {
          bucket_window: string
          count: number
        }
        ComputedFields: never
        Insert: {
          bucket_window: string
          count?: number
        }
        Update: {
          bucket_window?: string
          count?: number
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          failures: number
          id: string
          last_ok_at: string | null
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          failures?: number
          id?: string
          last_ok_at?: string | null
          p256dh: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          failures?: number
          id?: string
          last_ok_at?: string | null
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      recommendation_package_links: {
        Row: {
          created_at: string
          id: string
          is_primary: boolean
          package_id: string
          priority_order: number
          recommendation_service_key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_primary?: boolean
          package_id: string
          priority_order?: number
          recommendation_service_key: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_primary?: boolean
          package_id?: string
          priority_order?: number
          recommendation_service_key?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recommendation_package_links_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "offer_packages"
            referencedColumns: ["id"]
          },
        ]
      }
      recommendation_runs: {
        Row: {
          client_id: string
          created_at: string
          id: string
          run_status: string
          run_summary: string | null
          top_projected_monthly_revenue_impact: number | null
          top_service_key: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          run_status?: string
          run_summary?: string | null
          top_projected_monthly_revenue_impact?: number | null
          top_service_key?: string | null
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          run_status?: string
          run_summary?: string | null
          top_projected_monthly_revenue_impact?: number | null
          top_service_key?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recommendation_runs_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      recommended_services: {
        Row: {
          client_id: string
          confidence_score: number | null
          created_at: string
          fit_score: number | null
          id: string
          priority_rank: number
          projected_annual_revenue_impact: number | null
          projected_booking_impact: number | null
          projected_conversion_impact: number | null
          projected_lead_impact: number | null
          projected_monthly_revenue_impact: number | null
          reason_summary: string | null
          recommendation_status: string
          recommended_package_id: string | null
          service_key: string
          service_name: string
          updated_at: string
          urgency_level: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          confidence_score?: number | null
          created_at?: string
          fit_score?: number | null
          id?: string
          priority_rank?: number
          projected_annual_revenue_impact?: number | null
          projected_booking_impact?: number | null
          projected_conversion_impact?: number | null
          projected_lead_impact?: number | null
          projected_monthly_revenue_impact?: number | null
          reason_summary?: string | null
          recommendation_status?: string
          recommended_package_id?: string | null
          service_key: string
          service_name: string
          updated_at?: string
          urgency_level?: string
        }
        Update: {
          client_id?: string
          confidence_score?: number | null
          created_at?: string
          fit_score?: number | null
          id?: string
          priority_rank?: number
          projected_annual_revenue_impact?: number | null
          projected_booking_impact?: number | null
          projected_conversion_impact?: number | null
          projected_lead_impact?: number | null
          projected_monthly_revenue_impact?: number | null
          reason_summary?: string | null
          recommendation_status?: string
          recommended_package_id?: string | null
          service_key?: string
          service_name?: string
          updated_at?: string
          urgency_level?: string
        }
        Relationships: [
          {
            foreignKeyName: "recommended_services_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recommended_services_recommended_package_id_fkey"
            columns: ["recommended_package_id"]
            isOneToOne: false
            referencedRelation: "offer_packages"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_attributions: {
        Row: {
          attributed_value: number | null
          created_at: string
          crm_deal_id: string | null
          id: string
          promoter_id: string
          referred_contact_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attributed_value?: number | null
          created_at?: string
          crm_deal_id?: string | null
          id?: string
          promoter_id: string
          referred_contact_id?: string | null
          updated_at?: string
        }
        Update: {
          attributed_value?: number | null
          created_at?: string
          crm_deal_id?: string | null
          id?: string
          promoter_id?: string
          referred_contact_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "referral_attributions_crm_deal_id_fkey"
            columns: ["crm_deal_id"]
            isOneToOne: false
            referencedRelation: "crm_deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referral_attributions_promoter_id_fkey"
            columns: ["promoter_id"]
            isOneToOne: false
            referencedRelation: "promoters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referral_attributions_referred_contact_id_fkey"
            columns: ["referred_contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      renewal_records: {
        Row: {
          client_id: string
          contract_record_id: string | null
          created_at: string | null
          id: string
          months_remaining: number | null
          notes: string | null
          renewal_date: string | null
          renewal_owner_user_id: string | null
          renewal_status: string
          subscription_id: string | null
          updated_at: string | null
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          contract_record_id?: string | null
          created_at?: string | null
          id?: string
          months_remaining?: number | null
          notes?: string | null
          renewal_date?: string | null
          renewal_owner_user_id?: string | null
          renewal_status?: string
          subscription_id?: string | null
          updated_at?: string | null
          workspace_id?: string | null
        }
        Update: {
          client_id?: string
          contract_record_id?: string | null
          created_at?: string | null
          id?: string
          months_remaining?: number | null
          notes?: string | null
          renewal_date?: string | null
          renewal_owner_user_id?: string | null
          renewal_status?: string
          subscription_id?: string | null
          updated_at?: string | null
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "renewal_records_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "renewal_records_contract_record_id_fkey"
            columns: ["contract_record_id"]
            isOneToOne: false
            referencedRelation: "contract_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "renewal_records_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "renewal_records_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      review_recovery_tasks: {
        Row: {
          assigned_user: string | null
          client_id: string
          created_at: string
          id: string
          notes: string | null
          resolved_at: string | null
          review_request_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_user?: string | null
          client_id: string
          created_at?: string
          id?: string
          notes?: string | null
          resolved_at?: string | null
          review_request_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          assigned_user?: string | null
          client_id?: string
          created_at?: string
          id?: string
          notes?: string | null
          resolved_at?: string | null
          review_request_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "review_recovery_tasks_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "review_recovery_tasks_review_request_id_fkey"
            columns: ["review_request_id"]
            isOneToOne: false
            referencedRelation: "review_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      review_requests: {
        Row: {
          calendar_event_id: string | null
          channel: string
          client_id: string
          contact_id: string | null
          created_at: string
          customer_email: string | null
          customer_name: string
          customer_phone: string | null
          feedback_at: string | null
          feedback_text: string | null
          id: string
          opened_at: string | null
          platform: string | null
          public_review_left: boolean | null
          rating: number | null
          recovery_needed: boolean | null
          sent_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          calendar_event_id?: string | null
          channel?: string
          client_id: string
          contact_id?: string | null
          created_at?: string
          customer_email?: string | null
          customer_name: string
          customer_phone?: string | null
          feedback_at?: string | null
          feedback_text?: string | null
          id?: string
          opened_at?: string | null
          platform?: string | null
          public_review_left?: boolean | null
          rating?: number | null
          recovery_needed?: boolean | null
          sent_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          calendar_event_id?: string | null
          channel?: string
          client_id?: string
          contact_id?: string | null
          created_at?: string
          customer_email?: string | null
          customer_name?: string
          customer_phone?: string | null
          feedback_at?: string | null
          feedback_text?: string | null
          id?: string
          opened_at?: string | null
          platform?: string | null
          public_review_left?: boolean | null
          rating?: number | null
          recovery_needed?: boolean | null
          sent_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "review_requests_calendar_event_id_fkey"
            columns: ["calendar_event_id"]
            isOneToOne: false
            referencedRelation: "calendar_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "review_requests_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "review_requests_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_meetings: {
        Row: {
          action_items: string | null
          assigned_salesman_user_id: string | null
          attended: boolean | null
          client_id: string | null
          company_id: string | null
          contact_id: string | null
          created_at: string
          daily_room_name: string | null
          daily_room_url: string | null
          deal_id: string | null
          description: string | null
          end_time: string | null
          id: string
          location: string | null
          meeting_ended_at: string | null
          meeting_outcome: string | null
          meeting_started_at: string | null
          meeting_type: string
          prospect_id: string | null
          source_calendar_id: string | null
          source_type: string | null
          start_time: string | null
          status: string
          summary_notes: string | null
          timezone: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action_items?: string | null
          assigned_salesman_user_id?: string | null
          attended?: boolean | null
          client_id?: string | null
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          daily_room_name?: string | null
          daily_room_url?: string | null
          deal_id?: string | null
          description?: string | null
          end_time?: string | null
          id?: string
          location?: string | null
          meeting_ended_at?: string | null
          meeting_outcome?: string | null
          meeting_started_at?: string | null
          meeting_type?: string
          prospect_id?: string | null
          source_calendar_id?: string | null
          source_type?: string | null
          start_time?: string | null
          status?: string
          summary_notes?: string | null
          timezone?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          action_items?: string | null
          assigned_salesman_user_id?: string | null
          attended?: boolean | null
          client_id?: string | null
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          daily_room_name?: string | null
          daily_room_url?: string | null
          deal_id?: string | null
          description?: string | null
          end_time?: string | null
          id?: string
          location?: string | null
          meeting_ended_at?: string | null
          meeting_outcome?: string | null
          meeting_started_at?: string | null
          meeting_type?: string
          prospect_id?: string | null
          source_calendar_id?: string | null
          source_type?: string | null
          start_time?: string | null
          status?: string
          summary_notes?: string | null
          timezone?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_meetings_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_meetings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "crm_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_meetings_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_meetings_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "crm_deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_meetings_prospect_id_fkey"
            columns: ["prospect_id"]
            isOneToOne: false
            referencedRelation: "prospects"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_rep_days_off: {
        Row: {
          created_at: string
          day: string
          id: string
          logged_by: string | null
          reason: string | null
          tz: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day: string
          id?: string
          logged_by?: string | null
          reason?: string | null
          tz?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          day?: string
          id?: string
          logged_by?: string | null
          reason?: string | null
          tz?: string | null
          user_id?: string
        }
        Relationships: []
      }
      sec_adv_services: {
        Row: {
          crd: string
          created_at: string
          firm_name: string | null
          focus_label: string | null
          imported_at: string
          sec_number: string | null
          services: string[]
          source_file: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          crd: string
          created_at?: string
          firm_name?: string | null
          focus_label?: string | null
          imported_at?: string
          sec_number?: string | null
          services?: string[]
          source_file?: string | null
          updated_at?: string
        }
        Update: {
          crd?: string
          created_at?: string
          firm_name?: string | null
          focus_label?: string | null
          imported_at?: string
          sec_number?: string | null
          services?: string[]
          source_file?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      seo_competitor_gaps: {
        Row: {
          client_id: string
          competitor_domains: string
          content_gaps: NonNullable<Json>
          generated_at: string
          id: string
          keyword_gaps: NonNullable<Json>
          positioning_opportunities: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          client_id: string
          competitor_domains: string
          content_gaps?: NonNullable<Json>
          generated_at?: string
          id?: string
          keyword_gaps?: NonNullable<Json>
          positioning_opportunities?: NonNullable<Json>
        }
        Update: {
          client_id?: string
          competitor_domains?: string
          content_gaps?: NonNullable<Json>
          generated_at?: string
          id?: string
          keyword_gaps?: NonNullable<Json>
          positioning_opportunities?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "seo_competitor_gaps_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      seo_competitors: {
        Row: {
          authority_score: number | null
          client_id: string
          created_at: string
          domain: string
          estimated_traffic: string | null
          gbp_profile_url: string | null
          id: string
          keywords_count: number | null
          strengths: string[] | null
          updated_at: string
          weaknesses: string[] | null
        }
        ComputedFields: never
        Insert: {
          authority_score?: number | null
          client_id: string
          created_at?: string
          domain: string
          estimated_traffic?: string | null
          gbp_profile_url?: string | null
          id?: string
          keywords_count?: number | null
          strengths?: string[] | null
          updated_at?: string
          weaknesses?: string[] | null
        }
        Update: {
          authority_score?: number | null
          client_id?: string
          created_at?: string
          domain?: string
          estimated_traffic?: string | null
          gbp_profile_url?: string | null
          id?: string
          keywords_count?: number | null
          strengths?: string[] | null
          updated_at?: string
          weaknesses?: string[] | null
        }
        Relationships: [
          {
            foreignKeyName: "seo_competitors_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      seo_content_opportunities: {
        Row: {
          brief: string | null
          brief_generated_at: string | null
          client_id: string
          created_at: string
          id: string
          opportunity_type: string
          priority: string
          status: string
          target_keyword: string | null
          topic_title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brief?: string | null
          brief_generated_at?: string | null
          client_id: string
          created_at?: string
          id?: string
          opportunity_type?: string
          priority?: string
          status?: string
          target_keyword?: string | null
          topic_title: string
          updated_at?: string
        }
        Update: {
          brief?: string | null
          brief_generated_at?: string | null
          client_id?: string
          created_at?: string
          id?: string
          opportunity_type?: string
          priority?: string
          status?: string
          target_keyword?: string | null
          topic_title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "seo_content_opportunities_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      seo_issues: {
        Row: {
          category: string | null
          client_id: string
          created_at: string
          id: string
          issue_title: string
          recommendation: string | null
          severity: string | null
          status: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          client_id: string
          created_at?: string
          id?: string
          issue_title: string
          recommendation?: string | null
          severity?: string | null
          status?: string | null
          updated_at?: string
        }
        Update: {
          category?: string | null
          client_id?: string
          created_at?: string
          id?: string
          issue_title?: string
          recommendation?: string | null
          severity?: string | null
          status?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "seo_issues_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      seo_keywords: {
        Row: {
          clicks: number | null
          client_id: string
          created_at: string
          difficulty: number | null
          id: string
          keyword: string
          last_synced_at: string | null
          position: number | null
          previous_position: number | null
          search_volume: number | null
          updated_at: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          clicks?: number | null
          client_id: string
          created_at?: string
          difficulty?: number | null
          id?: string
          keyword: string
          last_synced_at?: string | null
          position?: number | null
          previous_position?: number | null
          search_volume?: number | null
          updated_at?: string
          url?: string | null
        }
        Update: {
          clicks?: number | null
          client_id?: string
          created_at?: string
          difficulty?: number | null
          id?: string
          keyword?: string
          last_synced_at?: string | null
          position?: number | null
          previous_position?: number | null
          search_volume?: number | null
          updated_at?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "seo_keywords_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      seo_local_visibility: {
        Row: {
          client_id: string
          created_at: string
          id: string
          location_name: string
          notes: string | null
          updated_at: string
          visibility_status: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          location_name: string
          notes?: string | null
          updated_at?: string
          visibility_status?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          location_name?: string
          notes?: string | null
          updated_at?: string
          visibility_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "seo_local_visibility_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      seo_performance_scores: {
        Row: {
          client_id: string
          cls: number | null
          fetched_at: string
          id: string
          lcp_ms: number | null
          mobile_score: number | null
          performance_score: number | null
          tbt_ms: number | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          cls?: number | null
          fetched_at?: string
          id?: string
          lcp_ms?: number | null
          mobile_score?: number | null
          performance_score?: number | null
          tbt_ms?: number | null
        }
        Update: {
          client_id?: string
          cls?: number | null
          fetched_at?: string
          id?: string
          lcp_ms?: number | null
          mobile_score?: number | null
          performance_score?: number | null
          tbt_ms?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "seo_performance_scores_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      seo_run_log: {
        Row: {
          clients_processed: number
          created_at: string
          failures: NonNullable<Json>
          id: string
          total_content: number
          total_issues: number
          total_keywords: number
          total_locations: number
          triggered_by: string
        }
        ComputedFields: never
        Insert: {
          clients_processed?: number
          created_at?: string
          failures?: NonNullable<Json>
          id?: string
          total_content?: number
          total_issues?: number
          total_keywords?: number
          total_locations?: number
          triggered_by: string
        }
        Update: {
          clients_processed?: number
          created_at?: string
          failures?: NonNullable<Json>
          id?: string
          total_content?: number
          total_issues?: number
          total_keywords?: number
          total_locations?: number
          triggered_by?: string
        }
        Relationships: []
      }
      service_catalog: {
        Row: {
          client_id: string
          created_at: string
          display_order: number
          display_price_text: string | null
          id: string
          internal_service_key: string | null
          linked_appointment_type_id: string | null
          linked_calendar_id: string | null
          linked_form_id: string | null
          linked_page_id: string | null
          service_category: string | null
          service_description: string | null
          service_name: string
          service_slug: string | null
          service_status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          display_order?: number
          display_price_text?: string | null
          id?: string
          internal_service_key?: string | null
          linked_appointment_type_id?: string | null
          linked_calendar_id?: string | null
          linked_form_id?: string | null
          linked_page_id?: string | null
          service_category?: string | null
          service_description?: string | null
          service_name: string
          service_slug?: string | null
          service_status?: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          display_order?: number
          display_price_text?: string | null
          id?: string
          internal_service_key?: string | null
          linked_appointment_type_id?: string | null
          linked_calendar_id?: string | null
          linked_form_id?: string | null
          linked_page_id?: string | null
          service_category?: string | null
          service_description?: string | null
          service_name?: string
          service_slug?: string | null
          service_status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_catalog_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_catalog_linked_appointment_type_id_fkey"
            columns: ["linked_appointment_type_id"]
            isOneToOne: false
            referencedRelation: "calendar_appointment_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_catalog_linked_calendar_id_fkey"
            columns: ["linked_calendar_id"]
            isOneToOne: false
            referencedRelation: "calendars"
            referencedColumns: ["id"]
          },
        ]
      }
      snapshot_records: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          snapshot_key: string
          snapshot_name: string
          snapshot_payload: Json | null
          snapshot_scope: string
          snapshot_type: string
          source_template_id: string | null
          source_workspace_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          snapshot_key: string
          snapshot_name: string
          snapshot_payload?: Json | null
          snapshot_scope?: string
          snapshot_type?: string
          source_template_id?: string | null
          source_workspace_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          snapshot_key?: string
          snapshot_name?: string
          snapshot_payload?: Json | null
          snapshot_scope?: string
          snapshot_type?: string
          source_template_id?: string | null
          source_workspace_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "snapshot_records_source_template_id_fkey"
            columns: ["source_template_id"]
            isOneToOne: false
            referencedRelation: "workspace_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "snapshot_records_source_workspace_id_fkey"
            columns: ["source_workspace_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      social_accounts: {
        Row: {
          client_id: string
          created_at: string
          followers: number | null
          handle: string | null
          id: string
          platform: string
          profile_url: string | null
          status: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          followers?: number | null
          handle?: string | null
          id?: string
          platform: string
          profile_url?: string | null
          status?: string | null
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          followers?: number | null
          handle?: string | null
          id?: string
          platform?: string
          profile_url?: string | null
          status?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_accounts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      social_posts: {
        Row: {
          account_id: string | null
          approval_status: string | null
          bookings: number | null
          caption: string | null
          client_id: string
          comments: number | null
          compliance_approved_at: string | null
          compliance_approved_by: string | null
          created_at: string
          created_by: string | null
          dms: number | null
          id: string
          impressions: number | null
          likes: number | null
          media_url: string | null
          platforms: string[] | null
          profile_views: number | null
          published_at: string | null
          reach: number | null
          saves: number | null
          scheduled_at: string | null
          shares: number | null
          status: string | null
          strategy_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          approval_status?: string | null
          bookings?: number | null
          caption?: string | null
          client_id: string
          comments?: number | null
          compliance_approved_at?: string | null
          compliance_approved_by?: string | null
          created_at?: string
          created_by?: string | null
          dms?: number | null
          id?: string
          impressions?: number | null
          likes?: number | null
          media_url?: string | null
          platforms?: string[] | null
          profile_views?: number | null
          published_at?: string | null
          reach?: number | null
          saves?: number | null
          scheduled_at?: string | null
          shares?: number | null
          status?: string | null
          strategy_id?: string | null
          updated_at?: string
        }
        Update: {
          account_id?: string | null
          approval_status?: string | null
          bookings?: number | null
          caption?: string | null
          client_id?: string
          comments?: number | null
          compliance_approved_at?: string | null
          compliance_approved_by?: string | null
          created_at?: string
          created_by?: string | null
          dms?: number | null
          id?: string
          impressions?: number | null
          likes?: number | null
          media_url?: string | null
          platforms?: string[] | null
          profile_views?: number | null
          published_at?: string | null
          reach?: number | null
          saves?: number | null
          scheduled_at?: string | null
          shares?: number | null
          status?: string | null
          strategy_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_posts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "social_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_posts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_posts_strategy_id_fkey"
            columns: ["strategy_id"]
            isOneToOne: false
            referencedRelation: "growth_strategies"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          ad_spend_commitment_amount: number | null
          auto_renew: boolean | null
          billing_account_id: string
          billing_frequency: string
          client_id: string
          contract_end_date: string | null
          contract_length_months: number | null
          contract_start_date: string | null
          created_at: string
          id: string
          last_invoice_date: string | null
          monthly_amount: number | null
          next_invoice_date: string | null
          proposal_id: string | null
          service_package_type: string | null
          setup_fee_amount: number | null
          stripe_customer_id: string | null
          stripe_price_id: string | null
          stripe_subscription_id: string | null
          subscription_name: string
          subscription_status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ad_spend_commitment_amount?: number | null
          auto_renew?: boolean | null
          billing_account_id: string
          billing_frequency?: string
          client_id: string
          contract_end_date?: string | null
          contract_length_months?: number | null
          contract_start_date?: string | null
          created_at?: string
          id?: string
          last_invoice_date?: string | null
          monthly_amount?: number | null
          next_invoice_date?: string | null
          proposal_id?: string | null
          service_package_type?: string | null
          setup_fee_amount?: number | null
          stripe_customer_id?: string | null
          stripe_price_id?: string | null
          stripe_subscription_id?: string | null
          subscription_name: string
          subscription_status?: string
          updated_at?: string
        }
        Update: {
          ad_spend_commitment_amount?: number | null
          auto_renew?: boolean | null
          billing_account_id?: string
          billing_frequency?: string
          client_id?: string
          contract_end_date?: string | null
          contract_length_months?: number | null
          contract_start_date?: string | null
          created_at?: string
          id?: string
          last_invoice_date?: string | null
          monthly_amount?: number | null
          next_invoice_date?: string | null
          proposal_id?: string | null
          service_package_type?: string | null
          setup_fee_amount?: number | null
          stripe_customer_id?: string | null
          stripe_price_id?: string | null
          stripe_subscription_id?: string | null
          subscription_name?: string
          subscription_status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_billing_account_id_fkey"
            columns: ["billing_account_id"]
            isOneToOne: false
            referencedRelation: "billing_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      support_comments: {
        Row: {
          author_user_id: string | null
          client_id: string
          comment_body: string
          created_at: string | null
          id: string
          is_internal: boolean | null
          ticket_id: string
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          author_user_id?: string | null
          client_id: string
          comment_body: string
          created_at?: string | null
          id?: string
          is_internal?: boolean | null
          ticket_id: string
          workspace_id?: string | null
        }
        Update: {
          author_user_id?: string | null
          client_id?: string
          comment_body?: string
          created_at?: string | null
          id?: string
          is_internal?: boolean | null
          ticket_id?: string
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "support_comments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_comments_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_comments_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      support_requests: {
        Row: {
          alerted_at: string | null
          area: string | null
          build: string | null
          client_id: string | null
          created_at: string
          email: string | null
          id: string
          kind: string
          message: string
          name: string | null
          page_url: string | null
          replied_at: string | null
          replied_by: string | null
          reply: string | null
          request_type: string | null
          status: string
          updated_at: string
          urgency: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          alerted_at?: string | null
          area?: string | null
          build?: string | null
          client_id?: string | null
          created_at?: string
          email?: string | null
          id?: string
          kind?: string
          message: string
          name?: string | null
          page_url?: string | null
          replied_at?: string | null
          replied_by?: string | null
          reply?: string | null
          request_type?: string | null
          status?: string
          updated_at?: string
          urgency?: string
          user_id?: string
        }
        Update: {
          alerted_at?: string | null
          area?: string | null
          build?: string | null
          client_id?: string | null
          created_at?: string
          email?: string | null
          id?: string
          kind?: string
          message?: string
          name?: string | null
          page_url?: string | null
          replied_at?: string | null
          replied_by?: string | null
          reply?: string | null
          request_type?: string | null
          status?: string
          updated_at?: string
          urgency?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_requests_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          assigned_user_id: string | null
          client_id: string
          created_at: string | null
          created_by_user_id: string | null
          id: string
          resolution_summary: string | null
          resolved_at: string | null
          ticket_category: string
          ticket_description: string | null
          ticket_priority: string
          ticket_status: string
          ticket_subject: string
          updated_at: string | null
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_user_id?: string | null
          client_id: string
          created_at?: string | null
          created_by_user_id?: string | null
          id?: string
          resolution_summary?: string | null
          resolved_at?: string | null
          ticket_category?: string
          ticket_description?: string | null
          ticket_priority?: string
          ticket_status?: string
          ticket_subject: string
          updated_at?: string | null
          workspace_id?: string | null
        }
        Update: {
          assigned_user_id?: string | null
          client_id?: string
          created_at?: string | null
          created_by_user_id?: string | null
          id?: string
          resolution_summary?: string | null
          resolved_at?: string | null
          ticket_category?: string
          ticket_description?: string | null
          ticket_priority?: string
          ticket_status?: string
          ticket_subject?: string
          updated_at?: string | null
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "support_tickets_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      svc_assets: {
        Row: {
          client_id: string
          client_visible: boolean
          created_at: string
          duration_s: number | null
          folder: string
          height: number | null
          id: string
          kind: string
          meta: NonNullable<Json>
          mime: string | null
          module: string
          name: string
          note: string | null
          parent_id: string | null
          size_bytes: number | null
          status: string
          storage_path: string | null
          tags: string[]
          updated_at: string
          uploaded_by: string | null
          url: string | null
          version: number
          width: number | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          client_visible?: boolean
          created_at?: string
          duration_s?: number | null
          folder?: string
          height?: number | null
          id?: string
          kind?: string
          meta?: NonNullable<Json>
          mime?: string | null
          module: string
          name: string
          note?: string | null
          parent_id?: string | null
          size_bytes?: number | null
          status?: string
          storage_path?: string | null
          tags?: string[]
          updated_at?: string
          uploaded_by?: string | null
          url?: string | null
          version?: number
          width?: number | null
        }
        Update: {
          client_id?: string
          client_visible?: boolean
          created_at?: string
          duration_s?: number | null
          folder?: string
          height?: number | null
          id?: string
          kind?: string
          meta?: NonNullable<Json>
          mime?: string | null
          module?: string
          name?: string
          note?: string | null
          parent_id?: string | null
          size_bytes?: number | null
          status?: string
          storage_path?: string | null
          tags?: string[]
          updated_at?: string
          uploaded_by?: string | null
          url?: string | null
          version?: number
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "svc_assets_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "svc_assets_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "svc_assets"
            referencedColumns: ["id"]
          },
        ]
      }
      svc_client_plan: {
        Row: {
          client_id: string
          deliverables: NonNullable<Json>
          goal: string | null
          goal_metric: string | null
          goal_target: number | null
          module_access: NonNullable<Json>
          next_checkin: string | null
          notes: string | null
          tools: NonNullable<Json>
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          deliverables?: NonNullable<Json>
          goal?: string | null
          goal_metric?: string | null
          goal_target?: number | null
          module_access?: NonNullable<Json>
          next_checkin?: string | null
          notes?: string | null
          tools?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          client_id?: string
          deliverables?: NonNullable<Json>
          goal?: string | null
          goal_metric?: string | null
          goal_target?: number | null
          module_access?: NonNullable<Json>
          next_checkin?: string | null
          notes?: string | null
          tools?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "svc_client_plan_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      svc_client_services: {
        Row: {
          access_needed: string | null
          client_access: string
          client_id: string
          created_at: string
          created_by: string | null
          id: string
          module: string
          notes: string | null
          paused: boolean
          started_on: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_needed?: string | null
          client_access?: string
          client_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          module: string
          notes?: string | null
          paused?: boolean
          started_on?: string
          updated_at?: string
        }
        Update: {
          access_needed?: string | null
          client_access?: string
          client_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          module?: string
          notes?: string | null
          paused?: boolean
          started_on?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "svc_client_services_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      svc_connections: {
        Row: {
          client_id: string
          connected_at: string | null
          handle: string | null
          id: string
          note: string | null
          platform: string
          status: string
          updated_at: string
          updated_by: string | null
          url: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          connected_at?: string | null
          handle?: string | null
          id?: string
          note?: string | null
          platform: string
          status?: string
          updated_at?: string
          updated_by?: string | null
          url?: string | null
        }
        Update: {
          client_id?: string
          connected_at?: string | null
          handle?: string | null
          id?: string
          note?: string | null
          platform?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "svc_connections_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      svc_metrics: {
        Row: {
          client_id: string
          entered_by: string | null
          id: string
          metric: string
          module: string
          note: string | null
          period: string
          updated_at: string
          value: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          entered_by?: string | null
          id?: string
          metric: string
          module: string
          note?: string | null
          period: string
          updated_at?: string
          value: number
        }
        Update: {
          client_id?: string
          entered_by?: string | null
          id?: string
          metric?: string
          module?: string
          note?: string | null
          period?: string
          updated_at?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "svc_metrics_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      svc_records: {
        Row: {
          assigned_to: string | null
          client_id: string
          client_visible: boolean
          created_at: string
          created_by: string | null
          data: NonNullable<Json>
          due_on: string | null
          id: string
          kind: string
          module: string
          position: number
          scheduled_at: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          client_id: string
          client_visible?: boolean
          created_at?: string
          created_by?: string | null
          data?: NonNullable<Json>
          due_on?: string | null
          id?: string
          kind: string
          module: string
          position?: number
          scheduled_at?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          client_id?: string
          client_visible?: boolean
          created_at?: string
          created_by?: string | null
          data?: NonNullable<Json>
          due_on?: string | null
          id?: string
          kind?: string
          module?: string
          position?: number
          scheduled_at?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "svc_records_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      svc_work_items: {
        Row: {
          approval_note: string | null
          approval_status: string | null
          approved_at: string | null
          approved_by: string | null
          assigned_to: string | null
          client_id: string
          client_visible: boolean
          created_at: string
          created_by: string | null
          details: string | null
          done_at: string | null
          done_by: string | null
          due_on: string | null
          id: string
          link_url: string | null
          module: string
          needs_approval: boolean
          position: number
          recurrence: string | null
          sent_for_approval_at: string | null
          stage: number
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approval_note?: string | null
          approval_status?: string | null
          approved_at?: string | null
          approved_by?: string | null
          assigned_to?: string | null
          client_id: string
          client_visible?: boolean
          created_at?: string
          created_by?: string | null
          details?: string | null
          done_at?: string | null
          done_by?: string | null
          due_on?: string | null
          id?: string
          link_url?: string | null
          module: string
          needs_approval?: boolean
          position?: number
          recurrence?: string | null
          sent_for_approval_at?: string | null
          stage?: number
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          approval_note?: string | null
          approval_status?: string | null
          approved_at?: string | null
          approved_by?: string | null
          assigned_to?: string | null
          client_id?: string
          client_visible?: boolean
          created_at?: string
          created_by?: string | null
          details?: string | null
          done_at?: string | null
          done_by?: string | null
          due_on?: string | null
          id?: string
          link_url?: string | null
          module?: string
          needs_approval?: boolean
          position?: number
          recurrence?: string | null
          sent_for_approval_at?: string | null
          stage?: number
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "svc_work_items_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          active_status: boolean
          client_id: string
          created_at: string
          email: string | null
          full_name: string
          hourly_rate: number | null
          id: string
          notes: string | null
          pay_type: string
          payment_method_status: string | null
          payroll_frequency: string | null
          role: string | null
          salary_amount: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active_status?: boolean
          client_id: string
          created_at?: string
          email?: string | null
          full_name: string
          hourly_rate?: number | null
          id?: string
          notes?: string | null
          pay_type?: string
          payment_method_status?: string | null
          payroll_frequency?: string | null
          role?: string | null
          salary_amount?: number | null
          updated_at?: string
        }
        Update: {
          active_status?: boolean
          client_id?: string
          created_at?: string
          email?: string | null
          full_name?: string
          hourly_rate?: number | null
          id?: string
          notes?: string | null
          pay_type?: string
          payment_method_status?: string | null
          payroll_frequency?: string | null
          role?: string | null
          salary_amount?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_members_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      template_components: {
        Row: {
          component_config: Json | null
          component_key: string
          component_order: number
          component_type: string
          created_at: string
          id: string
          is_active: boolean
          template_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          component_config?: Json | null
          component_key: string
          component_order?: number
          component_type: string
          created_at?: string
          id?: string
          is_active?: boolean
          template_id: string
          updated_at?: string
        }
        Update: {
          component_config?: Json | null
          component_key?: string
          component_order?: number
          component_type?: string
          created_at?: string
          id?: string
          is_active?: boolean
          template_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "template_components_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "workspace_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      template_deployments: {
        Row: {
          created_at: string
          deployed_at: string | null
          deployed_by: string | null
          deployment_status: string
          id: string
          template_id: string | null
          updated_at: string
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deployed_at?: string | null
          deployed_by?: string | null
          deployment_status?: string
          id?: string
          template_id?: string | null
          updated_at?: string
          workspace_id?: string | null
        }
        Update: {
          created_at?: string
          deployed_at?: string | null
          deployed_by?: string | null
          deployment_status?: string
          id?: string
          template_id?: string | null
          updated_at?: string
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "template_deployments_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "workspace_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "template_deployments_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      testimonials: {
        Row: {
          client_id: string
          created_at: string
          created_by: string | null
          disclosed_client_status: boolean
          disclosed_compensation: boolean
          disclosed_conflicts: boolean
          disclosure_delivered_at: string | null
          disclosure_method:
            | Database["public"]["Enums"]["testimonial_disclosure_method"]
            | null
          id: string
          material_id: string | null
          promoter_id: string
          testimonial_text: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          created_by?: string | null
          disclosed_client_status?: boolean
          disclosed_compensation?: boolean
          disclosed_conflicts?: boolean
          disclosure_delivered_at?: string | null
          disclosure_method?:
            | Database["public"]["Enums"]["testimonial_disclosure_method"]
            | null
          id?: string
          material_id?: string | null
          promoter_id: string
          testimonial_text: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          created_by?: string | null
          disclosed_client_status?: boolean
          disclosed_compensation?: boolean
          disclosed_conflicts?: boolean
          disclosure_delivered_at?: string | null
          disclosure_method?:
            | Database["public"]["Enums"]["testimonial_disclosure_method"]
            | null
          id?: string
          material_id?: string | null
          promoter_id?: string
          testimonial_text?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "testimonials_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "marketing_materials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "testimonials_promoter_id_fkey"
            columns: ["promoter_id"]
            isOneToOne: false
            referencedRelation: "promoters"
            referencedColumns: ["id"]
          },
        ]
      }
      time_entries: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          billable_status: string | null
          break_minutes: number | null
          client_id: string
          created_at: string
          detailed_notes: string | null
          end_time: string | null
          entry_date: string
          entry_method: string
          entry_status: string
          id: string
          labor_category: string | null
          linked_appointment_id: string | null
          linked_campaign_id: string | null
          linked_company_id: string | null
          linked_contact_id: string | null
          linked_deal_id: string | null
          linked_module: string | null
          linked_project_type: string | null
          linked_task_id: string | null
          note_summary: string | null
          start_time: string | null
          submitted_at: string | null
          timesheet_id: string | null
          total_hours: number | null
          total_minutes: number | null
          updated_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          billable_status?: string | null
          break_minutes?: number | null
          client_id: string
          created_at?: string
          detailed_notes?: string | null
          end_time?: string | null
          entry_date?: string
          entry_method?: string
          entry_status?: string
          id?: string
          labor_category?: string | null
          linked_appointment_id?: string | null
          linked_campaign_id?: string | null
          linked_company_id?: string | null
          linked_contact_id?: string | null
          linked_deal_id?: string | null
          linked_module?: string | null
          linked_project_type?: string | null
          linked_task_id?: string | null
          note_summary?: string | null
          start_time?: string | null
          submitted_at?: string | null
          timesheet_id?: string | null
          total_hours?: never
          total_minutes?: number | null
          updated_at?: string
          worker_id: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          billable_status?: string | null
          break_minutes?: number | null
          client_id?: string
          created_at?: string
          detailed_notes?: string | null
          end_time?: string | null
          entry_date?: string
          entry_method?: string
          entry_status?: string
          id?: string
          labor_category?: string | null
          linked_appointment_id?: string | null
          linked_campaign_id?: string | null
          linked_company_id?: string | null
          linked_contact_id?: string | null
          linked_deal_id?: string | null
          linked_module?: string | null
          linked_project_type?: string | null
          linked_task_id?: string | null
          note_summary?: string | null
          start_time?: string | null
          submitted_at?: string | null
          timesheet_id?: string | null
          total_hours?: never
          total_minutes?: number | null
          updated_at?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "time_entries_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_entries_timesheet_id_fkey"
            columns: ["timesheet_id"]
            isOneToOne: false
            referencedRelation: "timesheets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_entries_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      timesheets: {
        Row: {
          approval_comment: string | null
          approved_at: string | null
          approved_by: string | null
          client_id: string
          created_at: string
          id: string
          locked_at: string | null
          pay_period_end: string
          pay_period_start: string
          rejected_at: string | null
          rejection_reason: string | null
          status: string
          submitted_at: string | null
          total_billable_hours: number
          total_hours: number
          total_nonbillable_hours: number
          total_notes_count: number
          total_overtime_hours: number
          updated_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          approval_comment?: string | null
          approved_at?: string | null
          approved_by?: string | null
          client_id: string
          created_at?: string
          id?: string
          locked_at?: string | null
          pay_period_end: string
          pay_period_start: string
          rejected_at?: string | null
          rejection_reason?: string | null
          status?: string
          submitted_at?: string | null
          total_billable_hours?: number
          total_hours?: number
          total_nonbillable_hours?: number
          total_notes_count?: number
          total_overtime_hours?: number
          updated_at?: string
          worker_id: string
        }
        Update: {
          approval_comment?: string | null
          approved_at?: string | null
          approved_by?: string | null
          client_id?: string
          created_at?: string
          id?: string
          locked_at?: string | null
          pay_period_end?: string
          pay_period_start?: string
          rejected_at?: string | null
          rejection_reason?: string | null
          status?: string
          submitted_at?: string | null
          total_billable_hours?: number
          total_hours?: number
          total_nonbillable_hours?: number
          total_notes_count?: number
          total_overtime_hours?: number
          updated_at?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "timesheets_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timesheets_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "workers"
            referencedColumns: ["id"]
          },
        ]
      }
      training_user_access: {
        Row: {
          client_id: string
          created_at: string
          id: string
          required_courses: Json | null
          training_scope: string
          updated_at: string
          workspace_user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          required_courses?: Json | null
          training_scope?: string
          updated_at?: string
          workspace_user_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          required_courses?: Json | null
          training_scope?: string
          updated_at?: string
          workspace_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_user_access_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_user_access_workspace_user_id_fkey"
            columns: ["workspace_user_id"]
            isOneToOne: true
            referencedRelation: "workspace_users"
            referencedColumns: ["id"]
          },
        ]
      }
      trigger_profiles: {
        Row: {
          config: Json | null
          created_at: string
          id: string
          is_active: boolean | null
          profile_key: string
          profile_name: string
          scope_type: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          config?: Json | null
          created_at?: string
          id?: string
          is_active?: boolean | null
          profile_key: string
          profile_name: string
          scope_type?: string | null
          updated_at?: string
        }
        Update: {
          config?: Json | null
          created_at?: string
          id?: string
          is_active?: boolean | null
          profile_key?: string
          profile_name?: string
          scope_type?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      upsell_opportunities: {
        Row: {
          client_id: string
          created_at: string | null
          description: string | null
          estimated_value: number | null
          id: string
          opportunity_type: string
          status: string
          title: string
          updated_at: string | null
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string | null
          description?: string | null
          estimated_value?: number | null
          id?: string
          opportunity_type?: string
          status?: string
          title: string
          updated_at?: string | null
          workspace_id?: string | null
        }
        Update: {
          client_id?: string
          created_at?: string | null
          description?: string | null
          estimated_value?: number | null
          id?: string
          opportunity_type?: string
          status?: string
          title?: string
          updated_at?: string | null
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "upsell_opportunities_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "upsell_opportunities_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      user_activity_log: {
        Row: {
          action: string
          client_id: string | null
          created_at: string
          id: string
          metadata: Json | null
          target: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          client_id?: string | null
          created_at?: string
          id?: string
          metadata?: Json | null
          target?: string | null
          user_id: string
        }
        Update: {
          action?: string
          client_id?: string | null
          created_at?: string
          id?: string
          metadata?: Json | null
          target?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_notification_preferences: {
        Row: {
          booking_notifications: boolean
          cancellation_notifications: boolean
          channel_email: boolean
          channel_in_app: boolean
          channel_sms: boolean
          client_id: string
          created_at: string
          id: string
          lead_notifications: boolean
          payroll_notifications: boolean
          review_notifications: boolean
          support_notifications: boolean
          task_notifications: boolean
          updated_at: string
          workspace_user_id: string
        }
        ComputedFields: never
        Insert: {
          booking_notifications?: boolean
          cancellation_notifications?: boolean
          channel_email?: boolean
          channel_in_app?: boolean
          channel_sms?: boolean
          client_id: string
          created_at?: string
          id?: string
          lead_notifications?: boolean
          payroll_notifications?: boolean
          review_notifications?: boolean
          support_notifications?: boolean
          task_notifications?: boolean
          updated_at?: string
          workspace_user_id: string
        }
        Update: {
          booking_notifications?: boolean
          cancellation_notifications?: boolean
          channel_email?: boolean
          channel_in_app?: boolean
          channel_sms?: boolean
          client_id?: string
          created_at?: string
          id?: string
          lead_notifications?: boolean
          payroll_notifications?: boolean
          review_notifications?: boolean
          support_notifications?: boolean
          task_notifications?: boolean
          updated_at?: string
          workspace_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_notification_preferences_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_notification_preferences_workspace_user_id_fkey"
            columns: ["workspace_user_id"]
            isOneToOne: true
            referencedRelation: "workspace_users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_recovery_answers: {
        Row: {
          answer_hash: string
          created_at: string
          failed_count: number
          locked_until: string | null
          question_key: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answer_hash: string
          created_at?: string
          failed_count?: number
          locked_until?: string | null
          question_key: string
          updated_at?: string
          user_id: string
        }
        Update: {
          answer_hash?: string
          created_at?: string
          failed_count?: number
          locked_until?: string | null
          question_key?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          client_id: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          status?: string
          user_id: string
        }
        Update: {
          client_id?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      user_sessions: {
        Row: {
          client_id: string | null
          created_at: string
          device_type: string | null
          duration_seconds: number | null
          id: string
          login_at: string
          logout_at: string | null
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          created_at?: string
          device_type?: string | null
          duration_seconds?: number | null
          id?: string
          login_at?: string
          logout_at?: string | null
          user_agent?: string | null
          user_id: string
        }
        Update: {
          client_id?: string | null
          created_at?: string
          device_type?: string | null
          duration_seconds?: number | null
          id?: string
          login_at?: string
          logout_at?: string | null
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      vertical_benchmarks: {
        Row: {
          benchmark_value: number
          created_at: string
          id: string
          industry: string
          metric_key: string
          top_quartile_value: number | null
          unit: string | null
        }
        ComputedFields: never
        Insert: {
          benchmark_value: number
          created_at?: string
          id?: string
          industry: string
          metric_key: string
          top_quartile_value?: number | null
          unit?: string | null
        }
        Update: {
          benchmark_value?: number
          created_at?: string
          id?: string
          industry?: string
          metric_key?: string
          top_quartile_value?: number | null
          unit?: string | null
        }
        Relationships: []
      }
      voice_calls: {
        Row: {
          call_sid: string | null
          client_id: string | null
          consent_need: string | null
          created_at: string
          duration_sec: number | null
          ended_at: string | null
          from_number: string
          id: string
          lead_id: string | null
          record: boolean
          recording_duration: number | null
          recording_sid: string | null
          status: string
          status_key: string
          ticket_expires_at: string
          ticket_hash: string
          to_number: string
          used_at: string | null
          user_id: string
          warnings: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          call_sid?: string | null
          client_id?: string | null
          consent_need?: string | null
          created_at?: string
          duration_sec?: number | null
          ended_at?: string | null
          from_number: string
          id?: string
          lead_id?: string | null
          record?: boolean
          recording_duration?: number | null
          recording_sid?: string | null
          status?: string
          status_key: string
          ticket_expires_at: string
          ticket_hash: string
          to_number: string
          used_at?: string | null
          user_id: string
          warnings?: NonNullable<Json>
        }
        Update: {
          call_sid?: string | null
          client_id?: string | null
          consent_need?: string | null
          created_at?: string
          duration_sec?: number | null
          ended_at?: string | null
          from_number?: string
          id?: string
          lead_id?: string | null
          record?: boolean
          recording_duration?: number | null
          recording_sid?: string | null
          status?: string
          status_key?: string
          ticket_expires_at?: string
          ticket_hash?: string
          to_number?: string
          used_at?: string | null
          user_id?: string
          warnings?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "voice_calls_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      voice_numbers: {
        Row: {
          client_id: string | null
          created_at: string
          created_by: string | null
          id: string
          is_default: boolean
          label: string | null
          phone: string
          twilio_sid: string | null
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_default?: boolean
          label?: string | null
          phone: string
          twilio_sid?: string | null
        }
        Update: {
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_default?: boolean
          label?: string | null
          phone?: string
          twilio_sid?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "voice_numbers_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      webinar_events: {
        Row: {
          client_id: string | null
          created_at: string
          description: string | null
          duration_minutes: number
          host_name: string | null
          id: string
          join_url: string | null
          recurrence_rrule: string | null
          registration_slug: string
          scheduled_at: string
          status: Database["public"]["Enums"]["webinar_event_status"]
          title: string
          topic: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          created_at?: string
          description?: string | null
          duration_minutes?: number
          host_name?: string | null
          id?: string
          join_url?: string | null
          recurrence_rrule?: string | null
          registration_slug: string
          scheduled_at: string
          status?: Database["public"]["Enums"]["webinar_event_status"]
          title: string
          topic?: string | null
          updated_at?: string
        }
        Update: {
          client_id?: string | null
          created_at?: string
          description?: string | null
          duration_minutes?: number
          host_name?: string | null
          id?: string
          join_url?: string | null
          recurrence_rrule?: string | null
          registration_slug?: string
          scheduled_at?: string
          status?: Database["public"]["Enums"]["webinar_event_status"]
          title?: string
          topic?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "webinar_events_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      webinar_registrations: {
        Row: {
          attended: boolean
          created_at: string
          email: string
          followup_sent_at: string | null
          full_name: string
          id: string
          phone: string | null
          registered_at: string
          reminder_1h_sent_at: string | null
          reminder_24h_sent_at: string | null
          webinar_event_id: string
        }
        ComputedFields: never
        Insert: {
          attended?: boolean
          created_at?: string
          email: string
          followup_sent_at?: string | null
          full_name: string
          id?: string
          phone?: string | null
          registered_at?: string
          reminder_1h_sent_at?: string | null
          reminder_24h_sent_at?: string | null
          webinar_event_id: string
        }
        Update: {
          attended?: boolean
          created_at?: string
          email?: string
          followup_sent_at?: string | null
          full_name?: string
          id?: string
          phone?: string | null
          registered_at?: string
          reminder_1h_sent_at?: string | null
          reminder_24h_sent_at?: string | null
          webinar_event_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "webinar_registrations_webinar_event_id_fkey"
            columns: ["webinar_event_id"]
            isOneToOne: false
            referencedRelation: "webinar_events"
            referencedColumns: ["id"]
          },
        ]
      }
      website_content_blocks: {
        Row: {
          block_key: string
          block_label: string | null
          block_type: string
          client_id: string
          content_json: NonNullable<Json>
          created_at: string
          display_order: number
          export_status: string
          id: string
          is_active: boolean
          last_exported_at: string | null
          page_key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          block_key: string
          block_label?: string | null
          block_type?: string
          client_id: string
          content_json?: NonNullable<Json>
          created_at?: string
          display_order?: number
          export_status?: string
          id?: string
          is_active?: boolean
          last_exported_at?: string | null
          page_key?: string
          updated_at?: string
        }
        Update: {
          block_key?: string
          block_label?: string | null
          block_type?: string
          client_id?: string
          content_json?: NonNullable<Json>
          created_at?: string
          display_order?: number
          export_status?: string
          id?: string
          is_active?: boolean
          last_exported_at?: string | null
          page_key?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "website_content_blocks_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      website_events: {
        Row: {
          channel: string
          client_id: string
          created_at: string
          event_type: string
          form_name: string | null
          h1_bold: boolean | null
          h1_count: number | null
          h1_text: string | null
          id: string
          path: string | null
          referrer_host: string | null
          session_id: string | null
          utm_campaign: string | null
          utm_medium: string | null
          utm_source: string | null
          visitor_id: string | null
        }
        ComputedFields: never
        Insert: {
          channel?: string
          client_id: string
          created_at?: string
          event_type: string
          form_name?: string | null
          h1_bold?: boolean | null
          h1_count?: number | null
          h1_text?: string | null
          id?: string
          path?: string | null
          referrer_host?: string | null
          session_id?: string | null
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          visitor_id?: string | null
        }
        Update: {
          channel?: string
          client_id?: string
          created_at?: string
          event_type?: string
          form_name?: string | null
          h1_bold?: boolean | null
          h1_count?: number | null
          h1_text?: string | null
          id?: string
          path?: string | null
          referrer_host?: string | null
          session_id?: string | null
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          visitor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "website_events_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      website_issues: {
        Row: {
          client_id: string
          created_at: string
          description: string | null
          id: string
          issue_title: string
          page_id: string | null
          severity: string | null
          status: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          description?: string | null
          id?: string
          issue_title: string
          page_id?: string | null
          severity?: string | null
          status?: string | null
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          description?: string | null
          id?: string
          issue_title?: string
          page_id?: string | null
          severity?: string | null
          status?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "website_issues_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "website_issues_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "website_pages"
            referencedColumns: ["id"]
          },
        ]
      }
      website_page_reviews: {
        Row: {
          client_id: string
          created_at: string
          created_by: string | null
          id: string
          is_private: boolean
          notes: string | null
          path: string
          reviewed_at: string
          reviewed_by_name: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_private?: boolean
          notes?: string | null
          path: string
          reviewed_at?: string
          reviewed_by_name: string
        }
        Update: {
          client_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_private?: boolean
          notes?: string | null
          path?: string
          reviewed_at?: string
          reviewed_by_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "website_page_reviews_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      website_pages: {
        Row: {
          client_id: string
          conversion_rate: number | null
          conversions: number | null
          created_at: string
          external_page_url: string | null
          id: string
          leads_generated: number | null
          noindex: boolean | null
          og_image_url: string | null
          page_name: string
          page_source: string
          page_template: string | null
          page_type: string | null
          page_url: string | null
          publish_status: string | null
          publish_target: string
          seo_description: string | null
          seo_title: string | null
          slug: string | null
          sort_order: number | null
          status: string | null
          updated_at: string
          visits: number | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          conversion_rate?: number | null
          conversions?: number | null
          created_at?: string
          external_page_url?: string | null
          id?: string
          leads_generated?: number | null
          noindex?: boolean | null
          og_image_url?: string | null
          page_name: string
          page_source?: string
          page_template?: string | null
          page_type?: string | null
          page_url?: string | null
          publish_status?: string | null
          publish_target?: string
          seo_description?: string | null
          seo_title?: string | null
          slug?: string | null
          sort_order?: number | null
          status?: string | null
          updated_at?: string
          visits?: number | null
        }
        Update: {
          client_id?: string
          conversion_rate?: number | null
          conversions?: number | null
          created_at?: string
          external_page_url?: string | null
          id?: string
          leads_generated?: number | null
          noindex?: boolean | null
          og_image_url?: string | null
          page_name?: string
          page_source?: string
          page_template?: string | null
          page_type?: string | null
          page_url?: string | null
          publish_status?: string | null
          publish_target?: string
          seo_description?: string | null
          seo_title?: string | null
          slug?: string | null
          sort_order?: number | null
          status?: string | null
          updated_at?: string
          visits?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "website_pages_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      website_publish_snapshots: {
        Row: {
          client_id: string
          id: string
          published_at: string | null
          published_by: string | null
          snapshot_data: NonNullable<Json>
          version_label: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          id?: string
          published_at?: string | null
          published_by?: string | null
          snapshot_data?: NonNullable<Json>
          version_label?: string | null
        }
        Update: {
          client_id?: string
          id?: string
          published_at?: string | null
          published_by?: string | null
          snapshot_data?: NonNullable<Json>
          version_label?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "website_publish_snapshots_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      website_recommendations: {
        Row: {
          client_id: string
          created_at: string
          description: string | null
          id: string
          page_id: string | null
          priority: string
          recommendation_type: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          description?: string | null
          id?: string
          page_id?: string | null
          priority?: string
          recommendation_type?: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          description?: string | null
          id?: string
          page_id?: string | null
          priority?: string
          recommendation_type?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "website_recommendations_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "website_recommendations_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "website_pages"
            referencedColumns: ["id"]
          },
        ]
      }
      website_sites: {
        Row: {
          address: string | null
          business_hours: string | null
          button_style: string | null
          client_id: string
          contact_email: string | null
          contact_phone: string | null
          created_at: string | null
          custom_domain: string | null
          external_domain: string | null
          external_notes: string | null
          external_platform: string | null
          external_url: string | null
          favicon_url: string | null
          font_preset: string | null
          footer_content: Json | null
          global_cta_text: string | null
          global_cta_url: string | null
          id: string
          last_published_at: string | null
          last_published_by: string | null
          nav_items: Json | null
          primary_color: string | null
          publish_status: string | null
          secondary_color: string | null
          site_name: string | null
          social_facebook: string | null
          social_instagram: string | null
          social_linkedin: string | null
          social_twitter: string | null
          social_youtube: string | null
          tagline: string | null
          updated_at: string | null
          website_mode: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          business_hours?: string | null
          button_style?: string | null
          client_id: string
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string | null
          custom_domain?: string | null
          external_domain?: string | null
          external_notes?: string | null
          external_platform?: string | null
          external_url?: string | null
          favicon_url?: string | null
          font_preset?: string | null
          footer_content?: Json | null
          global_cta_text?: string | null
          global_cta_url?: string | null
          id?: string
          last_published_at?: string | null
          last_published_by?: string | null
          nav_items?: Json | null
          primary_color?: string | null
          publish_status?: string | null
          secondary_color?: string | null
          site_name?: string | null
          social_facebook?: string | null
          social_instagram?: string | null
          social_linkedin?: string | null
          social_twitter?: string | null
          social_youtube?: string | null
          tagline?: string | null
          updated_at?: string | null
          website_mode?: string
        }
        Update: {
          address?: string | null
          business_hours?: string | null
          button_style?: string | null
          client_id?: string
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string | null
          custom_domain?: string | null
          external_domain?: string | null
          external_notes?: string | null
          external_platform?: string | null
          external_url?: string | null
          favicon_url?: string | null
          font_preset?: string | null
          footer_content?: Json | null
          global_cta_text?: string | null
          global_cta_url?: string | null
          id?: string
          last_published_at?: string | null
          last_published_by?: string | null
          nav_items?: Json | null
          primary_color?: string | null
          publish_status?: string | null
          secondary_color?: string | null
          site_name?: string | null
          social_facebook?: string | null
          social_instagram?: string | null
          social_linkedin?: string | null
          social_twitter?: string | null
          social_youtube?: string | null
          tagline?: string | null
          updated_at?: string | null
          website_mode?: string
        }
        Relationships: [
          {
            foreignKeyName: "website_sites_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      website_speed_checks: {
        Row: {
          checked_at: string
          client_id: string
          cls: number | null
          error: string | null
          fcp_ms: number | null
          id: string
          lcp_ms: number | null
          performance_score: number | null
          strategy: string
          tbt_ms: number | null
          url: string
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          client_id: string
          cls?: number | null
          error?: string | null
          fcp_ms?: number | null
          id?: string
          lcp_ms?: number | null
          performance_score?: number | null
          strategy: string
          tbt_ms?: number | null
          url: string
        }
        Update: {
          checked_at?: string
          client_id?: string
          cls?: number | null
          error?: string | null
          fcp_ms?: number | null
          id?: string
          lcp_ms?: number | null
          performance_score?: number | null
          strategy?: string
          tbt_ms?: number | null
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "website_speed_checks_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      website_traffic_sources: {
        Row: {
          client_id: string
          id: string
          percentage: number | null
          period: string | null
          recorded_at: string
          source_name: string
          visits: number | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          id?: string
          percentage?: number | null
          period?: string | null
          recorded_at?: string
          source_name: string
          visits?: number | null
        }
        Update: {
          client_id?: string
          id?: string
          percentage?: number | null
          period?: string | null
          recorded_at?: string
          source_name?: string
          visits?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "website_traffic_sources_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      workers: {
        Row: {
          bonus_eligible: boolean | null
          client_id: string
          commission_rate: number | null
          created_at: string
          default_cost_center: string | null
          department: string | null
          email: string | null
          end_date: string | null
          first_name: string
          full_name: string | null
          hourly_rate: number | null
          id: string
          last_name: string
          manager_user_id: string | null
          overtime_eligible: boolean | null
          pay_type: string
          payout_method: string | null
          payout_status: string | null
          payroll_frequency: string | null
          phone: string | null
          role_title: string | null
          salary_amount: number | null
          start_date: string | null
          status: string
          updated_at: string
          user_id: string | null
          worker_type: string
        }
        ComputedFields: never
        Insert: {
          bonus_eligible?: boolean | null
          client_id: string
          commission_rate?: number | null
          created_at?: string
          default_cost_center?: string | null
          department?: string | null
          email?: string | null
          end_date?: string | null
          first_name: string
          full_name?: never
          hourly_rate?: number | null
          id?: string
          last_name: string
          manager_user_id?: string | null
          overtime_eligible?: boolean | null
          pay_type?: string
          payout_method?: string | null
          payout_status?: string | null
          payroll_frequency?: string | null
          phone?: string | null
          role_title?: string | null
          salary_amount?: number | null
          start_date?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
          worker_type?: string
        }
        Update: {
          bonus_eligible?: boolean | null
          client_id?: string
          commission_rate?: number | null
          created_at?: string
          default_cost_center?: string | null
          department?: string | null
          email?: string | null
          end_date?: string | null
          first_name?: string
          full_name?: never
          hourly_rate?: number | null
          id?: string
          last_name?: string
          manager_user_id?: string | null
          overtime_eligible?: boolean | null
          pay_type?: string
          payout_method?: string | null
          payout_status?: string | null
          payroll_frequency?: string | null
          phone?: string | null
          role_title?: string | null
          salary_amount?: number | null
          start_date?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
          worker_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "workers_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_automation_config: {
        Row: {
          client_id: string
          created_at: string
          id: string
          module_flags: Json | null
          reminder_channels: Json | null
          updated_at: string
          zoom_enabled: boolean | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          module_flags?: Json | null
          reminder_channels?: Json | null
          updated_at?: string
          zoom_enabled?: boolean | null
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          module_flags?: Json | null
          reminder_channels?: Json | null
          updated_at?: string
          zoom_enabled?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "workspace_automation_config_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_permissions: {
        Row: {
          access_level: string
          client_id: string
          created_at: string
          id: string
          module_key: string
          updated_at: string
          workspace_user_id: string
        }
        ComputedFields: never
        Insert: {
          access_level?: string
          client_id: string
          created_at?: string
          id?: string
          module_key: string
          updated_at?: string
          workspace_user_id: string
        }
        Update: {
          access_level?: string
          client_id?: string
          created_at?: string
          id?: string
          module_key?: string
          updated_at?: string
          workspace_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_permissions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_permissions_workspace_user_id_fkey"
            columns: ["workspace_user_id"]
            isOneToOne: false
            referencedRelation: "workspace_users"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_profiles: {
        Row: {
          applied_at: string | null
          applied_by: string | null
          cadence_pack_applied: boolean | null
          calendar_pack_applied: boolean | null
          client_id: string
          config_overrides: Json | null
          created_at: string
          form_pack_applied: boolean | null
          id: string
          profile_type: string
          provisional_profile: string | null
          updated_at: string
          workflow_pack_applied: boolean | null
          zoom_enabled: boolean | null
        }
        ComputedFields: never
        Insert: {
          applied_at?: string | null
          applied_by?: string | null
          cadence_pack_applied?: boolean | null
          calendar_pack_applied?: boolean | null
          client_id: string
          config_overrides?: Json | null
          created_at?: string
          form_pack_applied?: boolean | null
          id?: string
          profile_type?: string
          provisional_profile?: string | null
          updated_at?: string
          workflow_pack_applied?: boolean | null
          zoom_enabled?: boolean | null
        }
        Update: {
          applied_at?: string | null
          applied_by?: string | null
          cadence_pack_applied?: boolean | null
          calendar_pack_applied?: boolean | null
          client_id?: string
          config_overrides?: Json | null
          created_at?: string
          form_pack_applied?: boolean | null
          id?: string
          profile_type?: string
          provisional_profile?: string | null
          updated_at?: string
          workflow_pack_applied?: boolean | null
          zoom_enabled?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "workspace_profiles_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_templates: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          industry_type: string
          is_active: boolean
          service_package_type: string
          template_key: string
          template_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          industry_type?: string
          is_active?: boolean
          service_package_type?: string
          template_key: string
          template_name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          industry_type?: string
          is_active?: boolean
          service_package_type?: string
          template_key?: string
          template_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      workspace_users: {
        Row: {
          calendar_assignment: string | null
          client_id: string
          commission_rate: number | null
          created_at: string
          department: string | null
          email: string
          full_name: string
          id: string
          internal_notes: string | null
          invite_now_requested: boolean | null
          is_bookable_staff: boolean
          job_title: string | null
          last_active_at: string | null
          manager_user_id: string | null
          modules_requested: string[] | null
          phone: string | null
          provisioned_at: string | null
          provisioning_status: string
          role_preset: string
          status: string
          submitted_at: string | null
          tags: string[] | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          calendar_assignment?: string | null
          client_id: string
          commission_rate?: number | null
          created_at?: string
          department?: string | null
          email: string
          full_name: string
          id?: string
          internal_notes?: string | null
          invite_now_requested?: boolean | null
          is_bookable_staff?: boolean
          job_title?: string | null
          last_active_at?: string | null
          manager_user_id?: string | null
          modules_requested?: string[] | null
          phone?: string | null
          provisioned_at?: string | null
          provisioning_status?: string
          role_preset?: string
          status?: string
          submitted_at?: string | null
          tags?: string[] | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          calendar_assignment?: string | null
          client_id?: string
          commission_rate?: number | null
          created_at?: string
          department?: string | null
          email?: string
          full_name?: string
          id?: string
          internal_notes?: string | null
          invite_now_requested?: boolean | null
          is_bookable_staff?: boolean
          job_title?: string | null
          last_active_at?: string | null
          manager_user_id?: string | null
          modules_requested?: string[] | null
          phone?: string | null
          provisioned_at?: string | null
          provisioning_status?: string
          role_preset?: string
          status?: string
          submitted_at?: string | null
          tags?: string[] | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "workspace_users_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_users_manager_user_id_fkey"
            columns: ["manager_user_id"]
            isOneToOne: false
            referencedRelation: "workspace_users"
            referencedColumns: ["id"]
          },
        ]
      }
      zoom_webhook_events: {
        Row: {
          created_at: string
          error: string | null
          event_type: string
          id: string
          payload: NonNullable<Json>
          processed_at: string | null
          zoom_meeting_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error?: string | null
          event_type: string
          id?: string
          payload: NonNullable<Json>
          processed_at?: string | null
          zoom_meeting_id?: string | null
        }
        Update: {
          created_at?: string
          error?: string | null
          event_type?: string
          id?: string
          payload?: NonNullable<Json>
          processed_at?: string | null
          zoom_meeting_id?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      nl_sending_inboxes_v: {
        Row: {
          active: boolean | null
          already_warm: boolean | null
          created_at: string | null
          daily_limit: number | null
          effective_limit: number | null
          email: string | null
          id: string | null
          limit_override: number | null
          position: number | null
          ramp_limit: number | null
          rep_user_id: string | null
          warm_start: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          already_warm?: boolean | null
          created_at?: string | null
          daily_limit?: number | null
          effective_limit?: never
          email?: string | null
          id?: string | null
          limit_override?: number | null
          position?: number | null
          ramp_limit?: never
          rep_user_id?: string | null
          warm_start?: string | null
        }
        Update: {
          active?: boolean | null
          already_warm?: boolean | null
          created_at?: string | null
          daily_limit?: number | null
          effective_limit?: never
          email?: string | null
          id?: string | null
          limit_override?: number | null
          position?: number | null
          ramp_limit?: never
          rep_user_id?: string | null
          warm_start?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      admin_activate_firm: {
        Args: { p: Json; p_client_id: string }
        Returns: Json
      }
      admin_clear_prospect_demo: {
        Args: { p_client_id: string }
        Returns: Json
      }
      admin_delete_prospect_demos: {
        Args: { p_client_ids: string[] }
        Returns: Json
      }
      admin_firm_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_offboard_firm: {
        Args: { p_client_id: string; p_reason: string }
        Returns: Json
      }
      admin_reassign_lead: {
        Args: { _lead_id: string; _new_user: string }
        Returns: undefined
      }
      admin_reassign_leads: {
        Args: { _lead_ids: string[]; _new_user: string }
        Returns: number
      }
      admin_set_lead_stage: {
        Args: { _lead_ids: string[]; _stage: string }
        Returns: number
      }
      admin_zoom_connections: {
        Args: Record<PropertyKey, never>
        Returns: {
          connected_at: string
          user_id: string
          zoom_email: string
        }[]
      }
      bdr_event_meeting_kind_from_source: {
        Args: { _source: string }
        Returns: string
      }
      calendar_busy_replace: {
        Args: { p_blocks: Json; p_error: string; p_user: string }
        Returns: undefined
      }
      calendar_busy_replace_source: {
        Args: { p_blocks: Json; p_source: string; p_user: string }
        Returns: undefined
      }
      calendar_busy_targets: {
        Args: Record<PropertyKey, never>
        Returns: {
          busy_url: string
          user_id: string
        }[]
      }
      calendar_disconnect: { Args: { p_provider: string }; Returns: undefined }
      calendar_feed_events: {
        Args: { p_token_hash: string }
        Returns: {
          ends_at: string
          id: string
          join_url: string
          kind: string
          starts_at: string
          title: string
          updated_at: string
        }[]
      }
      calendar_new_feed: { Args: Record<PropertyKey, never>; Returns: string }
      calendar_push_events: {
        Args: { p_user: string }
        Returns: {
          cancelled: boolean
          ends_at: string
          id: string
          join_url: string
          starts_at: string
          title: string
        }[]
      }
      calendar_set_busy_url: { Args: { p_url: string }; Returns: undefined }
      check_and_increment_public_booking_upload: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      check_lead_claimed: {
        Args: { _phone: string; _website: string }
        Returns: {
          claimed: boolean
          claimed_by_name: string
          claimed_by_self: boolean
        }[]
      }
      check_sec_results_claimed: {
        Args: { _rows: Json }
        Returns: {
          claimed_by_name: string
          claimed_by_self: boolean
          crd: string
          match_type: string
        }[]
      }
      crm_hub_queue_all: { Args: { p_client_id: string }; Returns: number }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      email_queue_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      expire_stale_pipeline_leads: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      firm_activation_status: { Args: { p_client_id: string }; Returns: Json }
      firm_autopilot_preview: {
        Args: {
          p_client_id: string
          p_max: number
          p_min: number
          p_states: string[]
        }
        Returns: Json
      }
      firm_check_lead_claimed: {
        Args: { _phone: string; _website: string; p_client_id: string }
        Returns: {
          claimed: boolean
          claimed_by_name: string
          claimed_by_self: boolean
        }[]
      }
      firm_claim_leads: {
        Args: {
          p_city?: string
          p_client_id: string
          p_count?: number
          p_rep?: string
          p_state?: string
        }
        Returns: number
      }
      firm_claim_signal_leads: {
        Args: { p_client_id: string; p_count?: number }
        Returns: number
      }
      firm_contact_block: {
        Args: { p_client_id: string; p_email: string; p_phone: string }
        Returns: string
      }
      firm_crm_connection_status: {
        Args: { p_client_id: string }
        Returns: {
          account_label: string
          connected_at: string
          last_counts: Json
          last_status: string
          last_sync_at: string
          provider: string
        }[]
      }
      firm_crm_feed_apply: {
        Args: {
          p_client_id: string
          p_kind?: string
          p_rows: Json
          p_source: string
        }
        Returns: Json
      }
      firm_crm_hub_status: { Args: { p_client_id: string }; Returns: Json }
      firm_dialer_find_by_phone: {
        Args: { _digits: string; p_client_id: string }
        Returns: {
          lead_id: string
          matched_name: string
          matched_phone: string
        }[]
      }
      firm_dialer_lead_details: {
        Args: { _lead_ids: string[]; p_client_id: string }
        Returns: Json
      }
      firm_dialing_week_todos: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      firm_dnc_flags: {
        Args: { _phones: string[]; p_client_id: string }
        Returns: string[]
      }
      firm_email_mark_sent: {
        Args: { p_enrollment_id: string }
        Returns: undefined
      }
      firm_email_plan: {
        Args: { p_client_id: string; p_day?: string }
        Returns: Json
      }
      firm_form_public: { Args: { p_slug: string }; Returns: Json }
      firm_form_submit: {
        Args: {
          p_answers: Json
          p_email: string
          p_name: string
          p_phone: string
          p_slug: string
        }
        Returns: string
      }
      firm_intake_add: {
        Args: {
          p_client_id: string
          p_is_test?: boolean
          p_lead: Json
          p_pipe: string
          p_raw: Json
          p_source_id: string
        }
        Returns: Json
      }
      firm_intake_new_source: {
        Args: {
          p_assign_to?: string
          p_basis?: string
          p_client_id: string
          p_google_key?: string
          p_name: string
          p_vendor?: string
        }
        Returns: Json
      }
      firm_intake_new_token: { Args: { p_source_id: string }; Returns: string }
      firm_linkedin_review_todos: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      firm_linkedin_todos_close: {
        Args: { p_client_id: string }
        Returns: number
      }
      firm_log_data_export: {
        Args: { p_client_id: string; p_rows: number; p_tables: number }
        Returns: undefined
      }
      firm_log_login: {
        Args: { p_client_id: string; p_user_agent?: string }
        Returns: undefined
      }
      firm_mark_dnc: {
        Args: {
          _contact_id?: string
          _phone: string
          _reason?: string
          p_client_id: string
        }
        Returns: undefined
      }
      firm_mark_me_active: { Args: { p_client_id: string }; Returns: undefined }
      firm_meeting_effort: {
        Args: { _rep: string; _since: string; p_client_id: string }
        Returns: {
          avg_days_to_won: number
          extra_by_type: Json
          extra_meetings: number
          lost_leads: number
          meetings_held: number
          meetings_per_lost: number
          meetings_per_won: number
          rep_name: string
          rep_user_id: string
          won_clients: number
        }[]
      }
      firm_member_handoff: {
        Args: { p_member_id: string; p_to_user: string }
        Returns: Json
      }
      firm_my_checkins: {
        Args: { p_client_id: string }
        Returns: {
          ends_at: string
          id: string
          reschedule_token: string
          starts_at: string
          zoom_join_url: string
        }[]
      }
      firm_my_todos: {
        Args: { p_user_id?: string }
        Returns: {
          created_at: string
          due_on: string
          id: string
          notes: string
          title: string
          urgent: boolean
        }[]
      }
      firm_noshows_to_rebook: {
        Args: { p_client_id: string; p_user?: string }
        Returns: {
          event_id: string
          lead_id: string
          link_sent: boolean
          starts_at: string
          title: string
        }[]
      }
      firm_optout_email: {
        Args: { p_client_id: string; p_email: string }
        Returns: boolean
      }
      firm_optout_from_stop: { Args: { p_phone: string }; Returns: number }
      firm_pool_autopilot_run: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      firm_pool_stats: {
        Args: { p_client_id: string }
        Returns: {
          available: number
          claimed: number
          converted: number
          removed: number
          resting: number
          state: string
          total: number
        }[]
      }
      firm_post_idea_todos: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      firm_public_book: {
        Args: {
          _company: string
          _email: string
          _name: string
          _notes: string
          _phone: string
          _slug_or_id: string
          _starts_at: string
        }
        Returns: string
      }
      firm_public_book_answers: {
        Args: { _answers: Json; _event_id: string }
        Returns: string
      }
      firm_public_book_general: {
        Args: {
          _email: string
          _first: string
          _last: string
          _notes: string
          _phone: string
          _slug_or_id: string
          _starts_at: string
        }
        Returns: string
      }
      firm_public_tag_search: {
        Args: { _event_id: string; _search_id: string }
        Returns: boolean
      }
      firm_reassign_leads: {
        Args: { _lead_ids: string[]; _new_user: string; p_client_id: string }
        Returns: number
      }
      firm_release_stale_callbacks: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      firm_rep_scorecard: {
        Args: { p_client_id: string; p_days: number; p_user: string }
        Returns: Json
      }
      firm_rep_scorecard_all: {
        Args: { p_client_id: string; p_days: number }
        Returns: {
          booked: number
          closed: number
          dials: number
          held: number
          last_note: string
          no_shows: number
          user_id: string
        }[]
      }
      firm_reset_mfa: {
        Args: { p_client_id: string; p_user_id: string }
        Returns: number
      }
      firm_search_runs: { Args: { p_client_id: string }; Returns: Json }
      firm_sent_messages: {
        Args: { p_client_id: string; p_from: string; p_to: string }
        Returns: {
          body: string
          channel: string
          recipient: string
          sent_at: string
          status: string
          subject: string
          template: string
        }[]
      }
      firm_set_autopilot: {
        Args: { p_client_id: string; p_run_now?: boolean; p_settings: Json }
        Returns: Json
      }
      firm_set_candidate_plan: {
        Args: { p_cadence: string; p_client_id: string; p_on: boolean }
        Returns: Json
      }
      firm_set_dialing_week: {
        Args: { p_client_id: string; p_days: number[]; p_week_start: string }
        Returns: undefined
      }
      firm_set_fees: {
        Args: { p_client_id: string; p_fees: Json }
        Returns: Json
      }
      firm_set_lead_mix: {
        Args: {
          p_client_id: string
          p_ma_pct: number
          p_ma_revenue?: number
          p_salary_revenue?: number
          p_week_start: string
        }
        Returns: undefined
      }
      firm_set_my_avatar: {
        Args: { _url: string; p_client_id: string }
        Returns: undefined
      }
      firm_set_my_licenses: {
        Args: { p_client_id: string; p_license: string; p_states: string }
        Returns: undefined
      }
      firm_set_my_phone: { Args: { p_phone: string }; Returns: number }
      firm_set_my_room: {
        Args: { p_client_id: string; p_url: string }
        Returns: undefined
      }
      firm_set_placements: {
        Args: { p_client_id: string; p_count: number }
        Returns: Json
      }
      firm_sign_mark_paid: {
        Args: {
          p_amount: number
          p_id: string
          p_note?: string
          p_paid_on: string
          p_receipt_path?: string
        }
        Returns: Json
      }
      firm_sign_submit: {
        Args: {
          p_agent?: string
          p_agree: boolean
          p_name: string
          p_signature: string
          p_token: string
        }
        Returns: Json
      }
      firm_signal_cleanup: { Args: { p_client_id: string }; Returns: number }
      firm_signal_cleanup_due: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      firm_signal_ingest: {
        Args: {
          p_client_id: string
          p_closures: Json
          p_leads: Json
          p_source?: string
        }
        Returns: Json
      }
      firm_signal_morning_release: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      firm_signal_new_key: { Args: { p_client_id: string }; Returns: string }
      firm_signal_paste: {
        Args: { p_client_id: string; p_origin: string; p_rows: Json }
        Returns: Json
      }
      firm_signal_shortfall_check: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      firm_signal_summary: { Args: { p_client_id: string }; Returns: Json }
      firm_signal_to_enrich: {
        Args: { p_client_id: string; p_limit?: number }
        Returns: Json
      }
      firm_submit_post_ideas: {
        Args: { p_client_id: string; p_ideas: string }
        Returns: Json
      }
      firm_team_contact: { Args: { p_client_id: string }; Returns: Json }
      firm_team_logins: {
        Args: { p_client_id: string }
        Returns: {
          confirmed: boolean
          has_login: boolean
          last_sign_in_at: string
          member_id: string
        }[]
      }
      firm_todo_done: { Args: { p_id: string }; Returns: undefined }
      firm_transfer_owner: {
        Args: {
          p_client_id: string
          p_old_owner_position: string
          p_to_member: string
        }
        Returns: undefined
      }
      firm_two_step_status: {
        Args: { p_client_id: string }
        Returns: {
          method: string
          required: boolean
          verified: boolean
        }[]
      }
      firm_user_manages: {
        Args: { p_client_id: string; p_user_id: string }
        Returns: boolean
      }
      get_client_oauth_connection_status: {
        Args: { _client_id: string; _integration_type: string }
        Returns: {
          client_id: string
          connected_at: string
          connected_by: string
          id: string
          integration_type: string
          location_id: string
          property_url: string
          status: string
          token_expiry: string
        }[]
      }
      get_employee_client_id: { Args: { _user_id: string }; Returns: string }
      get_firm_sign: { Args: { p_token: string }; Returns: Json }
      get_proposal_token: { Args: Record<PropertyKey, never>; Returns: string }
      get_public_bdr_booked_slots: {
        Args: { _calendar_id: string; _from: string; _to: string }
        Returns: {
          _ends_at: string
          _starts_at: string
        }[]
      }
      get_public_bdr_calendar: {
        Args: { _slug_or_id: string }
        Returns: {
          availability: Json
          booking_active: boolean
          booking_description: string
          booking_form_id: string
          booking_slug: string
          booking_title: string
          client_id: string
          id: string
          min_notice_minutes: number
          name: string
          timezone: string
        }[]
      }
      get_public_firm_booked_slots: {
        Args: { _calendar_id: string; _from: string; _to: string }
        Returns: {
          _ends_at: string
          _starts_at: string
        }[]
      }
      get_public_firm_booking_form: {
        Args: { _slug_or_id: string }
        Returns: Json
      }
      get_public_firm_branding: { Args: { _slug_or_id: string }; Returns: Json }
      get_public_firm_calendar: {
        Args: { _slug_or_id: string }
        Returns: {
          availability: Json
          booking_description: string
          booking_title: string
          client_id: string
          firm_name: string
          id: string
          min_notice_minutes: number
          name: string
          timezone: string
        }[]
      }
      get_public_firm_login: {
        Args: { _slug_or_domain: string }
        Returns: Json
      }
      get_public_firm_search: {
        Args: { _search_id: string; _slug_or_id: string }
        Returns: Json
      }
      growth_lead_funnel: {
        Args: { _client_id: string; _days?: number }
        Returns: {
          booked: number
          leads: number
          source: string
          won: number
          won_value: number
        }[]
      }
      growth_site_daily: {
        Args: { _client_id: string; _days?: number }
        Returns: {
          day: string
          form_submits: number
          pageviews: number
          sessions: number
        }[]
      }
      growth_site_pages: {
        Args: { _client_id: string; _days?: number }
        Returns: {
          form_submits: number
          h1_bold: boolean
          h1_checked_at: string
          h1_count: number
          h1_text: string
          last_seen: string
          pageviews: number
          path: string
          sessions: number
        }[]
      }
      growth_site_traffic: {
        Args: { _client_id: string; _days?: number }
        Returns: {
          channel: string
          form_submits: number
          pageviews: number
          sessions: number
          visitors: number
        }[]
      }
      is_newlight_staff_user: { Args: { p_user: string }; Returns: boolean }
      is_nl_staff_me: { Args: Record<PropertyKey, never>; Returns: boolean }
      leads_needing_demo: {
        Args: Record<PropertyKey, never>
        Returns: {
          business_name: string
          lead_id: string
          next_meeting: string
          rep_id: string
          rep_name: string
        }[]
      }
      list_lead_conflicts: {
        Args: { _lead_ids: string[] }
        Returns: {
          lead_id: string
        }[]
      }
      log_app_error: {
        Args: {
          p_build?: string
          p_client_id?: string
          p_message: string
          p_stack?: string
          p_url?: string
          p_user_agent?: string
        }
        Returns: undefined
      }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      my_busy_blocks: {
        Args: { p_from: string; p_to: string }
        Returns: {
          ends_at: string
          starts_at: string
        }[]
      }
      my_calendar_connections: {
        Args: Record<PropertyKey, never>
        Returns: {
          account_email: string
          last_error: string
          last_sync_at: string
          provider: string
          status: string
        }[]
      }
      my_calendar_link: {
        Args: Record<PropertyKey, never>
        Returns: {
          busy_count: number
          busy_error: string
          busy_synced_at: string
          busy_url: string
          has_feed: boolean
        }[]
      }
      my_firm_rep_seats: {
        Args: Record<PropertyKey, never>
        Returns: {
          active_steps: number[]
          business_name: string
          client_id: string
          firm_type: string
          full_name: string
          role: string
          service_package: string
        }[]
      }
      my_zoom_connection: { Args: Record<PropertyKey, never>; Returns: Json }
      nl_add_business_days: {
        Args: { p_from: string; p_n: number }
        Returns: string
      }
      nl_assign_calendar_template: {
        Args: { _template_id: string; _user_id: string }
        Returns: string
      }
      nl_attendee_optin_info: { Args: { _token: string }; Returns: Json }
      nl_attendee_sms_optin: {
        Args: { _consent?: boolean; _phone?: string; _token: string }
        Returns: Json
      }
      nl_auto_pull_daily: { Args: Record<PropertyKey, never>; Returns: number }
      nl_auto_pull_for: {
        Args: { _count?: number; _rep: string }
        Returns: number
      }
      nl_auto_pull_now: {
        Args: { _count?: number; _rep: string }
        Returns: number
      }
      nl_bdr_lead_firm_niche: {
        Args: { _crd: string; _pool: string; _source: string }
        Returns: string
      }
      nl_billing_cron_ok: { Args: { p: string }; Returns: boolean }
      nl_close_stalled_deals: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      nl_commission_cleared_on: {
        Args: { p_method: string; p_received: string }
        Returns: string
      }
      nl_commission_make_entries: {
        Args: { p_payment_id: string }
        Returns: undefined
      }
      nl_commission_my_ledger: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      nl_commission_record_payout: {
        Args: {
          p_entry_ids: string[]
          p_hire_id: string
          p_method: string
          p_note?: string
          p_reference: string
          p_sent_on: string
        }
        Returns: string
      }
      nl_commission_reverse_for_schedule: {
        Args: { p_reason: string; p_schedule_id: string }
        Returns: number
      }
      nl_commission_reverse_payment: {
        Args: { p_payment_id: string; p_reason: string }
        Returns: number
      }
      nl_commission_sync_sale: { Args: { p_sale_id: string }; Returns: number }
      nl_contact_rank: {
        Args: { _owner: boolean; _title: string }
        Returns: number
      }
      nl_contact_text_phone: {
        Args: {
          _landline: string
          _main: string
          _mobile: string
          _phone: string
        }
        Returns: string
      }
      nl_contractor_admin_packet: { Args: { p_user: string }; Returns: Json }
      nl_contractor_alerts: { Args: Record<PropertyKey, never>; Returns: Json }
      nl_contractor_alerts_notify: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      nl_contractor_assert_can_sell: {
        Args: { p_uid: string }
        Returns: undefined
      }
      nl_contractor_countersign: {
        Args: { p_hire_id: string; p_name: string }
        Returns: undefined
      }
      nl_contractor_doc_applies: {
        Args: {
          p_doc: Omit<
            Database["public"]["Tables"]["nl_contractor_docs"]["Row"],
            Database["public"]["Tables"]["nl_contractor_docs"]["ComputedFields"]
          >
          p_hire: Omit<
            Database["public"]["Tables"]["nl_contractor_hires"]["Row"],
            Database["public"]["Tables"]["nl_contractor_hires"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      nl_contractor_email_status: { Args: { p_email: string }; Returns: Json }
      nl_contractor_end: {
        Args: { p_hire_id: string; p_reason: string }
        Returns: string
      }
      nl_contractor_my_hire_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      nl_contractor_my_packet: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      nl_contractor_my_sell_status: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      nl_contractor_offboard_assets: {
        Args: { p_hire_id: string; p_reassign_to?: string }
        Returns: Json
      }
      nl_contractor_refresh_status: {
        Args: { p_hire_id: string }
        Returns: string
      }
      nl_contractor_render: {
        Args: { p_date?: string; p_doc_id: string; p_hire_id: string }
        Returns: string
      }
      nl_contractor_retain_until: {
        Args: { p_hire_id: string }
        Returns: string
      }
      nl_contractor_sell_block_reason: {
        Args: { p_uid: string }
        Returns: string
      }
      nl_contractor_set_profile: {
        Args: {
          p_address: string
          p_business: string
          p_city: string
          p_entity: string
          p_full_name?: string
          p_phone: string
          p_state?: string
        }
        Returns: undefined
      }
      nl_contractor_sign: {
        Args: {
          p_body_sha256: string
          p_consent: boolean
          p_doc_id: string
          p_typed_name: string
          p_user_agent: string
        }
        Returns: string
      }
      nl_cron_failure_alert: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      nl_demo_roll_forward: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      nl_dialer_find_by_phone: {
        Args: { _digits: string }
        Returns: {
          lead_id: string
          matched_name: string
          matched_phone: string
        }[]
      }
      nl_dialer_lead_details: { Args: { _lead_ids: string[] }; Returns: Json }
      nl_digits: { Args: { _t: string }; Returns: string }
      nl_dnc_flags: { Args: { _phones: string[] }; Returns: string[] }
      nl_first_name: { Args: { _full: string }; Returns: string }
      nl_inbox_effective_limit: {
        Args: {
          i: Omit<
            Database["public"]["Tables"]["nl_sending_inboxes"]["Row"],
            Database["public"]["Tables"]["nl_sending_inboxes"]["ComputedFields"]
          >
        }
        Returns: number
      }
      nl_inbox_ramp_limit: {
        Args: { _already_warm?: boolean; _warm_start: string }
        Returns: number
      }
      nl_is_dead_label: { Args: { _label: string }; Returns: boolean }
      nl_is_form1: {
        Args: { _att: string; _resched: number; _src: string }
        Returns: boolean
      }
      nl_jbool: { Args: { v: Json }; Returns: boolean }
      nl_jdate: { Args: { v: Json }; Returns: string }
      nl_jnum: { Args: { v: Json }; Returns: number }
      nl_jtext_array: { Args: { v: Json }; Returns: string[] }
      nl_lead_has_history: { Args: { _lead: string }; Returns: boolean }
      nl_lead_has_other_channel_touch: {
        Args: { _lead: string }
        Returns: boolean
      }
      nl_lead_sales_state: { Args: { _lead: string }; Returns: string }
      nl_legal_hold_on: { Args: Record<PropertyKey, never>; Returns: boolean }
      nl_legal_vault_index: { Args: Record<PropertyKey, never>; Returns: Json }
      nl_list_name_for: {
        Args: { _city: string; _rep: string; _state: string }
        Returns: string
      }
      nl_log_call: {
        Args: {
          _contact_id?: string
          _lead_id: string
          _notes?: string
          _outcome?: string
          _phone?: string
          _phone_kind?: string
        }
        Returns: string
      }
      nl_log_external_first_meeting: {
        Args: {
          _business_name: string
          _customer_name: string
          _duration_minutes?: number
          _email: string
          _has_sales_team?: boolean
          _lead_id: string
          _modules?: string[]
          _notes?: string
          _phone: string
          _sales_team_size?: string
          _starts_at: string
        }
        Returns: Json
      }
      nl_mark_dnc: {
        Args: { _contact_id?: string; _phone: string; _reason?: string }
        Returns: undefined
      }
      nl_mark_form: {
        Args: {
          p_details?: Json
          p_form: number
          p_lead: string
          p_reason?: string
          p_status: string
        }
        Returns: Json
      }
      nl_meeting_effort: {
        Args: { _rep?: string; _since?: string }
        Returns: {
          avg_days_to_won: number
          extra_by_type: Json
          extra_meetings: number
          lost_leads: number
          meetings_held: number
          meetings_per_lost: number
          meetings_per_won: number
          rep_name: string
          rep_user_id: string
          won_clients: number
        }[]
      }
      nl_meeting_message_log: {
        Args: { _event?: string; _lead?: string }
        Returns: {
          channel: string
          detail: string
          event_id: string
          preview: string
          recipient: string
          sent_at: string
          status: string
          step: string
        }[]
      }
      nl_meeting_text_check: {
        Args: { _lead: string; _phone: string }
        Returns: Json
      }
      nl_met_before: {
        Args: { _lead_ids?: string[] }
        Returns: {
          event_id: string
          lead_id: string
          meeting_kind: string
          met_at: string
          outcome: string
          salesman: string
        }[]
      }
      nl_my_recovery_question: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      nl_new_ingest_key: { Args: { p_name: string }; Returns: string }
      nl_niche_label: { Args: { _t: string }; Returns: string }
      nl_noshows_to_rebook: {
        Args: { p_user?: string }
        Returns: {
          event_id: string
          lead_id: string
          link_sent: boolean
          starts_at: string
          title: string
        }[]
      }
      nl_paid_deals_without_sale: {
        Args: Record<PropertyKey, never>
        Returns: {
          assigned_user: string
          closer_hire_id: string
          closer_name: string
          deal_id: string
          deal_name: string
          payment_plan: boolean
          setup_fee: number
        }[]
      }
      nl_phone10: { Args: { t: string }; Returns: string }
      nl_plan_sponsor_feed_status: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      nl_plan_sponsors_upsert: { Args: { p_rows: Json }; Returns: Json }
      nl_pool_assign: {
        Args: {
          _city?: string
          _count?: number
          _firm_type?: string
          _rep: string
          _state: string
        }
        Returns: number
      }
      nl_pool_city_geo: {
        Args: { _state: string }
        Returns: {
          available: number
          city: string
          city_key: string
          lat: number
          lng: number
        }[]
      }
      nl_pool_claim_for: {
        Args: {
          _city: string
          _count: number
          _firm_type: string
          _rep: string
          _state: string
        }
        Returns: number
      }
      nl_pool_import: {
        Args: { _file_name?: string; _kind: string; _rows: Json }
        Returns: Json
      }
      nl_pool_my_availability: {
        Args: Record<PropertyKey, never>
        Returns: {
          available: number
          city: string
          state: string
        }[]
      }
      nl_pool_pull: {
        Args: {
          _city?: string
          _count?: number
          _firm_type?: string
          _state: string
        }
        Returns: number
      }
      nl_pool_reactivation: {
        Args: Record<PropertyKey, never>
        Returns: {
          back_in_pool: number
          booked_after_return: number
          booked_pct: number
          rest_reason: string
          rested: number
        }[]
      }
      nl_pool_recycle: { Args: Record<PropertyKey, never>; Returns: Json }
      nl_pool_release_untouched: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      nl_pool_signal_add: { Args: { p_rows: Json }; Returns: Json }
      nl_pool_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          available: number
          claimed: number
          converted: number
          removed: number
          resting: number
          state: string
          total: number
        }[]
      }
      nl_pool_zips_missing_geo: {
        Args: { _states: string[] }
        Returns: string[]
      }
      nl_recovery_check: {
        Args: { _answer: string; _email: string }
        Returns: Json
      }
      nl_recovery_norm: { Args: { _a: string }; Returns: string }
      nl_recovery_question_for: { Args: { _email: string }; Returns: string }
      nl_recovery_user_id: { Args: { _email: string }; Returns: string }
      nl_recruiter_pull_watch: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      nl_release_rep_assets: {
        Args: { p_rep: string; p_to: string }
        Returns: Json
      }
      nl_remove_recovery_question: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      nl_rep_bank_reveal: { Args: { p_user: string }; Returns: Json }
      nl_rep_bank_save: {
        Args: {
          p_account: string
          p_bank: string
          p_holder: string
          p_routing: string
          p_type: string
        }
        Returns: undefined
      }
      nl_rep_email_capacity: { Args: { _rep: string }; Returns: number }
      nl_rep_onboarding: { Args: { p_user: string }; Returns: Json }
      nl_rep_onboarding_complete: {
        Args: { p_user: string }
        Returns: undefined
      }
      nl_rep_onboarding_set: {
        Args: { p_done: boolean; p_key: string; p_user: string }
        Returns: undefined
      }
      nl_rep_onboarding_summary: {
        Args: Record<PropertyKey, never>
        Returns: {
          completed_at: string
          done: number
          total: number
          user_id: string
        }[]
      }
      nl_rep_scorecard: {
        Args: { p_days?: number; p_user?: string }
        Returns: Json
      }
      nl_rep_scorecard_all: {
        Args: { p_days?: number }
        Returns: {
          booked: number
          closed: number
          dials: number
          held: number
          last_note: string
          no_shows: number
          user_id: string
        }[]
      }
      nl_rest_days: { Args: { _reason: string }; Returns: number }
      nl_revenue_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      nl_run_isolation_check: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      nl_set_recovery_question: {
        Args: { _answer: string; _key: string }
        Returns: undefined
      }
      nl_template_rates: {
        Args: Record<PropertyKey, never>
        Returns: {
          booked: number
          replied: number
          sent: number
          template_id: string
        }[]
      }
      nl_territory_move: {
        Args: { _dir: number; _id: string }
        Returns: undefined
      }
      nl_territory_queue: {
        Args: Record<PropertyKey, never>
        Returns: {
          available: number
          city: string
          done_at: string
          id: string
          queue_position: number
          rep_user_id: string
          source_exhausted: boolean
          started_at: string
          state: string
          status: string
          with_reps: number
        }[]
      }
      nl_territory_sync_pool: { Args: { _states?: string[] }; Returns: Json }
      nl_text_book: { Args: { _id: string }; Returns: string }
      nl_text_caps: { Args: { _uid: string }; Returns: Record<string, unknown> }
      nl_text_flags: { Args: { _firm_ids: string[] }; Returns: Json }
      nl_text_import: { Args: { _rows: Json }; Returns: Json }
      nl_text_is_dnc: {
        Args: { _contact: string; _phone: string }
        Returns: boolean
      }
      nl_text_landline: { Args: { _id: string }; Returns: undefined }
      nl_text_lead_untouched: {
        Args: {
          t: Omit<
            Database["public"]["Tables"]["nl_text_leads"]["Row"],
            Database["public"]["Tables"]["nl_text_leads"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      nl_text_li_accept: {
        Args: { _id: string; _undo?: boolean }
        Returns: undefined
      }
      nl_text_li_accept_many: { Args: { _ids: string[] }; Returns: number }
      nl_text_outcome: {
        Args: { _channel: string; _id: string; _outcome: string }
        Returns: undefined
      }
      nl_text_pull: {
        Args: {
          _channel?: string
          _count?: number
          _lead_id?: string
          _source?: string
          _state?: string
        }
        Returns: number
      }
      nl_text_return: { Args: { _ids?: string[] }; Returns: number }
      nl_text_send: {
        Args: {
          _body?: string
          _channel: string
          _id: string
          _template?: string
          _when?: string
        }
        Returns: undefined
      }
      nl_text_set_linkedin: {
        Args: { _id: string; _url: string }
        Returns: undefined
      }
      nl_text_stats: { Args: { _since?: string }; Returns: Json }
      nl_text_sync_lead: {
        Args: { _lead_id: string; _retire_others?: boolean }
        Returns: string
      }
      nl_text_template_delete: { Args: { _id: string }; Returns: undefined }
      nl_text_template_save: {
        Args: { _active: boolean; _body: string; _id: string; _name: string }
        Returns: boolean
      }
      nl_text_unsend: {
        Args: { _channel: string; _id: string }
        Returns: undefined
      }
      nl_unlinked_salesmen: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          full_name: string
          user_id: string
        }[]
      }
      nl_unmark_form: {
        Args: { p_form: number; p_lead: string }
        Returns: undefined
      }
      nl_update_call: {
        Args: { _call_id: string; _notes?: string; _outcome: string }
        Returns: undefined
      }
      nl_workdays_between: {
        Args: { _from: string; _to: string }
        Returns: number
      }
      nl_youtube_from_html: { Args: { _html: string }; Returns: string }
      nl_zoom_setup_skip: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      nl_zoom_setup_skipped: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      normalize_business_name: { Args: { _n: string }; Returns: string }
      normalize_city_name: { Args: { _c: string }; Returns: string }
      normalize_phone_last10: { Args: { _p: string }; Returns: string }
      normalize_website_host: { Args: { _w: string }; Returns: string }
      prospect_demo_list: {
        Args: Record<PropertyKey, never>
        Returns: {
          business_name: string
          client_id: string
          created_at: string
          firm_type: string
          last_meeting: string
          lead_id: string
          lead_state: string
          next_meeting: string
          paid: boolean
          released: boolean
          rep_id: string
          rep_name: string
        }[]
      }
      published_site_client: { Args: { p_slug: string }; Returns: string }
      push_subscription_failed: {
        Args: { p_endpoint: string }
        Returns: undefined
      }
      push_targets: {
        Args: { p_notification: string }
        Returns: {
          auth: string
          endpoint: string
          message: string
          p256dh: string
          title: string
          url: string
          user_id: string
        }[]
      }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      release_stale_bdr_leads: {
        Args: { _days?: number }
        Returns: {
          released_count: number
        }[]
      }
      run_household_review_scan: {
        Args: { _lead_days?: number }
        Returns: {
          action: string
          household_id: string
        }[]
      }
      run_life_event_milestone_scan: {
        Args: { _lookahead_days?: number }
        Returns: {
          action: string
          contact_id: string
          milestone: string
        }[]
      }
      run_setup_item_auto_reminder_scan: {
        Args: { _max_reminders?: number; _stale_days?: number }
        Returns: {
          action: string
          item_id: string
        }[]
      }
      run_webinar_followup_scan: {
        Args: Record<PropertyKey, never>
        Returns: {
          action: string
          attended: boolean
          registration_id: string
        }[]
      }
      run_webinar_reminder_scan: {
        Args: Record<PropertyKey, never>
        Returns: {
          action: string
          kind: string
          registration_id: string
        }[]
      }
      scan_meeting_intelligence_for_opportunities: {
        Args: { _client_id: string }
        Returns: {
          matched_keyword: string
          meeting_id: string
          opportunity_id: string
        }[]
      }
      set_my_avatar: { Args: { _url: string }; Returns: undefined }
      staff_two_step_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          required: boolean
          verified: boolean
        }[]
      }
      svc_client_decide: {
        Args: {
          p_client_id?: string
          p_decision: string
          p_item: string
          p_note?: string
        }
        Returns: Json
      }
      svc_client_edit_post: {
        Args: { p_id: string; p_note?: string; p_text: string }
        Returns: Json
      }
      svc_client_review: {
        Args: {
          p_client_id?: string
          p_decision: string
          p_id: string
          p_kind: string
          p_note?: string
        }
        Returns: Json
      }
      user_can_access_client: {
        Args: { _client_id: string; _user_id: string }
        Returns: boolean
      }
      voice_can_manage: {
        Args: { p_client: string; p_user: string }
        Returns: boolean
      }
      voice_status_for_me: { Args: { p_client_id?: string }; Returns: Json }
    }
    Enums: {
      app_role:
        | "admin"
        | "operator"
        | "client_owner"
        | "client_team"
        | "read_only"
        | "marketing_staff"
        | "support_staff"
        | "project_manager"
        | "service_poc"
      envelope_status:
        | "draft"
        | "sent"
        | "viewed"
        | "signed"
        | "declined"
        | "expired"
      envelope_type:
        | "proposal"
        | "onboarding_bundle"
        | "other"
        | "service_agreement"
        | "client_agreement"
      household_relationship_role:
        | "head_of_household"
        | "spouse"
        | "dependent"
        | "beneficiary"
        | "other"
      household_review_cadence: "quarterly" | "semi_annual" | "annual"
      marketing_disclosure_type:
        | "testimonial"
        | "compensation"
        | "conflict_of_interest"
        | "general"
      marketing_material_status:
        | "draft"
        | "submitted"
        | "in_review"
        | "changes_requested"
        | "approved"
        | "published"
        | "archived"
      marketing_material_type:
        | "email"
        | "social_post"
        | "ad"
        | "landing_page"
        | "video"
        | "print"
        | "other"
      promoter_agreement_status: "draft" | "active" | "expired" | "terminated"
      promoter_compensation_period: "one_time" | "monthly" | "annual"
      promoter_compensation_type: "cash" | "non_cash" | "none"
      promoter_type: "client" | "non_client" | "employee" | "coi"
      referral_category:
        | "coi_cpa"
        | "coi_attorney"
        | "coi_other"
        | "existing_client"
        | "other"
      risk_tolerance_level:
        | "conservative"
        | "moderate_conservative"
        | "moderate"
        | "moderate_aggressive"
        | "aggressive"
      testimonial_disclosure_method: "embedded" | "linked" | "verbal_disclosed"
      text_message_direction: "outbound" | "inbound"
      webinar_event_status: "draft" | "scheduled" | "completed" | "cancelled"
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
    Enums: {
      app_role: [
        "admin",
        "operator",
        "client_owner",
        "client_team",
        "read_only",
        "marketing_staff",
        "support_staff",
        "project_manager",
        "service_poc",
      ],
      envelope_status: [
        "draft",
        "sent",
        "viewed",
        "signed",
        "declined",
        "expired",
      ],
      envelope_type: [
        "proposal",
        "onboarding_bundle",
        "other",
        "service_agreement",
        "client_agreement",
      ],
      household_relationship_role: [
        "head_of_household",
        "spouse",
        "dependent",
        "beneficiary",
        "other",
      ],
      household_review_cadence: ["quarterly", "semi_annual", "annual"],
      marketing_disclosure_type: [
        "testimonial",
        "compensation",
        "conflict_of_interest",
        "general",
      ],
      marketing_material_status: [
        "draft",
        "submitted",
        "in_review",
        "changes_requested",
        "approved",
        "published",
        "archived",
      ],
      marketing_material_type: [
        "email",
        "social_post",
        "ad",
        "landing_page",
        "video",
        "print",
        "other",
      ],
      promoter_agreement_status: ["draft", "active", "expired", "terminated"],
      promoter_compensation_period: ["one_time", "monthly", "annual"],
      promoter_compensation_type: ["cash", "non_cash", "none"],
      promoter_type: ["client", "non_client", "employee", "coi"],
      referral_category: [
        "coi_cpa",
        "coi_attorney",
        "coi_other",
        "existing_client",
        "other",
      ],
      risk_tolerance_level: [
        "conservative",
        "moderate_conservative",
        "moderate",
        "moderate_aggressive",
        "aggressive",
      ],
      testimonial_disclosure_method: ["embedded", "linked", "verbal_disclosed"],
      text_message_direction: ["outbound", "inbound"],
      webinar_event_status: ["draft", "scheduled", "completed", "cancelled"],
    },
  },
} as const

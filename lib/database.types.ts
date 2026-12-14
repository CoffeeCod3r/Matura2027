
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "answers": {
                  Row: {
                    "ai_feedback": string | null,"answered_at": string,"attempt_id": string,"graded_by": Database["public"]['Enums']["graded_by"] | null,"id": string,"points": number | null,"response": NonNullable<Json>,"task_id": string,"time_spent_s": number
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_feedback"?: string | null,"answered_at"?: string,"attempt_id": string,"graded_by"?: Database["public"]['Enums']["graded_by"] | null,"id"?: string,"points"?: number | null,"response": NonNullable<Json>,"task_id": string,"time_spent_s"?: number
                  }
                  Update: {
                    "ai_feedback"?: string | null,"answered_at"?: string,"attempt_id"?: string,"graded_by"?: Database["public"]['Enums']["graded_by"] | null,"id"?: string,"points"?: number | null,"response"?: NonNullable<Json>,"task_id"?: string,"time_spent_s"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "answers_attempt_id_fkey"
      columns: ["attempt_id"]
isOneToOne: false
      referencedRelation: "attempts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "answers_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"attempts": {
                  Row: {
                    "config": NonNullable<Json>,"created_at": string,"deadline_at": string | null,"exam_sheet_id": string | null,"id": string,"max_score": number | null,"mode": Database["public"]['Enums']["attempt_mode"],"score": number | null,"started_at": string,"subject_id": string,"submitted_at": string | null,"task_ids": (string)[],"topic_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "config"?: NonNullable<Json>,"created_at"?: string,"deadline_at"?: string | null,"exam_sheet_id"?: string | null,"id"?: string,"max_score"?: number | null,"mode": Database["public"]['Enums']["attempt_mode"],"score"?: number | null,"started_at"?: string,"subject_id": string,"submitted_at"?: string | null,"task_ids"?: (string)[],"topic_id"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "config"?: NonNullable<Json>,"created_at"?: string,"deadline_at"?: string | null,"exam_sheet_id"?: string | null,"id"?: string,"max_score"?: number | null,"mode"?: Database["public"]['Enums']["attempt_mode"],"score"?: number | null,"started_at"?: string,"subject_id"?: string,"submitted_at"?: string | null,"task_ids"?: (string)[],"topic_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "attempts_exam_sheet_id_fkey"
      columns: ["exam_sheet_id"]
isOneToOne: false
      referencedRelation: "exam_sheets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attempts_subject_id_fkey"
      columns: ["subject_id"]
isOneToOne: false
      referencedRelation: "subjects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attempts_topic_id_fkey"
      columns: ["topic_id"]
isOneToOne: false
      referencedRelation: "topic_content_counts"
      referencedColumns: ["topic_id"]
    },{
      foreignKeyName: "attempts_topic_id_fkey"
      columns: ["topic_id"]
isOneToOne: false
      referencedRelation: "topics"
      referencedColumns: ["id"]
    }
                  ]
                },"card_reviews": {
                  Row: {
                    "card_id": string,"difficulty": number | null,"due_at": string,"ease_factor": number,"id": string,"interval_days": number,"rating": number,"repetitions": number,"reviewed_at": string,"stability": number | null,"state_before": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "card_id": string,"difficulty"?: number | null,"due_at": string,"ease_factor"?: number,"id"?: string,"interval_days": number,"rating": number,"repetitions"?: number,"reviewed_at"?: string,"stability"?: number | null,"state_before"?: number,"user_id"?: string
                  }
                  Update: {
                    "card_id"?: string,"difficulty"?: number | null,"due_at"?: string,"ease_factor"?: number,"id"?: string,"interval_days"?: number,"rating"?: number,"repetitions"?: number,"reviewed_at"?: string,"stability"?: number | null,"state_before"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "card_reviews_card_id_fkey"
      columns: ["card_id"]
isOneToOne: false
      referencedRelation: "cards"
      referencedColumns: ["id"]
    }
                  ]
                },"card_states": {
                  Row: {
                    "card_id": string,"difficulty": number,"due": string,"elapsed_days": number,"lapses": number,"last_review": string | null,"learning_steps": number,"reps": number,"scheduled_days": number,"stability": number,"state": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "card_id": string,"difficulty"?: number,"due": string,"elapsed_days"?: number,"lapses"?: number,"last_review"?: string | null,"learning_steps"?: number,"reps"?: number,"scheduled_days"?: number,"stability"?: number,"state": number,"user_id"?: string
                  }
                  Update: {
                    "card_id"?: string,"difficulty"?: number,"due"?: string,"elapsed_days"?: number,"lapses"?: number,"last_review"?: string | null,"learning_steps"?: number,"reps"?: number,"scheduled_days"?: number,"stability"?: number,"state"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "card_states_card_id_fkey"
      columns: ["card_id"]
isOneToOne: false
      referencedRelation: "cards"
      referencedColumns: ["id"]
    }
                  ]
                },"cards": {
                  Row: {
                    "back": string,"created_at": string,"data": NonNullable<Json>,"external_id": string | null,"front": string,"id": string,"kind": Database["public"]['Enums']["card_kind"],"source": Database["public"]['Enums']["task_source"],"source_ref": string | null,"topic_id": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "back": string,"created_at"?: string,"data"?: NonNullable<Json>,"external_id"?: string | null,"front": string,"id"?: string,"kind"?: Database["public"]['Enums']["card_kind"],"source"?: Database["public"]['Enums']["task_source"],"source_ref"?: string | null,"topic_id": string,"user_id"?: string | null
                  }
                  Update: {
                    "back"?: string,"created_at"?: string,"data"?: NonNullable<Json>,"external_id"?: string | null,"front"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["card_kind"],"source"?: Database["public"]['Enums']["task_source"],"source_ref"?: string | null,"topic_id"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "cards_topic_id_fkey"
      columns: ["topic_id"]
isOneToOne: false
      referencedRelation: "topic_content_counts"
      referencedColumns: ["topic_id"]
    },{
      foreignKeyName: "cards_topic_id_fkey"
      columns: ["topic_id"]
isOneToOne: false
      referencedRelation: "topics"
      referencedColumns: ["id"]
    }
                  ]
                },"exam_sheet_tasks": {
                  Row: {
                    "part": string | null,"position": number,"sheet_id": string,"task_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "part"?: string | null,"position": number,"sheet_id": string,"task_id": string
                  }
                  Update: {
                    "part"?: string | null,"position"?: number,"sheet_id"?: string,"task_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "exam_sheet_tasks_sheet_id_fkey"
      columns: ["sheet_id"]
isOneToOne: false
      referencedRelation: "exam_sheets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "exam_sheet_tasks_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"exam_sheets": {
                  Row: {
                    "aids": (string)[],"audio_file": string | null,"created_at": string,"data_files": (string)[],"duration_min": number,"formula_sheet": string | null,"id": string,"instructions": string | null,"published": boolean,"rules_pdf": string | null,"session": string | null,"sheet_pdf": string | null,"slug": string | null,"source": Database["public"]['Enums']["task_source"],"source_ref": string | null,"subject_id": string,"title": string,"year": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "aids"?: (string)[],"audio_file"?: string | null,"created_at"?: string,"data_files"?: (string)[],"duration_min": number,"formula_sheet"?: string | null,"id"?: string,"instructions"?: string | null,"published"?: boolean,"rules_pdf"?: string | null,"session"?: string | null,"sheet_pdf"?: string | null,"slug"?: string | null,"source"?: Database["public"]['Enums']["task_source"],"source_ref"?: string | null,"subject_id": string,"title": string,"year"?: number | null
                  }
                  Update: {
                    "aids"?: (string)[],"audio_file"?: string | null,"created_at"?: string,"data_files"?: (string)[],"duration_min"?: number,"formula_sheet"?: string | null,"id"?: string,"instructions"?: string | null,"published"?: boolean,"rules_pdf"?: string | null,"session"?: string | null,"sheet_pdf"?: string | null,"slug"?: string | null,"source"?: Database["public"]['Enums']["task_source"],"source_ref"?: string | null,"subject_id"?: string,"title"?: string,"year"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "exam_sheets_subject_id_fkey"
      columns: ["subject_id"]
isOneToOne: false
      referencedRelation: "subjects"
      referencedColumns: ["id"]
    }
                  ]
                },"lessons": {
                  Row: {
                    "content_path": string,"created_at": string,"est_minutes": number | null,"id": string,"position": number,"published": boolean,"slug": string,"title": string,"topic_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content_path": string,"created_at"?: string,"est_minutes"?: number | null,"id"?: string,"position"?: number,"published"?: boolean,"slug": string,"title": string,"topic_id": string,"updated_at"?: string
                  }
                  Update: {
                    "content_path"?: string,"created_at"?: string,"est_minutes"?: number | null,"id"?: string,"position"?: number,"published"?: boolean,"slug"?: string,"title"?: string,"topic_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lessons_topic_id_fkey"
      columns: ["topic_id"]
isOneToOne: false
      referencedRelation: "topic_content_counts"
      referencedColumns: ["topic_id"]
    },{
      foreignKeyName: "lessons_topic_id_fkey"
      columns: ["topic_id"]
isOneToOne: false
      referencedRelation: "topics"
      referencedColumns: ["id"]
    }
                  ]
                },"mistakes": {
                  Row: {
                    "due_at": string,"first_missed_at": string,"id": string,"last_answer_id": string | null,"last_missed_at": string,"note": string | null,"resolved": boolean,"resolved_at": string | null,"step": number,"streak": number,"task_id": string,"times_missed": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "due_at"?: string,"first_missed_at"?: string,"id"?: string,"last_answer_id"?: string | null,"last_missed_at"?: string,"note"?: string | null,"resolved"?: boolean,"resolved_at"?: string | null,"step"?: number,"streak"?: number,"task_id": string,"times_missed"?: number,"user_id"?: string
                  }
                  Update: {
                    "due_at"?: string,"first_missed_at"?: string,"id"?: string,"last_answer_id"?: string | null,"last_missed_at"?: string,"note"?: string | null,"resolved"?: boolean,"resolved_at"?: string | null,"step"?: number,"streak"?: number,"task_id"?: string,"times_missed"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "mistakes_last_answer_id_fkey"
      columns: ["last_answer_id"]
isOneToOne: false
      referencedRelation: "answers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "mistakes_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"subjects": {
                  Row: {
                    "created_at": string,"exam_date": string | null,"exam_duration_min": number,"id": string,"level": string,"name": string,"position": number,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"exam_date"?: string | null,"exam_duration_min": number,"id"?: string,"level": string,"name": string,"position"?: number,"slug": string
                  }
                  Update: {
                    "created_at"?: string,"exam_date"?: string | null,"exam_duration_min"?: number,"id"?: string,"level"?: string,"name"?: string,"position"?: number,"slug"?: string
                  }
                  Relationships: [
                    
                  ]
                },"tasks": {
                  Row: {
                    "answer_key": NonNullable<Json>,"content": NonNullable<Json>,"created_at": string,"difficulty": number | null,"explanation": string | null,"external_id": string | null,"id": string,"locked": boolean,"max_points": number,"needs_review": boolean,"published": boolean,"review_notes": (string)[],"rules_page": number | null,"source": Database["public"]['Enums']["task_source"],"source_page": number | null,"source_ref": string | null,"source_sheet_id": string | null,"topic_id": string,"type": Database["public"]['Enums']["task_type"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answer_key": NonNullable<Json>,"content": NonNullable<Json>,"created_at"?: string,"difficulty"?: number | null,"explanation"?: string | null,"external_id"?: string | null,"id"?: string,"locked"?: boolean,"max_points"?: number,"needs_review"?: boolean,"published"?: boolean,"review_notes"?: (string)[],"rules_page"?: number | null,"source"?: Database["public"]['Enums']["task_source"],"source_page"?: number | null,"source_ref"?: string | null,"source_sheet_id"?: string | null,"topic_id": string,"type": Database["public"]['Enums']["task_type"],"updated_at"?: string
                  }
                  Update: {
                    "answer_key"?: NonNullable<Json>,"content"?: NonNullable<Json>,"created_at"?: string,"difficulty"?: number | null,"explanation"?: string | null,"external_id"?: string | null,"id"?: string,"locked"?: boolean,"max_points"?: number,"needs_review"?: boolean,"published"?: boolean,"review_notes"?: (string)[],"rules_page"?: number | null,"source"?: Database["public"]['Enums']["task_source"],"source_page"?: number | null,"source_ref"?: string | null,"source_sheet_id"?: string | null,"topic_id"?: string,"type"?: Database["public"]['Enums']["task_type"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tasks_source_sheet_id_fkey"
      columns: ["source_sheet_id"]
isOneToOne: false
      referencedRelation: "exam_sheets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_topic_id_fkey"
      columns: ["topic_id"]
isOneToOne: false
      referencedRelation: "topic_content_counts"
      referencedColumns: ["topic_id"]
    },{
      foreignKeyName: "tasks_topic_id_fkey"
      columns: ["topic_id"]
isOneToOne: false
      referencedRelation: "topics"
      referencedColumns: ["id"]
    }
                  ]
                },"topics": {
                  Row: {
                    "cke_code": string | null,"created_at": string,"description": string | null,"id": string,"needs_verification": boolean,"parent_id": string | null,"position": number,"subject_id": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cke_code"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"needs_verification"?: boolean,"parent_id"?: string | null,"position"?: number,"subject_id": string,"title": string
                  }
                  Update: {
                    "cke_code"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"needs_verification"?: boolean,"parent_id"?: string | null,"position"?: number,"subject_id"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "topics_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "topic_content_counts"
      referencedColumns: ["topic_id"]
    },{
      foreignKeyName: "topics_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "topics"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "topics_subject_id_fkey"
      columns: ["subject_id"]
isOneToOne: false
      referencedRelation: "subjects"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "topic_content_counts": {
                  Row: {
                    "lesson_count": number | null,"task_count": number | null,"topic_id": string
                  }
                  ComputedFields: never
                  Insert: {
                           "lesson_count"?: never,"task_count"?: never,"topic_id"?: string | null
                         }
                        Update: {
                           "lesson_count"?: never,"task_count"?: never,"topic_id"?: string | null
                         }
                        Relationships: [
                    
                  ]
                },"topic_mastery": {
                  Row: {
                    "answers_counted": number | null,"mastery_pct": number | null,"topic_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "card_queue":
{ Args: { "p_new_limit"?: number,"p_topic_ids"?: (string)[] }; Returns: {
              "back": string,"data": Json,"difficulty": number,"due": string,"elapsed_days": number,"front": string,"id": string,"is_new": boolean,"kind": Database["public"]['Enums']["card_kind"],"lapses": number,"last_review": string,"learning_steps": number,"reps": number,"scheduled_days": number,"stability": number,"state": number,"topic_id": string
            }[]
                           },
"deck_stats":
{ Args: Record<PropertyKey, never>; Returns: {
              "due_count": number,"new_count": number,"topic_id": string,"total": number
            }[]
                           },
"new_cards_left_today":
{ Args: { "p_limit"?: number }; Returns: number
                           },
"record_mistake":
{ Args: { "p_answer_id": string,"p_task_id": string }; Returns: undefined
                           },
"resolve_mistake":
{ Args: { "p_task_id": string }; Returns: undefined
                           },
"review_summary":
{ Args: { "p_new_limit"?: number }; Returns: {
              "cards_due": number,"cards_new": number,"mistakes_due": number
            }[]
                           },
"server_time":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"start_exam":
{ Args: { "p_sheet_id": string }; Returns: string
                           }
          }
          Enums: {
            "attempt_mode": "topic_test"|"exam","card_kind": "basic"|"formula"|"vocab"|"reading","graded_by": "auto"|"self"|"ai","task_source": "cke"|"ai"|"own","task_type": "closed_single"|"closed_multi"|"true_false"|"matching"|"open_short"|"open_long"|"essay"|"code"|"sql"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "attempt_mode": ["topic_test", "exam"],"card_kind": ["basic", "formula", "vocab", "reading"],"graded_by": ["auto", "self", "ai"],"task_source": ["cke", "ai", "own"],"task_type": ["closed_single", "closed_multi", "true_false", "matching", "open_short", "open_long", "essay", "code", "sql"]
          }
        }
} as const

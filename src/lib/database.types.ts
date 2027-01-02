
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "activity_log": {
                  Row: {
                    "action": string,"actor": string | null,"actor_name": string | null,"actor_role": string | null,"created_at": string,"device": string | null,"group_key": string | null,"id": number,"last_at": string,"target_id": string | null,"target_label": string | null,"times": number
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor"?: string | null,"actor_name"?: string | null,"actor_role"?: string | null,"created_at"?: string,"device"?: string | null,"group_key"?: string | null,"id"?: never,"last_at"?: string,"target_id"?: string | null,"target_label"?: string | null,"times"?: number
                  }
                  Update: {
                    "action"?: string,"actor"?: string | null,"actor_name"?: string | null,"actor_role"?: string | null,"created_at"?: string,"device"?: string | null,"group_key"?: string | null,"id"?: never,"last_at"?: string,"target_id"?: string | null,"target_label"?: string | null,"times"?: number
                  }
                  Relationships: [
                    
                  ]
                },"item_people": {
                  Row: {
                    "created_at": string | null,"created_by": string | null,"item_id": string,"published_at": string | null,"published_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string | null,"created_by"?: string | null,"item_id": string,"published_at"?: string | null,"published_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string | null,"created_by"?: string | null,"item_id"?: string,"published_at"?: string | null,"published_by"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"login_overflow": {
                  Row: {
                    "day": string,"times": number
                  }
                  ComputedFields: never
                  Insert: {
                    "day": string,"times": number
                  }
                  Update: {
                    "day"?: string,"times"?: number
                  }
                  Relationships: [
                    
                  ]
                },"login_records": {
                  Row: {
                    "account": string | null,"at": string,"device": string | null,"entrance": string,"id": number,"name": string | null,"outcome": string,"role": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "account"?: string | null,"at"?: string,"device"?: string | null,"entrance": string,"id"?: never,"name"?: string | null,"outcome": string,"role"?: string | null
                  }
                  Update: {
                    "account"?: string | null,"at"?: string,"device"?: string | null,"entrance"?: string,"id"?: never,"name"?: string | null,"outcome"?: string,"role"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"media": {
                  Row: {
                    "alt": string,"created_at": string,"decorative": boolean,"height": number,"id": string,"mime_type": string,"path": string,"publication_id": string | null,"visibility": string,"width": number
                  }
                  ComputedFields: never
                  Insert: {
                    "alt"?: string,"created_at"?: string,"decorative"?: boolean,"height": number,"id"?: string,"mime_type": string,"path": string,"publication_id"?: string | null,"visibility"?: string,"width": number
                  }
                  Update: {
                    "alt"?: string,"created_at"?: string,"decorative"?: boolean,"height"?: number,"id"?: string,"mime_type"?: string,"path"?: string,"publication_id"?: string | null,"visibility"?: string,"width"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "media_publication_id_fkey"
      columns: ["publication_id"]
isOneToOne: false
      referencedRelation: "publications"
      referencedColumns: ["id"]
    }
                  ]
                },"messages": {
                  Row: {
                    "body": string,"email": string,"id": string,"name": string,"sent_at": string,"subject": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"email": string,"id"?: string,"name": string,"sent_at"?: string,"subject": string
                  }
                  Update: {
                    "body"?: string,"email"?: string,"id"?: string,"name"?: string,"sent_at"?: string,"subject"?: string
                  }
                  Relationships: [
                    
                  ]
                },"pages": {
                  Row: {
                    "created_at": string,"hidden": boolean,"id": string,"in_menu": boolean,"menu_label": string | null,"published_at": string | null,"search_description": string | null,"search_title": string | null,"sections": NonNullable<Json>,"slug": string,"status": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"hidden"?: boolean,"id"?: string,"in_menu"?: boolean,"menu_label"?: string | null,"published_at"?: string | null,"search_description"?: string | null,"search_title"?: string | null,"sections"?: NonNullable<Json>,"slug": string,"status"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"hidden"?: boolean,"id"?: string,"in_menu"?: boolean,"menu_label"?: string | null,"published_at"?: string | null,"search_description"?: string | null,"search_title"?: string | null,"sections"?: NonNullable<Json>,"slug"?: string,"status"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"pdf_files": {
                  Row: {
                    "copy_tried_at": string | null,"created_at": string,"id": string,"name": string,"path": string,"publication_id": string | null,"size_bytes": number
                  }
                  ComputedFields: never
                  Insert: {
                    "copy_tried_at"?: string | null,"created_at"?: string,"id"?: string,"name": string,"path": string,"publication_id"?: string | null,"size_bytes": number
                  }
                  Update: {
                    "copy_tried_at"?: string | null,"created_at"?: string,"id"?: string,"name"?: string,"path"?: string,"publication_id"?: string | null,"size_bytes"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "pdf_files_publication_id_fkey"
      columns: ["publication_id"]
isOneToOne: false
      referencedRelation: "publications"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"email": string | null,"full_name": string,"id": string,"must_change_password": boolean,"phone": string | null,"role": string,"status": string,"updated_at": string,"username": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email"?: string | null,"full_name": string,"id": string,"must_change_password"?: boolean,"phone"?: string | null,"role": string,"status"?: string,"updated_at"?: string,"username"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"email"?: string | null,"full_name"?: string,"id"?: string,"must_change_password"?: boolean,"phone"?: string | null,"role"?: string,"status"?: string,"updated_at"?: string,"username"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"publication_access": {
                  Row: {
                    "granted_at": string,"granted_by": string | null,"investor_id": string,"publication_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "granted_at"?: string,"granted_by"?: string | null,"investor_id": string,"publication_id": string
                  }
                  Update: {
                    "granted_at"?: string,"granted_by"?: string | null,"investor_id"?: string,"publication_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "publication_access_granted_by_fkey"
      columns: ["granted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "publication_access_investor_id_fkey"
      columns: ["investor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "publication_access_publication_id_fkey"
      columns: ["publication_id"]
isOneToOne: false
      referencedRelation: "publications"
      referencedColumns: ["id"]
    }
                  ]
                },"publications": {
                  Row: {
                    "body": Json | null,"body_ne": Json | null,"category": string | null,"cover": Json | null,"created_at": string,"created_by": string | null,"file_path": string | null,"id": string,"image_ids": (string)[],"kind": string,"published_at": string | null,"slug": string,"status": string,"summary": string | null,"summary_ne": string | null,"tags": (string)[],"title": string,"title_ne": string | null,"updated_at": string,"visibility": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: Json | null,"body_ne"?: Json | null,"category"?: string | null,"cover"?: Json | null,"created_at"?: string,"created_by"?: string | null,"file_path"?: string | null,"id"?: string,"image_ids"?: (string)[],"kind": string,"published_at"?: string | null,"slug": string,"status"?: string,"summary"?: string | null,"summary_ne"?: string | null,"tags"?: (string)[],"title": string,"title_ne"?: string | null,"updated_at"?: string,"visibility"?: string
                  }
                  Update: {
                    "body"?: Json | null,"body_ne"?: Json | null,"category"?: string | null,"cover"?: Json | null,"created_at"?: string,"created_by"?: string | null,"file_path"?: string | null,"id"?: string,"image_ids"?: (string)[],"kind"?: string,"published_at"?: string | null,"slug"?: string,"status"?: string,"summary"?: string | null,"summary_ne"?: string | null,"tags"?: (string)[],"title"?: string,"title_ne"?: string | null,"updated_at"?: string,"visibility"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "publications_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"revisions": {
                  Row: {
                    "content": NonNullable<Json>,"id": string,"number": number,"page_id": string | null,"publication_id": string | null,"published_at": string | null,"saved_at": string,"saved_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "content": NonNullable<Json>,"id"?: string,"number": number,"page_id"?: string | null,"publication_id"?: string | null,"published_at"?: string | null,"saved_at"?: string,"saved_by"?: string | null
                  }
                  Update: {
                    "content"?: NonNullable<Json>,"id"?: string,"number"?: number,"page_id"?: string | null,"publication_id"?: string | null,"published_at"?: string | null,"saved_at"?: string,"saved_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "revisions_page_id_fkey"
      columns: ["page_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "revisions_publication_id_fkey"
      columns: ["publication_id"]
isOneToOne: false
      referencedRelation: "publications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "revisions_saved_by_fkey"
      columns: ["saved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"site_settings": {
                  Row: {
                    "key": string,"updated_at": string,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "key": string,"updated_at"?: string,"value": NonNullable<Json>
                  }
                  Update: {
                    "key"?: string,"updated_at"?: string,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "add_investor":
{ Args: { "new_email": string,"new_id": string,"new_name": string,"new_phone": string }; Returns: undefined
                           },
"add_staff":
{ Args: { "new_email": string,"new_id": string,"new_name": string,"new_role": string,"new_username": string }; Returns: undefined
                           },
"begin_login_attempt":
{ Args: { "account_hash": string,"ip_hash": string }; Returns: boolean
                           },
"begin_reset":
{ Args: { "remove_authenticators": boolean,"target": string }; Returns: undefined
                           },
"change_pdf_password":
{ Args: { "item": string,"new_sealed": string }; Returns: undefined
                           },
"clear_login_attempts":
{ Args: { "account_hash": string,"ip_hash": string }; Returns: undefined
                           },
"create_page":
{ Args: { "new_slug": string,"new_title": string,"show_in_menu"?: boolean }; Returns: string
                           },
"create_pdf_password":
{ Args: { "item": string,"new_sealed": string }; Returns: boolean
                           },
"create_publication":
{ Args: { "new_content": Json,"new_kind": string,"new_slug": string,"new_visibility": string }; Returns: string
                           },
"create_superadmin":
{ Args: { "new_email": string,"new_id": string,"new_name": string,"new_username": string }; Returns: undefined
                           },
"delete_account":
{ Args: { "target": string }; Returns: undefined
                           },
"edit_investor":
{ Args: { "new_email": string,"new_name": string,"new_phone": string,"target": string }; Returns: undefined
                           },
"edit_staff":
{ Args: { "new_name": string,"new_username": string,"target": string }; Returns: undefined
                           },
"end_sessions":
{ Args: { "user_id": string }; Returns: undefined
                           },
"exclusive_image_uses":
{ Args: { "images": (string)[] }; Returns: {
              "title": string
            }[]
                           },
"find_login":
{ Args: { "by_kind": string,"by_value": string }; Returns: {
              "id": string,"login_address": string,"role": string,"status": string
            }[]
                           },
"find_pdf_copy":
{ Args: { "copy_number": string }; Returns: {
              "account_exists": boolean,"investor_id": string,"investor_name": string,"number": string,"publication_id": string,"started_at": string,"status": string,"title": string
            }[]
                           },
"finish_email_change":
{ Args: { "change_id": string,"code_hash": string }; Returns: {
              "new_email": string,"old_email": string,"result": string
            }[]
                           },
"finish_pdf_copy":
{ Args: { "copy": string,"worked": boolean }; Returns: boolean
                           },
"finish_recovery":
{ Args: { "token_hash": string,"worked": boolean }; Returns: boolean
                           },
"finish_reset":
{ Args: { "target": string }; Returns: undefined
                           },
"guess_recovery":
{ Args: { "token_hash": string }; Returns: string
                           },
"hand_over_ownership":
{ Args: { "new_owner": string,"old_owner": string,"old_owner_username": string }; Returns: undefined
                           },
"has_pdf_password":
{ Args: { "item": string }; Returns: boolean
                           },
"image_uses":
{ Args: Record<PropertyKey, never>; Returns: {
              "image": string,"item": string,"place": string,"title": string
            }[]
                           },
"is_email_confirmed":
{ Args: { "target": string }; Returns: boolean
                           },
"move_publication":
{ Args: { "target_publication": string,"to_public": boolean }; Returns: {
              "place": string,"title": string
            }[]
                           },
"note_identity_checked":
{ Args: { "person": string,"session": string }; Returns: undefined
                           },
"password_was_changed":
{ Args: { "target": string }; Returns: undefined
                           },
"publish_page":
{ Args: { "opened_revision": string,"target_page": string }; Returns: undefined
                           },
"publish_publication":
{ Args: { "opened_revision": string,"target_publication": string }; Returns: undefined
                           },
"read_pdf_password":
{ Args: { "item": string,"purpose": string }; Returns: string
                           },
"record_download":
{ Args: { "address_hash": string,"item": string }; Returns: undefined
                           },
"record_file_opened":
{ Args: { "opened": string }; Returns: undefined
                           },
"record_login":
{ Args: { "person": string,"result": string,"used_device": string,"used_entrance": string }; Returns: undefined
                           },
"record_own_change":
{ Args: { "what": string }; Returns: undefined
                           },
"record_unfinished_reset":
{ Args: { "target": string }; Returns: undefined
                           },
"record_visit":
{ Args: { "address_hash": string,"day_point": number,"month_point": number,"visited": string }; Returns: undefined
                           },
"reset_manager":
{ Args: { "is_second": boolean,"remove_authenticators": boolean,"target": string }; Returns: undefined
                           },
"save_menu":
{ Args: { "new_menu": Json,"opened": string,"page_labels": Json,"removed_pages": (string)[] }; Returns: string
                           },
"save_page_draft":
{ Args: { "new_content": Json,"opened_revision": string,"target_page": string }; Returns: string
                           },
"save_publication_draft":
{ Args: { "new_content": Json,"opened_revision": string,"target_publication": string }; Returns: string
                           },
"send_message":
{ Args: { "ip_hash": string,"message_body": string,"message_subject": string,"sender_email": string,"sender_name": string }; Returns: boolean
                           },
"set_account_status":
{ Args: { "new_status": string,"target": string }; Returns: undefined
                           },
"set_publication_address":
{ Args: { "new_slug": string,"target_publication": string }; Returns: undefined
                           },
"set_publication_readers":
{ Args: { "new_everyone": boolean,"new_investors": (string)[],"opened_everyone": boolean,"opened_investors": (string)[],"target_publication": string }; Returns: undefined
                           },
"start_email_change":
{ Args: { "change_id": string,"code_hash": string,"new_email": string,"target": string }; Returns: undefined
                           },
"start_pdf_copy":
{ Args: { "item": string }; Returns: string
                           },
"start_recovery":
{ Args: { "by_kind": string,"by_value": string,"token_hash": string }; Returns: {
              "email": string,"login_address": string
            }[]
                           },
"storage_used":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"take_pdf_copy":
{ Args: { "copy": string }; Returns: {
              "file_path": string,"investor_name": string,"number": string,"publication_id": string,"sealed": string,"size_bytes": number,"started_at": string,"title": string
            }[]
                           },
"traffic_report":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"unpublish_page":
{ Args: { "target_page": string }; Returns: undefined
                           },
"unpublish_publication":
{ Args: { "target_publication": string }; Returns: undefined
                           },
"use_recovery":
{ Args: { "token_hash": string,"used_device": string }; Returns: {
              "account": string,"email": string
            }[]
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
            
          }
        }
} as const

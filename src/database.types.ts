
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "accounting_periods": {
                  Row: {
                    "closed_at": string | null,"closed_by": string | null,"distribution_finalised": boolean,"id": string,"period_month": string,"state": string
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_at"?: string | null,"closed_by"?: string | null,"distribution_finalised"?: boolean,"id"?: string,"period_month": string,"state"?: string
                  }
                  Update: {
                    "closed_at"?: string | null,"closed_by"?: string | null,"distribution_finalised"?: boolean,"id"?: string,"period_month"?: string,"state"?: string
                  }
                  Relationships: [
                    
                  ]
                },"accounts": {
                  Row: {
                    "account_type": string,"code": string,"name": string,"normal_side": string,"requires_all": (string)[],"requires_any": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "account_type": string,"code": string,"name": string,"normal_side": string,"requires_all"?: (string)[],"requires_any"?: (string)[]
                  }
                  Update: {
                    "account_type"?: string,"code"?: string,"name"?: string,"normal_side"?: string,"requires_all"?: (string)[],"requires_any"?: (string)[]
                  }
                  Relationships: [
                    
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"actor_id": string | null,"changes": NonNullable<Json>,"created_at": string,"entity": string,"entity_id": string | null,"id": number,"reason": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"changes": NonNullable<Json>,"created_at"?: string,"entity": string,"entity_id"?: string | null,"id"?: never,"reason"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"changes"?: NonNullable<Json>,"created_at"?: string,"entity"?: string,"entity_id"?: string | null,"id"?: never,"reason"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"capabilities": {
                  Row: {
                    "code": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string
                  }
                  Update: {
                    "code"?: string
                  }
                  Relationships: [
                    
                  ]
                },"cash_accounts": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"document_counters": {
                  Row: {
                    "doc_year": number,"last_value": number,"prefix": string
                  }
                  ComputedFields: never
                  Insert: {
                    "doc_year": number,"last_value"?: number,"prefix": string
                  }
                  Update: {
                    "doc_year"?: number,"last_value"?: number,"prefix"?: string
                  }
                  Relationships: [
                    
                  ]
                },"expense_categories": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"journal_entries": {
                  Row: {
                    "created_at": string,"created_by": string | null,"created_txid": number,"description": string | null,"entry_date": string,"entry_number": string,"id": string,"payload_hash": string,"period_id": string,"reason": string | null,"relates_to_month": string | null,"request_id": string,"reverses_entry_id": string | null,"source_id": string | null,"source_type": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"created_txid"?: number,"description"?: string | null,"entry_date": string,"entry_number": string,"id"?: string,"payload_hash": string,"period_id": string,"reason"?: string | null,"relates_to_month"?: string | null,"request_id": string,"reverses_entry_id"?: string | null,"source_id"?: string | null,"source_type"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"created_txid"?: number,"description"?: string | null,"entry_date"?: string,"entry_number"?: string,"id"?: string,"payload_hash"?: string,"period_id"?: string,"reason"?: string | null,"relates_to_month"?: string | null,"request_id"?: string,"reverses_entry_id"?: string | null,"source_id"?: string | null,"source_type"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "journal_entries_period_id_fkey"
      columns: ["period_id"]
isOneToOne: false
      referencedRelation: "accounting_periods"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_entries_reverses_entry_id_fkey"
      columns: ["reverses_entry_id"]
isOneToOne: true
      referencedRelation: "journal_entries"
      referencedColumns: ["id"]
    }
                  ]
                },"journal_lines": {
                  Row: {
                    "account_code": string,"cash_account_id": string | null,"client_id": string | null,"contractor_id": string | null,"credit": number,"debit": number,"employee_id": string | null,"entry_id": string,"expense_category_id": string | null,"id": number,"line_no": number,"memo": string | null,"partner_id": string | null,"project_id": string | null,"supplier_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "account_code": string,"cash_account_id"?: string | null,"client_id"?: string | null,"contractor_id"?: string | null,"credit"?: number,"debit"?: number,"employee_id"?: string | null,"entry_id": string,"expense_category_id"?: string | null,"id"?: never,"line_no": number,"memo"?: string | null,"partner_id"?: string | null,"project_id"?: string | null,"supplier_id"?: string | null
                  }
                  Update: {
                    "account_code"?: string,"cash_account_id"?: string | null,"client_id"?: string | null,"contractor_id"?: string | null,"credit"?: number,"debit"?: number,"employee_id"?: string | null,"entry_id"?: string,"expense_category_id"?: string | null,"id"?: never,"line_no"?: number,"memo"?: string | null,"partner_id"?: string | null,"project_id"?: string | null,"supplier_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "journal_lines_account_code_fkey"
      columns: ["account_code"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "journal_lines_account_code_fkey"
      columns: ["account_code"]
isOneToOne: false
      referencedRelation: "trial_balance"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "journal_lines_cash_account_id_fkey"
      columns: ["cash_account_id"]
isOneToOne: false
      referencedRelation: "cash_accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_lines_entry_id_fkey"
      columns: ["entry_id"]
isOneToOne: false
      referencedRelation: "journal_entries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_lines_expense_category_id_fkey"
      columns: ["expense_category_id"]
isOneToOne: false
      referencedRelation: "expense_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_lines_partner_id_fkey"
      columns: ["partner_id"]
isOneToOne: false
      referencedRelation: "partners"
      referencedColumns: ["id"]
    }
                  ]
                },"partner_share_versions": {
                  Row: {
                    "effective_from": string,"id": string,"partner_id": string,"shares": number
                  }
                  ComputedFields: never
                  Insert: {
                    "effective_from": string,"id"?: string,"partner_id": string,"shares": number
                  }
                  Update: {
                    "effective_from"?: string,"id"?: string,"partner_id"?: string,"shares"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "partner_share_versions_partner_id_fkey"
      columns: ["partner_id"]
isOneToOne: false
      referencedRelation: "partners"
      referencedColumns: ["id"]
    }
                  ]
                },"partners": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"name": string,"notes": string | null,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string,"notes"?: string | null,"sort_order": number
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"notes"?: string | null,"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"display_name_ar": string,"id": string,"is_active": boolean,"must_change_password": boolean,"phone": string | null,"username": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name_ar": string,"id": string,"is_active"?: boolean,"must_change_password"?: boolean,"phone"?: string | null,"username": string
                  }
                  Update: {
                    "created_at"?: string,"display_name_ar"?: string,"id"?: string,"is_active"?: boolean,"must_change_password"?: boolean,"phone"?: string | null,"username"?: string
                  }
                  Relationships: [
                    
                  ]
                },"user_capabilities": {
                  Row: {
                    "capability": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "capability": string,"user_id": string
                  }
                  Update: {
                    "capability"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_capabilities_capability_fkey"
      columns: ["capability"]
isOneToOne: false
      referencedRelation: "capabilities"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "user_capabilities_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "trial_balance": {
                  Row: {
                    "account_type": string,"balance": number | null,"code": string,"name": string,"normal_side": string,"total_credit": number,"total_debit": number
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "close_period":
{ Args: { "p_month": string }; Returns: undefined
                           },
"has_capability":
{ Args: { "p_capability": string }; Returns: boolean
                           },
"is_active_user":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"reopen_period":
{ Args: { "p_month": string,"p_reason": string }; Returns: undefined
                           },
"reverse_journal_entry":
{ Args: { "p_entry_id": string,"p_reason": string,"p_request_id": string }; Returns: string
                           },
"split_by_shares":
{ Args: { "p_shares": (number)[],"p_total": number }; Returns: (number)[]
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
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const

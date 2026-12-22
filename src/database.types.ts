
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
                },"app_settings": {
                  Row: {
                    "key": string,"updated_at": string,"updated_by": string | null,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "key": string,"updated_at"?: string,"updated_by"?: string | null,"value": NonNullable<Json>
                  }
                  Update: {
                    "key"?: string,"updated_at"?: string,"updated_by"?: string | null,"value"?: NonNullable<Json>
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
                },"change_order_lines": {
                  Row: {
                    "amount_delta": number,"change_order_id": string,"deliverable_id": string | null,"description": string | null,"expected_cost_delta": number,"id": string,"kind": string,"line_no": number,"new_quantity": number | null,"quantity_delta": number,"unit_price": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_delta": number,"change_order_id": string,"deliverable_id"?: string | null,"description"?: string | null,"expected_cost_delta": number,"id"?: string,"kind": string,"line_no": number,"new_quantity"?: number | null,"quantity_delta"?: number,"unit_price"?: number | null
                  }
                  Update: {
                    "amount_delta"?: number,"change_order_id"?: string,"deliverable_id"?: string | null,"description"?: string | null,"expected_cost_delta"?: number,"id"?: string,"kind"?: string,"line_no"?: number,"new_quantity"?: number | null,"quantity_delta"?: number,"unit_price"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "change_order_lines_change_order_id_fkey"
      columns: ["change_order_id"]
isOneToOne: false
      referencedRelation: "change_orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "change_order_lines_deliverable_id_fkey"
      columns: ["deliverable_id"]
isOneToOne: false
      referencedRelation: "project_deliverables"
      referencedColumns: ["id"]
    }
                  ]
                },"change_orders": {
                  Row: {
                    "amount_delta": number,"approval_id": string | null,"change_no": number,"change_number": string,"created_at": string,"created_by": string | null,"decided_at": string | null,"decided_by": string | null,"description": string,"expected_cost_delta": number,"id": string,"project_id": string,"reject_reason": string | null,"state": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_delta": number,"approval_id"?: string | null,"change_no": number,"change_number"?: never,"created_at"?: string,"created_by"?: string | null,"decided_at"?: string | null,"decided_by"?: string | null,"description": string,"expected_cost_delta": number,"id"?: string,"project_id": string,"reject_reason"?: string | null,"state"?: string
                  }
                  Update: {
                    "amount_delta"?: number,"approval_id"?: string | null,"change_no"?: number,"change_number"?: never,"created_at"?: string,"created_by"?: string | null,"decided_at"?: string | null,"decided_by"?: string | null,"description"?: string,"expected_cost_delta"?: number,"id"?: string,"project_id"?: string,"reject_reason"?: string | null,"state"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "change_orders_approval_id_fkey"
      columns: ["approval_id"]
isOneToOne: true
      referencedRelation: "client_approvals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "change_orders_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "change_orders_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "change_orders_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "change_orders_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects_list"
      referencedColumns: ["id"]
    }
                  ]
                },"client_approvals": {
                  Row: {
                    "approved_at": string,"channel": string,"contact_name": string,"entity_id": string,"entity_type": string,"id": string,"logged_at": string,"logged_by": string,"note": string | null,"proof_file_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at": string,"channel": string,"contact_name": string,"entity_id": string,"entity_type": string,"id"?: string,"logged_at"?: string,"logged_by": string,"note"?: string | null,"proof_file_id"?: string | null
                  }
                  Update: {
                    "approved_at"?: string,"channel"?: string,"contact_name"?: string,"entity_id"?: string,"entity_type"?: string,"id"?: string,"logged_at"?: string,"logged_by"?: string,"note"?: string | null,"proof_file_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_approvals_logged_by_fkey"
      columns: ["logged_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"clients": {
                  Row: {
                    "address": string | null,"archive_reason": string | null,"archived_at": string | null,"archived_by": string | null,"category": string | null,"client_number": string,"contact_name": string | null,"contact_search": string | null,"created_at": string,"created_by": string | null,"email": string | null,"first_interaction_on": string | null,"id": string,"name": string,"name_search": string | null,"notes": string | null,"phone": string | null,"phone_alt": string | null,"phone_alt_normalized": string | null,"phone_normalized": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"archive_reason"?: string | null,"archived_at"?: string | null,"archived_by"?: string | null,"category"?: string | null,"client_number": string,"contact_name"?: string | null,"contact_search"?: never,"created_at"?: string,"created_by"?: string | null,"email"?: string | null,"first_interaction_on"?: string | null,"id"?: string,"name": string,"name_search"?: never,"notes"?: string | null,"phone"?: string | null,"phone_alt"?: string | null,"phone_alt_normalized"?: never,"phone_normalized"?: never,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"archive_reason"?: string | null,"archived_at"?: string | null,"archived_by"?: string | null,"category"?: string | null,"client_number"?: string,"contact_name"?: string | null,"contact_search"?: never,"created_at"?: string,"created_by"?: string | null,"email"?: string | null,"first_interaction_on"?: string | null,"id"?: string,"name"?: string,"name_search"?: never,"notes"?: string | null,"phone"?: string | null,"phone_alt"?: string | null,"phone_alt_normalized"?: never,"phone_normalized"?: never,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "clients_archived_by_fkey"
      columns: ["archived_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clients_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"company_profile": {
                  Row: {
                    "address": string | null,"bank_details": string | null,"email": string | null,"id": boolean,"logo_file_id": string | null,"name": string | null,"phone": string | null,"registration_no": string | null,"tax_no": string | null,"terms": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"bank_details"?: string | null,"email"?: string | null,"id"?: boolean,"logo_file_id"?: string | null,"name"?: string | null,"phone"?: string | null,"registration_no"?: string | null,"tax_no"?: string | null,"terms"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"bank_details"?: string | null,"email"?: string | null,"id"?: boolean,"logo_file_id"?: string | null,"name"?: string | null,"phone"?: string | null,"registration_no"?: string | null,"tax_no"?: string | null,"terms"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"division_rules": {
                  Row: {
                    "division": string,"min_charge": number | null,"min_margin_percent": number | null,"setup_charge": number | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "division": string,"min_charge"?: number | null,"min_margin_percent"?: number | null,"setup_charge"?: number | null,"updated_at"?: string
                  }
                  Update: {
                    "division"?: string,"min_charge"?: number | null,"min_margin_percent"?: number | null,"setup_charge"?: number | null,"updated_at"?: string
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
                },"job_template_cost_lines": {
                  Row: {
                    "description": string,"id": string,"item_id": string,"line_no": number,"price_date": string,"quantity": number,"unit_label": string | null,"unit_price": number
                  }
                  ComputedFields: never
                  Insert: {
                    "description": string,"id"?: string,"item_id": string,"line_no": number,"price_date": string,"quantity": number,"unit_label"?: string | null,"unit_price": number
                  }
                  Update: {
                    "description"?: string,"id"?: string,"item_id"?: string,"line_no"?: number,"price_date"?: string,"quantity"?: number,"unit_label"?: string | null,"unit_price"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_template_cost_lines_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "job_template_items"
      referencedColumns: ["id"]
    }
                  ]
                },"job_template_items": {
                  Row: {
                    "id": string,"item_no": number,"kind": string,"photo_labels": (string)[],"template_id": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"item_no": number,"kind": string,"photo_labels"?: (string)[],"template_id": string,"title": string
                  }
                  Update: {
                    "id"?: string,"item_no"?: number,"kind"?: string,"photo_labels"?: (string)[],"template_id"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_template_items_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "job_templates"
      referencedColumns: ["id"]
    }
                  ]
                },"job_templates": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"created_by": string | null,"description": string | null,"division": string | null,"id": string,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"division"?: string | null,"id"?: string,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"division"?: string | null,"id"?: string,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_templates_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_templates_division_fkey"
      columns: ["division"]
isOneToOne: false
      referencedRelation: "division_rules"
      referencedColumns: ["division"]
    }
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
      foreignKeyName: "journal_lines_client_fk"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_lines_client_fk"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients_list"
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
    },{
      foreignKeyName: "journal_lines_project_fk"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_lines_project_fk"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects_list"
      referencedColumns: ["id"]
    }
                  ]
                },"login_events": {
                  Row: {
                    "id": number,"logged_in_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: never,"logged_in_at"?: string,"user_id": string
                  }
                  Update: {
                    "id"?: never,"logged_in_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "login_events_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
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
                },"project_activity": {
                  Row: {
                    "actor_id": string | null,"change_order_id": string | null,"created_at": string,"event": string,"from_state": string | null,"id": number,"note": string | null,"project_id": string,"to_state": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"change_order_id"?: string | null,"created_at"?: string,"event": string,"from_state"?: string | null,"id"?: never,"note"?: string | null,"project_id": string,"to_state": string
                  }
                  Update: {
                    "actor_id"?: string | null,"change_order_id"?: string | null,"created_at"?: string,"event"?: string,"from_state"?: string | null,"id"?: never,"note"?: string | null,"project_id"?: string,"to_state"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_activity_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_activity_change_order_id_fkey"
      columns: ["change_order_id"]
isOneToOne: false
      referencedRelation: "change_orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_activity_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_activity_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects_list"
      referencedColumns: ["id"]
    }
                  ]
                },"project_contract_lines": {
                  Row: {
                    "billable_quantity": number,"description": string,"expected_cost": number,"height_m": number | null,"id": string,"is_setup_charge": boolean,"line_no": number,"line_total": number,"pricing_mode": string,"project_id": string,"quantity": number,"unit_label": string | null,"unit_price": number,"waste_percent": number,"width_m": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "billable_quantity": number,"description": string,"expected_cost": number,"height_m"?: number | null,"id"?: string,"is_setup_charge": boolean,"line_no": number,"line_total": number,"pricing_mode": string,"project_id": string,"quantity": number,"unit_label"?: string | null,"unit_price": number,"waste_percent": number,"width_m"?: number | null
                  }
                  Update: {
                    "billable_quantity"?: number,"description"?: string,"expected_cost"?: number,"height_m"?: number | null,"id"?: string,"is_setup_charge"?: boolean,"line_no"?: number,"line_total"?: number,"pricing_mode"?: string,"project_id"?: string,"quantity"?: number,"unit_label"?: string | null,"unit_price"?: number,"waste_percent"?: number,"width_m"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_contract_lines_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_contract_value"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_contract_lines_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_contracts"
      referencedColumns: ["project_id"]
    }
                  ]
                },"project_contracts": {
                  Row: {
                    "approval_id": string,"client_notes": string | null,"created_at": string,"created_by": string | null,"description": string | null,"discount_amount": number,"discount_fixed": number | null,"discount_percent": number | null,"expected_cost": number,"project_id": string,"quotation_id": string,"subtotal": number,"title": string,"total": number,"version_id": string,"version_no": number
                  }
                  ComputedFields: never
                  Insert: {
                    "approval_id": string,"client_notes"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"discount_amount": number,"discount_fixed"?: number | null,"discount_percent"?: number | null,"expected_cost": number,"project_id": string,"quotation_id": string,"subtotal": number,"title": string,"total": number,"version_id": string,"version_no": number
                  }
                  Update: {
                    "approval_id"?: string,"client_notes"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"discount_amount"?: number,"discount_fixed"?: number | null,"discount_percent"?: number | null,"expected_cost"?: number,"project_id"?: string,"quotation_id"?: string,"subtotal"?: number,"title"?: string,"total"?: number,"version_id"?: string,"version_no"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_contracts_approval_id_fkey"
      columns: ["approval_id"]
isOneToOne: false
      referencedRelation: "client_approvals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_contracts_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_contracts_project_id_fkey"
      columns: ["project_id"]
isOneToOne: true
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_contracts_project_id_fkey"
      columns: ["project_id"]
isOneToOne: true
      referencedRelation: "projects_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_contracts_quotation_id_version_id_fkey"
      columns: ["quotation_id","version_id"]
isOneToOne: false
      referencedRelation: "quotation_versions"
      referencedColumns: ["quotation_id","id"]
    }
                  ]
                },"project_deliverables": {
                  Row: {
                    "change_order_id": string | null,"contract_line_id": string | null,"created_at": string,"deliverable_no": number,"delivered_quantity": number,"description": string,"expected_cost": number,"id": string,"net_value": number,"project_id": string,"quantity": number,"source": string,"unit_label": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "change_order_id"?: string | null,"contract_line_id"?: string | null,"created_at"?: string,"deliverable_no": number,"delivered_quantity"?: number,"description": string,"expected_cost": number,"id"?: string,"net_value": number,"project_id": string,"quantity": number,"source": string,"unit_label"?: string | null
                  }
                  Update: {
                    "change_order_id"?: string | null,"contract_line_id"?: string | null,"created_at"?: string,"deliverable_no"?: number,"delivered_quantity"?: number,"description"?: string,"expected_cost"?: number,"id"?: string,"net_value"?: number,"project_id"?: string,"quantity"?: number,"source"?: string,"unit_label"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_deliverables_change_order_id_fkey"
      columns: ["change_order_id"]
isOneToOne: false
      referencedRelation: "change_orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_deliverables_contract_line_id_fkey"
      columns: ["contract_line_id"]
isOneToOne: true
      referencedRelation: "project_contract_lines"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_deliverables_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_deliverables_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects_list"
      referencedColumns: ["id"]
    }
                  ]
                },"projects": {
                  Row: {
                    "client_id": string,"client_requirements": string | null,"coordinator_id": string | null,"created_at": string,"created_by": string | null,"deadline": string | null,"description": string | null,"designer_id": string | null,"division": string,"execution_employee_id": string | null,"id": string,"lifecycle": string,"lifecycle_changed_at": string,"lifecycle_reason": string | null,"notes": string | null,"priority": string,"project_number": string,"quotation_id": string,"technical_specs": string | null,"title": string,"title_search": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"client_requirements"?: string | null,"coordinator_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"deadline"?: string | null,"description"?: string | null,"designer_id"?: string | null,"division": string,"execution_employee_id"?: string | null,"id"?: string,"lifecycle"?: string,"lifecycle_changed_at"?: string,"lifecycle_reason"?: string | null,"notes"?: string | null,"priority"?: string,"project_number": string,"quotation_id": string,"technical_specs"?: string | null,"title": string,"title_search"?: never,"updated_at"?: string
                  }
                  Update: {
                    "client_id"?: string,"client_requirements"?: string | null,"coordinator_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"deadline"?: string | null,"description"?: string | null,"designer_id"?: string | null,"division"?: string,"execution_employee_id"?: string | null,"id"?: string,"lifecycle"?: string,"lifecycle_changed_at"?: string,"lifecycle_reason"?: string | null,"notes"?: string | null,"priority"?: string,"project_number"?: string,"quotation_id"?: string,"technical_specs"?: string | null,"title"?: string,"title_search"?: never,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "projects_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_coordinator_id_fkey"
      columns: ["coordinator_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_designer_id_fkey"
      columns: ["designer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_division_fkey"
      columns: ["division"]
isOneToOne: false
      referencedRelation: "division_rules"
      referencedColumns: ["division"]
    },{
      foreignKeyName: "projects_execution_employee_id_fkey"
      columns: ["execution_employee_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_quotation_id_fkey"
      columns: ["quotation_id"]
isOneToOne: true
      referencedRelation: "quotations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_quotation_id_fkey"
      columns: ["quotation_id"]
isOneToOne: true
      referencedRelation: "quotations_list"
      referencedColumns: ["id"]
    }
                  ]
                },"quotation_lines": {
                  Row: {
                    "billable_quantity": number,"description": string,"expected_cost": number,"height_m": number | null,"id": string,"is_setup_charge": boolean,"line_no": number,"line_total": number,"pricing_mode": string,"quantity": number,"unit_label": string | null,"unit_price": number,"version_id": string,"waste_percent": number,"width_m": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "billable_quantity"?: never,"description": string,"expected_cost": number,"height_m"?: number | null,"id"?: string,"is_setup_charge"?: boolean,"line_no": number,"line_total"?: never,"pricing_mode": string,"quantity": number,"unit_label"?: string | null,"unit_price": number,"version_id": string,"waste_percent"?: number,"width_m"?: number | null
                  }
                  Update: {
                    "billable_quantity"?: never,"description"?: string,"expected_cost"?: number,"height_m"?: number | null,"id"?: string,"is_setup_charge"?: boolean,"line_no"?: number,"line_total"?: never,"pricing_mode"?: string,"quantity"?: number,"unit_label"?: string | null,"unit_price"?: number,"version_id"?: string,"waste_percent"?: number,"width_m"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "quotation_lines_version_id_fkey"
      columns: ["version_id"]
isOneToOne: false
      referencedRelation: "quotation_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quotation_lines_version_id_fkey"
      columns: ["version_id"]
isOneToOne: false
      referencedRelation: "quotations_list"
      referencedColumns: ["version_id"]
    }
                  ]
                },"quotation_status_history": {
                  Row: {
                    "actor_id": string | null,"created_at": string,"from_state": string | null,"id": number,"note": string | null,"quotation_id": string,"to_state": string,"version_no": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"created_at"?: string,"from_state"?: string | null,"id"?: never,"note"?: string | null,"quotation_id": string,"to_state": string,"version_no"?: number | null
                  }
                  Update: {
                    "actor_id"?: string | null,"created_at"?: string,"from_state"?: string | null,"id"?: never,"note"?: string | null,"quotation_id"?: string,"to_state"?: string,"version_no"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "quotation_status_history_quotation_id_fkey"
      columns: ["quotation_id"]
isOneToOne: false
      referencedRelation: "quotations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quotation_status_history_quotation_id_fkey"
      columns: ["quotation_id"]
isOneToOne: false
      referencedRelation: "quotations_list"
      referencedColumns: ["id"]
    }
                  ]
                },"quotation_versions": {
                  Row: {
                    "client_notes": string | null,"created_at": string,"created_by": string | null,"description": string | null,"discount_amount": number,"discount_fixed": number | null,"discount_percent": number | null,"expected_cost": number,"expected_margin": number,"frozen_at": string | null,"frozen_by": string | null,"id": string,"internal_notes": string | null,"quotation_id": string,"subtotal": number,"title": string,"total": number,"updated_at": string,"valid_until": string | null,"version_no": number,"warning_reason": string | null,"warnings": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "client_notes"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"discount_amount"?: never,"discount_fixed"?: number | null,"discount_percent"?: number | null,"expected_cost"?: number,"expected_margin"?: never,"frozen_at"?: string | null,"frozen_by"?: string | null,"id"?: string,"internal_notes"?: string | null,"quotation_id": string,"subtotal"?: number,"title": string,"total"?: never,"updated_at"?: string,"valid_until"?: string | null,"version_no": number,"warning_reason"?: string | null,"warnings"?: (string)[]
                  }
                  Update: {
                    "client_notes"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"discount_amount"?: never,"discount_fixed"?: number | null,"discount_percent"?: number | null,"expected_cost"?: number,"expected_margin"?: never,"frozen_at"?: string | null,"frozen_by"?: string | null,"id"?: string,"internal_notes"?: string | null,"quotation_id"?: string,"subtotal"?: number,"title"?: string,"total"?: never,"updated_at"?: string,"valid_until"?: string | null,"version_no"?: number,"warning_reason"?: string | null,"warnings"?: (string)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "quotation_versions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quotation_versions_frozen_by_fkey"
      columns: ["frozen_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quotation_versions_quotation_id_fkey"
      columns: ["quotation_id"]
isOneToOne: false
      referencedRelation: "quotations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quotation_versions_quotation_id_fkey"
      columns: ["quotation_id"]
isOneToOne: false
      referencedRelation: "quotations_list"
      referencedColumns: ["id"]
    }
                  ]
                },"quotations": {
                  Row: {
                    "accepted_version_id": string | null,"assigned_to": string | null,"client_id": string,"created_at": string,"created_by": string | null,"designer_id": string | null,"division": string,"id": string,"quotation_number": string,"request_date": string,"state": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_version_id"?: string | null,"assigned_to"?: string | null,"client_id": string,"created_at"?: string,"created_by"?: string | null,"designer_id"?: string | null,"division": string,"id"?: string,"quotation_number": string,"request_date"?: string,"state"?: string,"updated_at"?: string
                  }
                  Update: {
                    "accepted_version_id"?: string | null,"assigned_to"?: string | null,"client_id"?: string,"created_at"?: string,"created_by"?: string | null,"designer_id"?: string | null,"division"?: string,"id"?: string,"quotation_number"?: string,"request_date"?: string,"state"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "quotations_accepted_version_fk"
      columns: ["id","accepted_version_id"]
isOneToOne: false
      referencedRelation: "quotation_versions"
      referencedColumns: ["quotation_id","id"]
    },{
      foreignKeyName: "quotations_assigned_to_fkey"
      columns: ["assigned_to"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quotations_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quotations_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quotations_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quotations_designer_id_fkey"
      columns: ["designer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quotations_division_fkey"
      columns: ["division"]
isOneToOne: false
      referencedRelation: "division_rules"
      referencedColumns: ["division"]
    }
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
            "activity_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"actor_name": string | null,"changes": NonNullable<Json>,"created_at": string,"entity": string,"entity_id": string | null,"id": number,"reason": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"clients_list": {
                  Row: {
                    "accepted_quotation_count": number,"address": string | null,"archive_reason": string | null,"archived_at": string | null,"category": string | null,"client_number": string,"contact_name": string | null,"contact_search": string | null,"created_at": string,"email": string | null,"first_interaction_on": string | null,"id": string,"last_activity_at": string | null,"name": string,"name_search": string | null,"notes": string | null,"open_quotation_count": number,"phone": string | null,"phone_alt": string | null,"phone_alt_normalized": string | null,"phone_normalized": string | null,"quotation_count": number,"rejected_quotation_count": number,"updated_at": string
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"project_contract_value": {
                  Row: {
                    "approved_total": number,"current_value": number | null,"original_value": number,"pending_total": number,"project_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "project_contracts_project_id_fkey"
      columns: ["project_id"]
isOneToOne: true
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_contracts_project_id_fkey"
      columns: ["project_id"]
isOneToOne: true
      referencedRelation: "projects_list"
      referencedColumns: ["id"]
    }
                  ]
                },"projects_list": {
                  Row: {
                    "client_id": string,"client_name": string,"client_name_search": string | null,"client_number": string,"coordinator_id": string | null,"coordinator_name": string | null,"created_at": string,"current_value": number | null,"deadline": string | null,"designer_id": string | null,"designer_name": string | null,"division": string,"execution_employee_id": string | null,"execution_employee_name": string | null,"id": string,"is_overdue": boolean,"lifecycle": string,"priority": string,"project_number": string,"quotation_id": string,"quotation_number": string,"title": string,"title_search": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "projects_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_coordinator_id_fkey"
      columns: ["coordinator_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_designer_id_fkey"
      columns: ["designer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_division_fkey"
      columns: ["division"]
isOneToOne: false
      referencedRelation: "division_rules"
      referencedColumns: ["division"]
    },{
      foreignKeyName: "projects_execution_employee_id_fkey"
      columns: ["execution_employee_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_quotation_id_fkey"
      columns: ["quotation_id"]
isOneToOne: true
      referencedRelation: "quotations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_quotation_id_fkey"
      columns: ["quotation_id"]
isOneToOne: true
      referencedRelation: "quotations_list"
      referencedColumns: ["id"]
    }
                  ]
                },"quotations_list": {
                  Row: {
                    "accepted_version_id": string | null,"assigned_to": string | null,"assigned_to_name": string | null,"client_id": string,"client_name": string,"client_name_search": string | null,"client_number": string,"created_at": string,"designer_id": string | null,"designer_name": string | null,"discount_amount": number,"division": string,"expected_cost": number,"expected_margin": number,"has_missing_cost": boolean | null,"id": string,"margin_percent": number | null,"quotation_number": string,"request_date": string,"sent_at": string | null,"state": string,"subtotal": number,"title": string,"total": number,"updated_at": string,"valid_until": string | null,"validity_passed": boolean,"version_id": string,"version_no": number
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "quotations_accepted_version_fk"
      columns: ["id","accepted_version_id"]
isOneToOne: false
      referencedRelation: "quotation_versions"
      referencedColumns: ["quotation_id","id"]
    },{
      foreignKeyName: "quotations_assigned_to_fkey"
      columns: ["assigned_to"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quotations_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quotations_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quotations_designer_id_fkey"
      columns: ["designer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quotations_division_fkey"
      columns: ["division"]
isOneToOne: false
      referencedRelation: "division_rules"
      referencedColumns: ["division"]
    }
                  ]
                },"trial_balance": {
                  Row: {
                    "account_type": string,"balance": number | null,"code": string,"name": string,"normal_side": string,"total_credit": number,"total_debit": number
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "accept_quotation":
{ Args: { "p_approved_at"?: string,"p_channel": string,"p_contact_name": string,"p_note"?: string,"p_quotation_id": string }; Returns: string
                           },
"add_partner_share_version":
{ Args: { "p_effective_from": string,"p_partner_id": string,"p_shares": number }; Returns: string
                           },
"approve_change_order":
{ Args: { "p_approved_at"?: string,"p_channel": string,"p_contact_name": string,"p_id": string,"p_note"?: string }; Returns: string
                           },
"archive_client":
{ Args: { "p_client_id": string,"p_reason": string }; Returns: undefined
                           },
"archive_job_template":
{ Args: { "p_archived"?: boolean,"p_template_id": string }; Returns: undefined
                           },
"close_period":
{ Args: { "p_month": string }; Returns: undefined
                           },
"convert_quotation_to_project":
{ Args: { "p_quotation_id": string }; Returns: string
                           },
"create_change_order":
{ Args: { "p_description": string,"p_lines": Json,"p_project_id": string }; Returns: string
                           },
"create_client":
{ Args: { "p_address"?: string,"p_category"?: string,"p_contact_name"?: string,"p_email"?: string,"p_first_interaction_on"?: string,"p_name": string,"p_notes"?: string,"p_phone"?: string,"p_phone_alt"?: string }; Returns: string
                           },
"create_job_template":
{ Args: { "p_description"?: string,"p_division"?: string,"p_items": Json,"p_name": string }; Returns: string
                           },
"create_quotation":
{ Args: { "p_client_id": string,"p_division": string,"p_title": string }; Returns: string
                           },
"create_quotation_version":
{ Args: { "p_quotation_id": string }; Returns: string
                           },
"expire_quotation":
{ Args: { "p_quotation_id": string }; Returns: undefined
                           },
"get_my_session":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"global_search":
{ Args: { "p_limit"?: number,"p_query": string }; Returns: {
              "id": string,"is_archived": boolean,"kind": string,"label": string,"rank": number,"sublabel": string
            }[]
                           },
"has_capability":
{ Args: { "p_capability": string }; Returns: boolean
                           },
"is_active_user":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"normalize_arabic":
{ Args: { "p_text": string }; Returns: string
                           },
"normalize_phone":
{ Args: { "p_text": string }; Returns: string
                           },
"quotation_warnings":
{ Args: { "p_version_id": string }; Returns: (string)[]
                           },
"record_login":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"reject_change_order":
{ Args: { "p_id": string,"p_reason": string }; Returns: undefined
                           },
"reject_quotation":
{ Args: { "p_quotation_id": string,"p_reason": string }; Returns: undefined
                           },
"reopen_period":
{ Args: { "p_month": string,"p_reason": string }; Returns: undefined
                           },
"request_revision":
{ Args: { "p_note": string,"p_quotation_id": string }; Returns: undefined
                           },
"reverse_journal_entry":
{ Args: { "p_entry_id": string,"p_reason": string,"p_request_id": string }; Returns: string
                           },
"save_quotation_draft":
{ Args: { "p_assigned_to"?: string,"p_client_id": string,"p_client_notes"?: string,"p_description"?: string,"p_designer_id"?: string,"p_discount_fixed"?: number,"p_discount_percent"?: number,"p_division": string,"p_expected_updated_at": string,"p_internal_notes"?: string,"p_lines": Json,"p_quotation_id": string,"p_request_date": string,"p_title": string,"p_valid_until"?: string }; Returns: undefined
                           },
"search_clients":
{ Args: { "p_query"?: string }; Returns: {
              "accepted_quotation_count": number,
"address": string | null,
"archive_reason": string | null,
"archived_at": string | null,
"category": string | null,
"client_number": string,
"contact_name": string | null,
"contact_search": string | null,
"created_at": string,
"email": string | null,
"first_interaction_on": string | null,
"id": string,
"last_activity_at": string | null,
"name": string,
"name_search": string | null,
"notes": string | null,
"open_quotation_count": number,
"phone": string | null,
"phone_alt": string | null,
"phone_alt_normalized": string | null,
"phone_normalized": string | null,
"quotation_count": number,
"rejected_quotation_count": number,
"updated_at": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "clients_list"
        isOneToOne: false
        isSetofReturn: true
      } },
"search_quotations":
{ Args: { "p_query"?: string }; Returns: {
              "accepted_version_id": string | null,
"assigned_to": string | null,
"assigned_to_name": string | null,
"client_id": string,
"client_name": string,
"client_name_search": string | null,
"client_number": string,
"created_at": string,
"designer_id": string | null,
"designer_name": string | null,
"discount_amount": number,
"division": string,
"expected_cost": number,
"expected_margin": number,
"has_missing_cost": boolean | null,
"id": string,
"margin_percent": number | null,
"quotation_number": string,
"request_date": string,
"sent_at": string | null,
"state": string,
"subtotal": number,
"title": string,
"total": number,
"updated_at": string,
"valid_until": string | null,
"validity_passed": boolean,
"version_id": string,
"version_no": number
            }[]
                          SetofOptions: {
        from: "*"
        to: "quotations_list"
        isOneToOne: false
        isSetofReturn: true
      } },
"send_quotation":
{ Args: { "p_quotation_id": string,"p_warning_reason"?: string }; Returns: undefined
                           },
"set_company_profile":
{ Args: { "p_address"?: string,"p_bank_details"?: string,"p_email"?: string,"p_logo_file_id"?: string,"p_name"?: string,"p_phone"?: string,"p_registration_no"?: string,"p_tax_no"?: string,"p_terms"?: string }; Returns: undefined
                           },
"set_division_rules":
{ Args: { "p_division": string,"p_min_charge"?: number,"p_min_margin_percent"?: number,"p_setup_charge"?: number }; Returns: undefined
                           },
"set_project_lifecycle":
{ Args: { "p_project_id": string,"p_reason"?: string,"p_to": string }; Returns: undefined
                           },
"set_quotation_state":
{ Args: { "p_quotation_id": string,"p_state": string }; Returns: undefined
                           },
"set_setting":
{ Args: { "p_key": string,"p_value": Json }; Returns: undefined
                           },
"split_by_shares":
{ Args: { "p_shares": (number)[],"p_total": number }; Returns: (number)[]
                           },
"unarchive_client":
{ Args: { "p_client_id": string }; Returns: undefined
                           },
"update_client":
{ Args: { "p_address"?: string,"p_category"?: string,"p_client_id": string,"p_contact_name"?: string,"p_email"?: string,"p_first_interaction_on"?: string,"p_name": string,"p_notes"?: string,"p_phone"?: string,"p_phone_alt"?: string }; Returns: undefined
                           },
"update_job_template":
{ Args: { "p_description"?: string,"p_division"?: string,"p_items": Json,"p_name": string,"p_template_id": string }; Returns: undefined
                           },
"update_project":
{ Args: { "p_client_requirements"?: string,"p_coordinator_id"?: string,"p_deadline"?: string,"p_description"?: string,"p_designer_id"?: string,"p_execution_employee_id"?: string,"p_notes"?: string,"p_priority"?: string,"p_project_id": string,"p_technical_specs"?: string,"p_title": string }; Returns: undefined
                           },
"upsert_cash_account":
{ Args: { "p_id": string,"p_is_active": boolean,"p_name": string }; Returns: string
                           },
"upsert_expense_category":
{ Args: { "p_id": string,"p_is_active": boolean,"p_name": string }; Returns: string
                           },
"upsert_partner":
{ Args: { "p_id": string,"p_is_active": boolean,"p_name": string,"p_notes": string,"p_sort_order": number }; Returns: string
                           },
"withdraw_quotation":
{ Args: { "p_quotation_id": string,"p_reason": string }; Returns: undefined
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

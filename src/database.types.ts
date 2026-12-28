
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
                },"asset_depreciation": {
                  Row: {
                    "amount": number,"asset_id": string,"id": string,"period_month": string,"reversed": boolean,"run_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"asset_id": string,"id"?: string,"period_month": string,"reversed"?: boolean,"run_id": string
                  }
                  Update: {
                    "amount"?: number,"asset_id"?: string,"id"?: string,"period_month"?: string,"reversed"?: boolean,"run_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "asset_depreciation_asset_id_fkey"
      columns: ["asset_id"]
isOneToOne: false
      referencedRelation: "fixed_asset_register"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asset_depreciation_asset_id_fkey"
      columns: ["asset_id"]
isOneToOne: false
      referencedRelation: "fixed_assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asset_depreciation_run_id_fkey"
      columns: ["run_id"]
isOneToOne: false
      referencedRelation: "depreciation_runs"
      referencedColumns: ["id"]
    }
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
                },"backup_runs": {
                  Row: {
                    "finished_at": string,"id": string,"manifest_sha256": string | null,"note": string | null,"ok": boolean,"size_bytes": number | null,"started_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "finished_at"?: string,"id"?: string,"manifest_sha256"?: string | null,"note"?: string | null,"ok": boolean,"size_bytes"?: number | null,"started_at": string
                  }
                  Update: {
                    "finished_at"?: string,"id"?: string,"manifest_sha256"?: string | null,"note"?: string | null,"ok"?: boolean,"size_bytes"?: number | null,"started_at"?: string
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
      referencedRelation: "deliverable_quality"
      referencedColumns: ["deliverable_id"]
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
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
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
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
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
      referencedRelation: "project_accounting"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "change_orders_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_finance_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "change_orders_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_open_balances"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "change_orders_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_production_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "change_orders_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_profitability"
      referencedColumns: ["project_id"]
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
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "client_approvals_logged_by_fkey"
      columns: ["logged_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_approvals_proof_file_fk"
      columns: ["proof_file_id"]
isOneToOne: false
      referencedRelation: "files"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_approvals_proof_file_fk"
      columns: ["proof_file_id"]
isOneToOne: false
      referencedRelation: "qc_photos_list"
      referencedColumns: ["thumbnail_file_id"]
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
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "clients_archived_by_fkey"
      columns: ["archived_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clients_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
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
                    {
      foreignKeyName: "company_profile_logo_file_fk"
      columns: ["logo_file_id"]
isOneToOne: false
      referencedRelation: "files"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "company_profile_logo_file_fk"
      columns: ["logo_file_id"]
isOneToOne: false
      referencedRelation: "qc_photos_list"
      referencedColumns: ["thumbnail_file_id"]
    }
                  ]
                },"contractor_agreements": {
                  Row: {
                    "agreed_price": number,"agreement_number": string,"cancel_reason": string | null,"contractor_id": string,"created_at": string,"created_by": string | null,"id": string,"is_opening": boolean,"project_id": string | null,"retention_percent": number,"scope": string,"state": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agreed_price": number,"agreement_number": string,"cancel_reason"?: string | null,"contractor_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_opening"?: boolean,"project_id"?: string | null,"retention_percent"?: number,"scope": string,"state"?: string
                  }
                  Update: {
                    "agreed_price"?: number,"agreement_number"?: string,"cancel_reason"?: string | null,"contractor_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_opening"?: boolean,"project_id"?: string | null,"retention_percent"?: number,"scope"?: string,"state"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "contractor_agreements_contractor_id_fkey"
      columns: ["contractor_id"]
isOneToOne: false
      referencedRelation: "contractor_balances"
      referencedColumns: ["contractor_id"]
    },{
      foreignKeyName: "contractor_agreements_contractor_id_fkey"
      columns: ["contractor_id"]
isOneToOne: false
      referencedRelation: "contractors"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contractor_agreements_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "contractor_agreements_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contractor_agreements_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_accounting"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "contractor_agreements_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_finance_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "contractor_agreements_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_open_balances"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "contractor_agreements_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_production_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "contractor_agreements_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_profitability"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "contractor_agreements_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contractor_agreements_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects_list"
      referencedColumns: ["id"]
    }
                  ]
                },"contractors": {
                  Row: {
                    "contractor_number": string,"created_at": string,"created_by": string | null,"id": string,"is_active": boolean,"name": string,"name_search": string | null,"notes": string | null,"phone": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "contractor_number": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"name": string,"name_search"?: never,"notes"?: string | null,"phone"?: string | null
                  }
                  Update: {
                    "contractor_number"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string,"name_search"?: never,"notes"?: string | null,"phone"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "contractors_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "contractors_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"depreciation_runs": {
                  Row: {
                    "created_at": string,"entry_id": string,"id": string,"period_month": string,"request_id": string,"reversed": boolean,"total": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"entry_id": string,"id"?: string,"period_month": string,"request_id": string,"reversed"?: boolean,"total": number
                  }
                  Update: {
                    "created_at"?: string,"entry_id"?: string,"id"?: string,"period_month"?: string,"request_id"?: string,"reversed"?: boolean,"total"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "depreciation_runs_entry_id_fkey"
      columns: ["entry_id"]
isOneToOne: false
      referencedRelation: "journal_entries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "depreciation_runs_entry_id_fkey"
      columns: ["entry_id"]
isOneToOne: false
      referencedRelation: "party_statement"
      referencedColumns: ["entry_id"]
    },{
      foreignKeyName: "depreciation_runs_entry_id_fkey"
      columns: ["entry_id"]
isOneToOne: false
      referencedRelation: "profit_lines"
      referencedColumns: ["entry_id"]
    }
                  ]
                },"design_versions": {
                  Row: {
                    "answer_note": string | null,"answered_at": string | null,"approval_id": string | null,"checksum": string | null,"client_answer": string | null,"created_at": string,"created_by": string | null,"external_link": string | null,"id": string,"note": string | null,"preview_file_id": string | null,"sent_at": string | null,"sent_by": string | null,"version_no": number,"work_item_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answer_note"?: string | null,"answered_at"?: string | null,"approval_id"?: string | null,"checksum"?: string | null,"client_answer"?: string | null,"created_at"?: string,"created_by"?: string | null,"external_link"?: string | null,"id"?: string,"note"?: string | null,"preview_file_id"?: string | null,"sent_at"?: string | null,"sent_by"?: string | null,"version_no": number,"work_item_id": string
                  }
                  Update: {
                    "answer_note"?: string | null,"answered_at"?: string | null,"approval_id"?: string | null,"checksum"?: string | null,"client_answer"?: string | null,"created_at"?: string,"created_by"?: string | null,"external_link"?: string | null,"id"?: string,"note"?: string | null,"preview_file_id"?: string | null,"sent_at"?: string | null,"sent_by"?: string | null,"version_no"?: number,"work_item_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "design_versions_approval_id_fkey"
      columns: ["approval_id"]
isOneToOne: true
      referencedRelation: "client_approvals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "design_versions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "design_versions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "design_versions_preview_file_id_fkey"
      columns: ["preview_file_id"]
isOneToOne: false
      referencedRelation: "files"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "design_versions_preview_file_id_fkey"
      columns: ["preview_file_id"]
isOneToOne: false
      referencedRelation: "qc_photos_list"
      referencedColumns: ["thumbnail_file_id"]
    },{
      foreignKeyName: "design_versions_sent_by_fkey"
      columns: ["sent_by"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "design_versions_sent_by_fkey"
      columns: ["sent_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "design_versions_work_item_id_fkey"
      columns: ["work_item_id"]
isOneToOne: false
      referencedRelation: "my_work_today"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "design_versions_work_item_id_fkey"
      columns: ["work_item_id"]
isOneToOne: false
      referencedRelation: "work_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "design_versions_work_item_id_fkey"
      columns: ["work_item_id"]
isOneToOne: false
      referencedRelation: "work_items_list"
      referencedColumns: ["id"]
    }
                  ]
                },"distribution_shares": {
                  Row: {
                    "amount": number,"distribution_id": string,"id": string,"partner_id": string,"share_version_id": string,"shares": number,"total_shares": number
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"distribution_id": string,"id"?: string,"partner_id": string,"share_version_id": string,"shares": number,"total_shares": number
                  }
                  Update: {
                    "amount"?: number,"distribution_id"?: string,"id"?: string,"partner_id"?: string,"share_version_id"?: string,"shares"?: number,"total_shares"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "distribution_shares_distribution_id_fkey"
      columns: ["distribution_id"]
isOneToOne: false
      referencedRelation: "distributions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "distribution_shares_partner_id_fkey"
      columns: ["partner_id"]
isOneToOne: false
      referencedRelation: "partner_figures"
      referencedColumns: ["partner_id"]
    },{
      foreignKeyName: "distribution_shares_partner_id_fkey"
      columns: ["partner_id"]
isOneToOne: false
      referencedRelation: "partners"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "distribution_shares_share_version_id_fkey"
      columns: ["share_version_id"]
isOneToOne: false
      referencedRelation: "partner_share_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"distributions": {
                  Row: {
                    "created_at": string,"created_by": string | null,"distributable": number,"distribution_number": string,"entry_id": string | null,"id": string,"net_profit": number,"period_month": string,"request_id": string,"retention_amount": number,"retention_percent": number,"reversal_entry_id": string | null,"reversal_reason": string | null,"state": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"distributable": number,"distribution_number": string,"entry_id"?: string | null,"id"?: string,"net_profit": number,"period_month": string,"request_id": string,"retention_amount": number,"retention_percent": number,"reversal_entry_id"?: string | null,"reversal_reason"?: string | null,"state"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"distributable"?: number,"distribution_number"?: string,"entry_id"?: string | null,"id"?: string,"net_profit"?: number,"period_month"?: string,"request_id"?: string,"retention_amount"?: number,"retention_percent"?: number,"reversal_entry_id"?: string | null,"reversal_reason"?: string | null,"state"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "distributions_entry_id_fkey"
      columns: ["entry_id"]
isOneToOne: false
      referencedRelation: "journal_entries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "distributions_entry_id_fkey"
      columns: ["entry_id"]
isOneToOne: false
      referencedRelation: "party_statement"
      referencedColumns: ["entry_id"]
    },{
      foreignKeyName: "distributions_entry_id_fkey"
      columns: ["entry_id"]
isOneToOne: false
      referencedRelation: "profit_lines"
      referencedColumns: ["entry_id"]
    },{
      foreignKeyName: "distributions_reversal_entry_id_fkey"
      columns: ["reversal_entry_id"]
isOneToOne: false
      referencedRelation: "journal_entries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "distributions_reversal_entry_id_fkey"
      columns: ["reversal_entry_id"]
isOneToOne: false
      referencedRelation: "party_statement"
      referencedColumns: ["entry_id"]
    },{
      foreignKeyName: "distributions_reversal_entry_id_fkey"
      columns: ["reversal_entry_id"]
isOneToOne: false
      referencedRelation: "profit_lines"
      referencedColumns: ["entry_id"]
    }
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
                },"files": {
                  Row: {
                    "archive_reason": string | null,"archived_at": string | null,"confirmed_at": string | null,"created_at": string,"id": string,"kind": string,"mime": string,"name": string | null,"parent_file_id": string | null,"sha256": string | null,"size_bytes": number,"state": string,"storage_path": string,"uploaded_by": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archive_reason"?: string | null,"archived_at"?: string | null,"confirmed_at"?: string | null,"created_at"?: string,"id"?: string,"kind": string,"mime": string,"name"?: string | null,"parent_file_id"?: string | null,"sha256"?: string | null,"size_bytes": number,"state"?: string,"storage_path": string,"uploaded_by"?: string
                  }
                  Update: {
                    "archive_reason"?: string | null,"archived_at"?: string | null,"confirmed_at"?: string | null,"created_at"?: string,"id"?: string,"kind"?: string,"mime"?: string,"name"?: string | null,"parent_file_id"?: string | null,"sha256"?: string | null,"size_bytes"?: number,"state"?: string,"storage_path"?: string,"uploaded_by"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "files_parent_file_id_fkey"
      columns: ["parent_file_id"]
isOneToOne: false
      referencedRelation: "files"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "files_parent_file_id_fkey"
      columns: ["parent_file_id"]
isOneToOne: false
      referencedRelation: "qc_photos_list"
      referencedColumns: ["thumbnail_file_id"]
    },{
      foreignKeyName: "files_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "files_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"fixed_assets": {
                  Row: {
                    "acquired_on": string,"asset_number": string,"cost": number,"created_at": string,"first_depreciation_month": string | null,"id": string,"name": string,"notes": string | null,"salvage_value": number,"state": string,"useful_life_months": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "acquired_on": string,"asset_number": string,"cost": number,"created_at"?: string,"first_depreciation_month"?: string | null,"id"?: string,"name": string,"notes"?: string | null,"salvage_value"?: number,"state"?: string,"useful_life_months"?: number | null
                  }
                  Update: {
                    "acquired_on"?: string,"asset_number"?: string,"cost"?: number,"created_at"?: string,"first_depreciation_month"?: string | null,"id"?: string,"name"?: string,"notes"?: string | null,"salvage_value"?: number,"state"?: string,"useful_life_months"?: number | null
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
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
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
    },{
      foreignKeyName: "journal_entries_reverses_entry_id_fkey"
      columns: ["reverses_entry_id"]
isOneToOne: true
      referencedRelation: "party_statement"
      referencedColumns: ["entry_id"]
    },{
      foreignKeyName: "journal_entries_reverses_entry_id_fkey"
      columns: ["reverses_entry_id"]
isOneToOne: true
      referencedRelation: "profit_lines"
      referencedColumns: ["entry_id"]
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
      referencedRelation: "cash_account_balances"
      referencedColumns: ["cash_account_id"]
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
      foreignKeyName: "journal_lines_contractor_fk"
      columns: ["contractor_id"]
isOneToOne: false
      referencedRelation: "contractor_balances"
      referencedColumns: ["contractor_id"]
    },{
      foreignKeyName: "journal_lines_contractor_fk"
      columns: ["contractor_id"]
isOneToOne: false
      referencedRelation: "contractors"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_lines_employee_fk"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "journal_lines_employee_fk"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_lines_entry_id_fkey"
      columns: ["entry_id"]
isOneToOne: false
      referencedRelation: "journal_entries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_lines_entry_id_fkey"
      columns: ["entry_id"]
isOneToOne: false
      referencedRelation: "party_statement"
      referencedColumns: ["entry_id"]
    },{
      foreignKeyName: "journal_lines_entry_id_fkey"
      columns: ["entry_id"]
isOneToOne: false
      referencedRelation: "profit_lines"
      referencedColumns: ["entry_id"]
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
      referencedRelation: "partner_figures"
      referencedColumns: ["partner_id"]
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
      referencedRelation: "project_accounting"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "journal_lines_project_fk"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_finance_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "journal_lines_project_fk"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_open_balances"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "journal_lines_project_fk"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_production_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "journal_lines_project_fk"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_profitability"
      referencedColumns: ["project_id"]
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
    },{
      foreignKeyName: "journal_lines_supplier_fk"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "supplier_balances"
      referencedColumns: ["supplier_id"]
    },{
      foreignKeyName: "journal_lines_supplier_fk"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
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
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "login_events_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"material_units": {
                  Row: {
                    "created_at": string,"factor": number,"id": string,"material_id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"factor": number,"id"?: string,"material_id": string,"name": string
                  }
                  Update: {
                    "created_at"?: string,"factor"?: number,"id"?: string,"material_id"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "material_units_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "material_stock"
      referencedColumns: ["material_id"]
    },{
      foreignKeyName: "material_units_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materials"
      referencedColumns: ["id"]
    }
                  ]
                },"materials": {
                  Row: {
                    "base_unit": string,"created_at": string,"created_by": string | null,"id": string,"is_active": boolean,"location": string | null,"material_number": string,"min_level": number,"name": string,"name_search": string | null,"notes": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "base_unit": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"location"?: string | null,"material_number": string,"min_level"?: number,"name": string,"name_search"?: never,"notes"?: string | null
                  }
                  Update: {
                    "base_unit"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"location"?: string | null,"material_number"?: string,"min_level"?: number,"name"?: string,"name_search"?: never,"notes"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "materials_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "materials_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"money_document_lines": {
                  Row: {
                    "amount": number,"description": string | null,"document_id": string,"expense_category_id": string | null,"id": string,"kind": string,"line_no": number,"material_id": string | null,"project_id": string | null,"quantity": number | null,"unit_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"description"?: string | null,"document_id": string,"expense_category_id"?: string | null,"id"?: string,"kind": string,"line_no": number,"material_id"?: string | null,"project_id"?: string | null,"quantity"?: number | null,"unit_id"?: string | null
                  }
                  Update: {
                    "amount"?: number,"description"?: string | null,"document_id"?: string,"expense_category_id"?: string | null,"id"?: string,"kind"?: string,"line_no"?: number,"material_id"?: string | null,"project_id"?: string | null,"quantity"?: number | null,"unit_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "money_document_lines_document_id_fkey"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "cheques"
      referencedColumns: ["document_id"]
    },{
      foreignKeyName: "money_document_lines_document_id_fkey"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "money_documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "money_document_lines_expense_category_id_fkey"
      columns: ["expense_category_id"]
isOneToOne: false
      referencedRelation: "expense_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "money_document_lines_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "material_stock"
      referencedColumns: ["material_id"]
    },{
      foreignKeyName: "money_document_lines_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materials"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "money_document_lines_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_accounting"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "money_document_lines_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_finance_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "money_document_lines_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_open_balances"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "money_document_lines_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_production_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "money_document_lines_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_profitability"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "money_document_lines_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "money_document_lines_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "money_document_lines_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "material_units"
      referencedColumns: ["id"]
    }
                  ]
                },"money_documents": {
                  Row: {
                    "agreement_id": string | null,"amount": number,"cash_account_id": string | null,"cheque_bank": string | null,"cheque_cash_account_id": string | null,"cheque_cleared_on": string | null,"cheque_state": string | null,"cheque_warning_reason": string | null,"client_id": string | null,"contractor_id": string | null,"created_at": string,"created_by": string | null,"deduction_amount": number,"deduction_reason": string | null,"description": string | null,"doc_number": string,"doc_type": string,"document_date": string,"due_date": string | null,"employee_id": string | null,"id": string,"method": string | null,"override_reason": string | null,"partner_id": string | null,"reference": string | null,"request_id": string,"retention_amount": number,"reversal_reason": string | null,"reversed_at": string | null,"reversed_by": string | null,"state": string,"supplier_id": string | null,"to_cash_account_id": string | null,"warning_reason": string | null,"warnings": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "agreement_id"?: string | null,"amount": number,"cash_account_id"?: string | null,"cheque_bank"?: string | null,"cheque_cash_account_id"?: string | null,"cheque_cleared_on"?: string | null,"cheque_state"?: string | null,"cheque_warning_reason"?: string | null,"client_id"?: string | null,"contractor_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"deduction_amount"?: number,"deduction_reason"?: string | null,"description"?: string | null,"doc_number": string,"doc_type": string,"document_date": string,"due_date"?: string | null,"employee_id"?: string | null,"id": string,"method"?: string | null,"override_reason"?: string | null,"partner_id"?: string | null,"reference"?: string | null,"request_id": string,"retention_amount"?: number,"reversal_reason"?: string | null,"reversed_at"?: string | null,"reversed_by"?: string | null,"state"?: string,"supplier_id"?: string | null,"to_cash_account_id"?: string | null,"warning_reason"?: string | null,"warnings"?: (string)[]
                  }
                  Update: {
                    "agreement_id"?: string | null,"amount"?: number,"cash_account_id"?: string | null,"cheque_bank"?: string | null,"cheque_cash_account_id"?: string | null,"cheque_cleared_on"?: string | null,"cheque_state"?: string | null,"cheque_warning_reason"?: string | null,"client_id"?: string | null,"contractor_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"deduction_amount"?: number,"deduction_reason"?: string | null,"description"?: string | null,"doc_number"?: string,"doc_type"?: string,"document_date"?: string,"due_date"?: string | null,"employee_id"?: string | null,"id"?: string,"method"?: string | null,"override_reason"?: string | null,"partner_id"?: string | null,"reference"?: string | null,"request_id"?: string,"retention_amount"?: number,"reversal_reason"?: string | null,"reversed_at"?: string | null,"reversed_by"?: string | null,"state"?: string,"supplier_id"?: string | null,"to_cash_account_id"?: string | null,"warning_reason"?: string | null,"warnings"?: (string)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "money_documents_agreement_id_fkey"
      columns: ["agreement_id"]
isOneToOne: false
      referencedRelation: "contractor_agreement_balances"
      referencedColumns: ["agreement_id"]
    },{
      foreignKeyName: "money_documents_agreement_id_fkey"
      columns: ["agreement_id"]
isOneToOne: false
      referencedRelation: "contractor_agreements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "money_documents_cash_account_id_fkey"
      columns: ["cash_account_id"]
isOneToOne: false
      referencedRelation: "cash_account_balances"
      referencedColumns: ["cash_account_id"]
    },{
      foreignKeyName: "money_documents_cash_account_id_fkey"
      columns: ["cash_account_id"]
isOneToOne: false
      referencedRelation: "cash_accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "money_documents_cheque_cash_account_id_fkey"
      columns: ["cheque_cash_account_id"]
isOneToOne: false
      referencedRelation: "cash_account_balances"
      referencedColumns: ["cash_account_id"]
    },{
      foreignKeyName: "money_documents_cheque_cash_account_id_fkey"
      columns: ["cheque_cash_account_id"]
isOneToOne: false
      referencedRelation: "cash_accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "money_documents_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "money_documents_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "money_documents_contractor_id_fkey"
      columns: ["contractor_id"]
isOneToOne: false
      referencedRelation: "contractor_balances"
      referencedColumns: ["contractor_id"]
    },{
      foreignKeyName: "money_documents_contractor_id_fkey"
      columns: ["contractor_id"]
isOneToOne: false
      referencedRelation: "contractors"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "money_documents_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "money_documents_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "money_documents_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "money_documents_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "money_documents_partner_id_fkey"
      columns: ["partner_id"]
isOneToOne: false
      referencedRelation: "partner_figures"
      referencedColumns: ["partner_id"]
    },{
      foreignKeyName: "money_documents_partner_id_fkey"
      columns: ["partner_id"]
isOneToOne: false
      referencedRelation: "partners"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "money_documents_reversed_by_fkey"
      columns: ["reversed_by"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "money_documents_reversed_by_fkey"
      columns: ["reversed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "money_documents_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "supplier_balances"
      referencedColumns: ["supplier_id"]
    },{
      foreignKeyName: "money_documents_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "money_documents_to_cash_account_id_fkey"
      columns: ["to_cash_account_id"]
isOneToOne: false
      referencedRelation: "cash_account_balances"
      referencedColumns: ["cash_account_id"]
    },{
      foreignKeyName: "money_documents_to_cash_account_id_fkey"
      columns: ["to_cash_account_id"]
isOneToOne: false
      referencedRelation: "cash_accounts"
      referencedColumns: ["id"]
    }
                  ]
                },"money_requests": {
                  Row: {
                    "created_at": string,"created_by": string | null,"payload_hash": string,"request_id": string,"result_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"payload_hash": string,"request_id": string,"result_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"payload_hash"?: string,"request_id"?: string,"result_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"notifications": {
                  Row: {
                    "body": string | null,"created_at": string,"day": string,"entity_id": string,"entity_type": string,"id": string,"kind": string,"read_at": string | null,"title": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string,"day": string,"entity_id": string,"entity_type": string,"id"?: string,"kind": string,"read_at"?: string | null,"title": string,"user_id": string
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string,"day"?: string,"entity_id"?: string,"entity_type"?: string,"id"?: string,"kind"?: string,"read_at"?: string | null,"title"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"opening_balances": {
                  Row: {
                    "created_at": string,"created_by": string | null,"difference": number,"doc_number": string,"entry_id": string,"go_live_date": string,"id": string,"lines": NonNullable<Json>,"note": string | null,"request_id": string,"reversal_reason": string | null,"reversed_at": string | null,"reversed_by": string | null,"state": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"difference": number,"doc_number": string,"entry_id": string,"go_live_date": string,"id": string,"lines": NonNullable<Json>,"note"?: string | null,"request_id": string,"reversal_reason"?: string | null,"reversed_at"?: string | null,"reversed_by"?: string | null,"state"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"difference"?: number,"doc_number"?: string,"entry_id"?: string,"go_live_date"?: string,"id"?: string,"lines"?: NonNullable<Json>,"note"?: string | null,"request_id"?: string,"reversal_reason"?: string | null,"reversed_at"?: string | null,"reversed_by"?: string | null,"state"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "opening_balances_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "opening_balances_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opening_balances_entry_id_fkey"
      columns: ["entry_id"]
isOneToOne: false
      referencedRelation: "journal_entries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opening_balances_entry_id_fkey"
      columns: ["entry_id"]
isOneToOne: false
      referencedRelation: "party_statement"
      referencedColumns: ["entry_id"]
    },{
      foreignKeyName: "opening_balances_entry_id_fkey"
      columns: ["entry_id"]
isOneToOne: false
      referencedRelation: "profit_lines"
      referencedColumns: ["entry_id"]
    },{
      foreignKeyName: "opening_balances_reversed_by_fkey"
      columns: ["reversed_by"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "opening_balances_reversed_by_fkey"
      columns: ["reversed_by"]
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
      referencedRelation: "partner_figures"
      referencedColumns: ["partner_id"]
    },{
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
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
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
      referencedRelation: "project_accounting"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_activity_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_finance_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_activity_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_open_balances"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_activity_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_production_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_activity_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_profitability"
      referencedColumns: ["project_id"]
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
                    "approval_id": string | null,"client_notes": string | null,"created_at": string,"created_by": string | null,"description": string | null,"discount_amount": number,"discount_fixed": number | null,"discount_percent": number | null,"expected_cost": number,"project_id": string,"quotation_id": string | null,"subtotal": number,"title": string,"total": number,"version_id": string | null,"version_no": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "approval_id"?: string | null,"client_notes"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"discount_amount": number,"discount_fixed"?: number | null,"discount_percent"?: number | null,"expected_cost": number,"project_id": string,"quotation_id"?: string | null,"subtotal": number,"title": string,"total": number,"version_id"?: string | null,"version_no"?: number | null
                  }
                  Update: {
                    "approval_id"?: string | null,"client_notes"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"discount_amount"?: number,"discount_fixed"?: number | null,"discount_percent"?: number | null,"expected_cost"?: number,"project_id"?: string,"quotation_id"?: string | null,"subtotal"?: number,"title"?: string,"total"?: number,"version_id"?: string | null,"version_no"?: number | null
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
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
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
      referencedRelation: "project_accounting"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_contracts_project_id_fkey"
      columns: ["project_id"]
isOneToOne: true
      referencedRelation: "project_finance_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_contracts_project_id_fkey"
      columns: ["project_id"]
isOneToOne: true
      referencedRelation: "project_open_balances"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_contracts_project_id_fkey"
      columns: ["project_id"]
isOneToOne: true
      referencedRelation: "project_production_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_contracts_project_id_fkey"
      columns: ["project_id"]
isOneToOne: true
      referencedRelation: "project_profitability"
      referencedColumns: ["project_id"]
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
                    "change_order_id": string | null,"contract_line_id": string | null,"created_at": string,"deliverable_no": number,"delivered_quantity": number,"description": string,"expected_cost": number,"id": string,"net_value": number,"project_id": string,"qc_waived_at": string | null,"qc_waived_by": string | null,"qc_waived_reason": string | null,"quantity": number,"source": string,"unit_label": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "change_order_id"?: string | null,"contract_line_id"?: string | null,"created_at"?: string,"deliverable_no": number,"delivered_quantity"?: number,"description": string,"expected_cost": number,"id"?: string,"net_value": number,"project_id": string,"qc_waived_at"?: string | null,"qc_waived_by"?: string | null,"qc_waived_reason"?: string | null,"quantity": number,"source": string,"unit_label"?: string | null
                  }
                  Update: {
                    "change_order_id"?: string | null,"contract_line_id"?: string | null,"created_at"?: string,"deliverable_no"?: number,"delivered_quantity"?: number,"description"?: string,"expected_cost"?: number,"id"?: string,"net_value"?: number,"project_id"?: string,"qc_waived_at"?: string | null,"qc_waived_by"?: string | null,"qc_waived_reason"?: string | null,"quantity"?: number,"source"?: string,"unit_label"?: string | null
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
      referencedRelation: "project_accounting"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_deliverables_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_finance_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_deliverables_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_open_balances"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_deliverables_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_production_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_deliverables_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_profitability"
      referencedColumns: ["project_id"]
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
    },{
      foreignKeyName: "project_deliverables_qc_waived_by_fkey"
      columns: ["qc_waived_by"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "project_deliverables_qc_waived_by_fkey"
      columns: ["qc_waived_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"project_deliveries": {
                  Row: {
                    "created_at": string,"created_by": string | null,"delivered_on": string,"delivery_number": string,"id": string,"note": string | null,"project_id": string,"proof_file_id": string | null,"recipient": string,"reversal_reason": string | null,"reversed_at": string | null,"reversed_by": string | null,"state": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"delivered_on": string,"delivery_number": string,"id": string,"note"?: string | null,"project_id": string,"proof_file_id"?: string | null,"recipient": string,"reversal_reason"?: string | null,"reversed_at"?: string | null,"reversed_by"?: string | null,"state"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"delivered_on"?: string,"delivery_number"?: string,"id"?: string,"note"?: string | null,"project_id"?: string,"proof_file_id"?: string | null,"recipient"?: string,"reversal_reason"?: string | null,"reversed_at"?: string | null,"reversed_by"?: string | null,"state"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_deliveries_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "project_deliveries_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_deliveries_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_accounting"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_deliveries_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_finance_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_deliveries_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_open_balances"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_deliveries_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_production_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_deliveries_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_profitability"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_deliveries_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_deliveries_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_deliveries_proof_file_id_fkey"
      columns: ["proof_file_id"]
isOneToOne: false
      referencedRelation: "files"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_deliveries_proof_file_id_fkey"
      columns: ["proof_file_id"]
isOneToOne: false
      referencedRelation: "qc_photos_list"
      referencedColumns: ["thumbnail_file_id"]
    },{
      foreignKeyName: "project_deliveries_reversed_by_fkey"
      columns: ["reversed_by"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "project_deliveries_reversed_by_fkey"
      columns: ["reversed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"project_delivery_lines": {
                  Row: {
                    "deliverable_id": string,"delivery_id": string,"id": string,"quantity": number
                  }
                  ComputedFields: never
                  Insert: {
                    "deliverable_id": string,"delivery_id": string,"id"?: string,"quantity": number
                  }
                  Update: {
                    "deliverable_id"?: string,"delivery_id"?: string,"id"?: string,"quantity"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_delivery_lines_deliverable_id_fkey"
      columns: ["deliverable_id"]
isOneToOne: false
      referencedRelation: "deliverable_quality"
      referencedColumns: ["deliverable_id"]
    },{
      foreignKeyName: "project_delivery_lines_deliverable_id_fkey"
      columns: ["deliverable_id"]
isOneToOne: false
      referencedRelation: "project_deliverables"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_delivery_lines_delivery_id_fkey"
      columns: ["delivery_id"]
isOneToOne: false
      referencedRelation: "project_deliveries"
      referencedColumns: ["id"]
    }
                  ]
                },"projects": {
                  Row: {
                    "client_id": string,"client_requirements": string | null,"coordinator_id": string | null,"created_at": string,"created_by": string | null,"deadline": string | null,"description": string | null,"designer_id": string | null,"division": string,"execution_employee_id": string | null,"id": string,"lifecycle": string,"lifecycle_changed_at": string,"lifecycle_reason": string | null,"notes": string | null,"opening_kind": string | null,"priority": string,"project_number": string,"quotation_id": string | null,"technical_specs": string | null,"title": string,"title_search": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"client_requirements"?: string | null,"coordinator_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"deadline"?: string | null,"description"?: string | null,"designer_id"?: string | null,"division": string,"execution_employee_id"?: string | null,"id"?: string,"lifecycle"?: string,"lifecycle_changed_at"?: string,"lifecycle_reason"?: string | null,"notes"?: string | null,"opening_kind"?: string | null,"priority"?: string,"project_number": string,"quotation_id"?: string | null,"technical_specs"?: string | null,"title": string,"title_search"?: never,"updated_at"?: string
                  }
                  Update: {
                    "client_id"?: string,"client_requirements"?: string | null,"coordinator_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"deadline"?: string | null,"description"?: string | null,"designer_id"?: string | null,"division"?: string,"execution_employee_id"?: string | null,"id"?: string,"lifecycle"?: string,"lifecycle_changed_at"?: string,"lifecycle_reason"?: string | null,"notes"?: string | null,"opening_kind"?: string | null,"priority"?: string,"project_number"?: string,"quotation_id"?: string | null,"technical_specs"?: string | null,"title"?: string,"title_search"?: never,"updated_at"?: string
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
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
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
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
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
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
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
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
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
                },"qc_cycles": {
                  Row: {
                    "created_at": string,"cycle_no": number,"decided_at": string | null,"decided_by": string | null,"id": string,"reason": string | null,"reviewer_id": string | null,"spec_snapshot": Json | null,"state": string,"submitted_at": string | null,"submitted_by": string | null,"void_reason": string | null,"voided_at": string | null,"work_item_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"cycle_no": number,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"reason"?: string | null,"reviewer_id"?: string | null,"spec_snapshot"?: Json | null,"state"?: string,"submitted_at"?: string | null,"submitted_by"?: string | null,"void_reason"?: string | null,"voided_at"?: string | null,"work_item_id": string
                  }
                  Update: {
                    "created_at"?: string,"cycle_no"?: number,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"reason"?: string | null,"reviewer_id"?: string | null,"spec_snapshot"?: Json | null,"state"?: string,"submitted_at"?: string | null,"submitted_by"?: string | null,"void_reason"?: string | null,"voided_at"?: string | null,"work_item_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "qc_cycles_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "qc_cycles_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "qc_cycles_reviewer_id_fkey"
      columns: ["reviewer_id"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "qc_cycles_reviewer_id_fkey"
      columns: ["reviewer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "qc_cycles_submitted_by_fkey"
      columns: ["submitted_by"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "qc_cycles_submitted_by_fkey"
      columns: ["submitted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "qc_cycles_work_item_id_fkey"
      columns: ["work_item_id"]
isOneToOne: false
      referencedRelation: "my_work_today"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "qc_cycles_work_item_id_fkey"
      columns: ["work_item_id"]
isOneToOne: false
      referencedRelation: "work_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "qc_cycles_work_item_id_fkey"
      columns: ["work_item_id"]
isOneToOne: false
      referencedRelation: "work_items_list"
      referencedColumns: ["id"]
    }
                  ]
                },"qc_photos": {
                  Row: {
                    "added_by": string | null,"created_at": string,"cycle_id": string,"file_id": string,"id": string,"label": string | null,"sha256": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "added_by"?: string | null,"created_at"?: string,"cycle_id": string,"file_id": string,"id"?: string,"label"?: string | null,"sha256"?: string | null
                  }
                  Update: {
                    "added_by"?: string | null,"created_at"?: string,"cycle_id"?: string,"file_id"?: string,"id"?: string,"label"?: string | null,"sha256"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "qc_photos_added_by_fkey"
      columns: ["added_by"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "qc_photos_added_by_fkey"
      columns: ["added_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "qc_photos_cycle_id_fkey"
      columns: ["cycle_id"]
isOneToOne: false
      referencedRelation: "my_work_today"
      referencedColumns: ["cycle_id"]
    },{
      foreignKeyName: "qc_photos_cycle_id_fkey"
      columns: ["cycle_id"]
isOneToOne: false
      referencedRelation: "qc_cycles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "qc_photos_cycle_id_fkey"
      columns: ["cycle_id"]
isOneToOne: false
      referencedRelation: "work_items_list"
      referencedColumns: ["cycle_id"]
    },{
      foreignKeyName: "qc_photos_file_id_fkey"
      columns: ["file_id"]
isOneToOne: false
      referencedRelation: "files"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "qc_photos_file_id_fkey"
      columns: ["file_id"]
isOneToOne: false
      referencedRelation: "qc_photos_list"
      referencedColumns: ["thumbnail_file_id"]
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
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "quotation_versions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quotation_versions_frozen_by_fkey"
      columns: ["frozen_by"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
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
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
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
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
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
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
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
                },"stock_levels": {
                  Row: {
                    "material_id": string,"quantity": number,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "material_id": string,"quantity"?: number,"value"?: number
                  }
                  Update: {
                    "material_id"?: string,"quantity"?: number,"value"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_levels_material_id_fkey"
      columns: ["material_id"]
isOneToOne: true
      referencedRelation: "material_stock"
      referencedColumns: ["material_id"]
    },{
      foreignKeyName: "stock_levels_material_id_fkey"
      columns: ["material_id"]
isOneToOne: true
      referencedRelation: "materials"
      referencedColumns: ["id"]
    }
                  ]
                },"stock_movements": {
                  Row: {
                    "created_at": string,"created_by": string | null,"document_id": string | null,"document_line_id": string | null,"from_location": string | null,"id": string,"kind": string,"material_id": string,"movement_date": string,"note": string | null,"opening_id": string | null,"project_id": string | null,"quantity": number,"quantity_after": number,"reason": string | null,"request_id": string | null,"return_of": string | null,"reverses": string | null,"seq": number,"to_location": string | null,"unit_cost": number | null,"value": number,"value_after": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"document_id"?: string | null,"document_line_id"?: string | null,"from_location"?: string | null,"id"?: string,"kind": string,"material_id": string,"movement_date": string,"note"?: string | null,"opening_id"?: string | null,"project_id"?: string | null,"quantity": number,"quantity_after": number,"reason"?: string | null,"request_id"?: string | null,"return_of"?: string | null,"reverses"?: string | null,"seq"?: never,"to_location"?: string | null,"unit_cost"?: number | null,"value": number,"value_after": number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"document_id"?: string | null,"document_line_id"?: string | null,"from_location"?: string | null,"id"?: string,"kind"?: string,"material_id"?: string,"movement_date"?: string,"note"?: string | null,"opening_id"?: string | null,"project_id"?: string | null,"quantity"?: number,"quantity_after"?: number,"reason"?: string | null,"request_id"?: string | null,"return_of"?: string | null,"reverses"?: string | null,"seq"?: never,"to_location"?: string | null,"unit_cost"?: number | null,"value"?: number,"value_after"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_movements_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "stock_movements_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_document_id_fkey"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "cheques"
      referencedColumns: ["document_id"]
    },{
      foreignKeyName: "stock_movements_document_id_fkey"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "money_documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_document_line_id_fkey"
      columns: ["document_line_id"]
isOneToOne: false
      referencedRelation: "money_document_lines"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "material_stock"
      referencedColumns: ["material_id"]
    },{
      foreignKeyName: "stock_movements_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materials"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_accounting"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "stock_movements_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_finance_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "stock_movements_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_open_balances"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "stock_movements_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_production_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "stock_movements_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_profitability"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "stock_movements_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_return_of_fkey"
      columns: ["return_of"]
isOneToOne: false
      referencedRelation: "stock_movements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_reverses_fkey"
      columns: ["reverses"]
isOneToOne: false
      referencedRelation: "stock_movements"
      referencedColumns: ["id"]
    }
                  ]
                },"supplier_claims": {
                  Row: {
                    "amount": number | null,"claim_number": string,"closed_at": string | null,"closed_by": string | null,"closing_note": string | null,"created_at": string,"created_by": string | null,"description": string,"id": string,"rejected_quantity": number,"state": string,"supplier_id": string,"work_item_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount"?: number | null,"claim_number": string,"closed_at"?: string | null,"closed_by"?: string | null,"closing_note"?: string | null,"created_at"?: string,"created_by"?: string | null,"description": string,"id"?: string,"rejected_quantity": number,"state"?: string,"supplier_id": string,"work_item_id"?: string | null
                  }
                  Update: {
                    "amount"?: number | null,"claim_number"?: string,"closed_at"?: string | null,"closed_by"?: string | null,"closing_note"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string,"id"?: string,"rejected_quantity"?: number,"state"?: string,"supplier_id"?: string,"work_item_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "supplier_claims_closed_by_fkey"
      columns: ["closed_by"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "supplier_claims_closed_by_fkey"
      columns: ["closed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_claims_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "supplier_claims_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_claims_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "supplier_balances"
      referencedColumns: ["supplier_id"]
    },{
      foreignKeyName: "supplier_claims_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_claims_work_item_id_fkey"
      columns: ["work_item_id"]
isOneToOne: false
      referencedRelation: "my_work_today"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_claims_work_item_id_fkey"
      columns: ["work_item_id"]
isOneToOne: false
      referencedRelation: "work_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_claims_work_item_id_fkey"
      columns: ["work_item_id"]
isOneToOne: false
      referencedRelation: "work_items_list"
      referencedColumns: ["id"]
    }
                  ]
                },"suppliers": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"is_active": boolean,"name": string,"name_search": string | null,"notes": string | null,"phone": string | null,"supplier_number": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"name": string,"name_search"?: never,"notes"?: string | null,"phone"?: string | null,"supplier_number": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string,"name_search"?: never,"notes"?: string | null,"phone"?: string | null,"supplier_number"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "suppliers_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "suppliers_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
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
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "user_capabilities_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"work_items": {
                  Row: {
                    "artwork_version_id": string | null,"assignee_id": string | null,"cancel_reason": string | null,"confirmed_spec": Json | null,"contractor_id": string | null,"created_at": string,"created_by": string | null,"cycle_participants": (string)[],"deliverable_id": string | null,"description": string | null,"due_date": string | null,"expected_cost_lines": NonNullable<Json>,"hold_note": string | null,"hold_reason": string | null,"id": string,"kind": string,"location": string | null,"no_artwork_reason": string | null,"notes": string | null,"ordered_quantity": number | null,"photo_labels": (string)[],"priority": string,"project_id": string | null,"quantity": number | null,"received_quantity": number | null,"rejected_quantity": number | null,"requires_qc": boolean,"reviewer_id": string | null,"site_checklist": Json | null,"spec": NonNullable<Json>,"spec_confirmed_at": string | null,"spec_confirmed_by": string | null,"state": string,"supervisor_id": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "artwork_version_id"?: string | null,"assignee_id"?: string | null,"cancel_reason"?: string | null,"confirmed_spec"?: Json | null,"contractor_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"cycle_participants"?: (string)[],"deliverable_id"?: string | null,"description"?: string | null,"due_date"?: string | null,"expected_cost_lines"?: NonNullable<Json>,"hold_note"?: string | null,"hold_reason"?: string | null,"id"?: string,"kind": string,"location"?: string | null,"no_artwork_reason"?: string | null,"notes"?: string | null,"ordered_quantity"?: number | null,"photo_labels"?: (string)[],"priority"?: string,"project_id"?: string | null,"quantity"?: number | null,"received_quantity"?: number | null,"rejected_quantity"?: number | null,"requires_qc"?: never,"reviewer_id"?: string | null,"site_checklist"?: Json | null,"spec"?: NonNullable<Json>,"spec_confirmed_at"?: string | null,"spec_confirmed_by"?: string | null,"state": string,"supervisor_id"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "artwork_version_id"?: string | null,"assignee_id"?: string | null,"cancel_reason"?: string | null,"confirmed_spec"?: Json | null,"contractor_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"cycle_participants"?: (string)[],"deliverable_id"?: string | null,"description"?: string | null,"due_date"?: string | null,"expected_cost_lines"?: NonNullable<Json>,"hold_note"?: string | null,"hold_reason"?: string | null,"id"?: string,"kind"?: string,"location"?: string | null,"no_artwork_reason"?: string | null,"notes"?: string | null,"ordered_quantity"?: number | null,"photo_labels"?: (string)[],"priority"?: string,"project_id"?: string | null,"quantity"?: number | null,"received_quantity"?: number | null,"rejected_quantity"?: number | null,"requires_qc"?: never,"reviewer_id"?: string | null,"site_checklist"?: Json | null,"spec"?: NonNullable<Json>,"spec_confirmed_at"?: string | null,"spec_confirmed_by"?: string | null,"state"?: string,"supervisor_id"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_items_artwork_version_fk"
      columns: ["artwork_version_id"]
isOneToOne: false
      referencedRelation: "design_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_items_assignee_id_fkey"
      columns: ["assignee_id"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "work_items_assignee_id_fkey"
      columns: ["assignee_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_items_contractor_fk"
      columns: ["contractor_id"]
isOneToOne: false
      referencedRelation: "contractor_balances"
      referencedColumns: ["contractor_id"]
    },{
      foreignKeyName: "work_items_contractor_fk"
      columns: ["contractor_id"]
isOneToOne: false
      referencedRelation: "contractors"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_items_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "work_items_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_items_deliverable_id_fkey"
      columns: ["deliverable_id"]
isOneToOne: false
      referencedRelation: "deliverable_quality"
      referencedColumns: ["deliverable_id"]
    },{
      foreignKeyName: "work_items_deliverable_id_fkey"
      columns: ["deliverable_id"]
isOneToOne: false
      referencedRelation: "project_deliverables"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_items_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_accounting"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "work_items_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_finance_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "work_items_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_open_balances"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "work_items_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_production_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "work_items_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_profitability"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "work_items_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_items_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_items_reviewer_id_fkey"
      columns: ["reviewer_id"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "work_items_reviewer_id_fkey"
      columns: ["reviewer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_items_spec_confirmed_by_fkey"
      columns: ["spec_confirmed_by"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "work_items_spec_confirmed_by_fkey"
      columns: ["spec_confirmed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_items_supervisor_id_fkey"
      columns: ["supervisor_id"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "work_items_supervisor_id_fkey"
      columns: ["supervisor_id"]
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
                },"cash_account_balances": {
                  Row: {
                    "balance": number,"cash_account_id": string,"is_active": boolean,"name": string
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"cheques": {
                  Row: {
                    "agreement_id": string | null,"amount": number,"cheque_bank": string | null,"cheque_cash_account_id": string | null,"cheque_cleared_on": string | null,"cheque_number": string | null,"cheque_state": string | null,"client_id": string | null,"contractor_id": string | null,"direction": string | null,"doc_number": string,"document_date": string,"document_id": string,"due_date": string | null,"party_name": string | null,"reversal_reason": string | null,"supplier_id": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "money_documents_agreement_id_fkey"
      columns: ["agreement_id"]
isOneToOne: false
      referencedRelation: "contractor_agreement_balances"
      referencedColumns: ["agreement_id"]
    },{
      foreignKeyName: "money_documents_agreement_id_fkey"
      columns: ["agreement_id"]
isOneToOne: false
      referencedRelation: "contractor_agreements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "money_documents_cheque_cash_account_id_fkey"
      columns: ["cheque_cash_account_id"]
isOneToOne: false
      referencedRelation: "cash_account_balances"
      referencedColumns: ["cash_account_id"]
    },{
      foreignKeyName: "money_documents_cheque_cash_account_id_fkey"
      columns: ["cheque_cash_account_id"]
isOneToOne: false
      referencedRelation: "cash_accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "money_documents_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "money_documents_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "money_documents_contractor_id_fkey"
      columns: ["contractor_id"]
isOneToOne: false
      referencedRelation: "contractor_balances"
      referencedColumns: ["contractor_id"]
    },{
      foreignKeyName: "money_documents_contractor_id_fkey"
      columns: ["contractor_id"]
isOneToOne: false
      referencedRelation: "contractors"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "money_documents_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "supplier_balances"
      referencedColumns: ["supplier_id"]
    },{
      foreignKeyName: "money_documents_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    }
                  ]
                },"clients_list": {
                  Row: {
                    "accepted_quotation_count": number,"address": string | null,"archive_reason": string | null,"archived_at": string | null,"category": string | null,"client_number": string,"contact_name": string | null,"contact_search": string | null,"created_at": string,"email": string | null,"first_interaction_on": string | null,"id": string,"last_activity_at": string | null,"name": string,"name_search": string | null,"notes": string | null,"open_quotation_count": number,"phone": string | null,"phone_alt": string | null,"phone_alt_normalized": string | null,"phone_normalized": string | null,"quotation_count": number,"rejected_quotation_count": number,"updated_at": string
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"contractor_agreement_balances": {
                  Row: {
                    "accepted": number,"advances": number,"agreed_price": number,"agreement_id": string,"agreement_number": string,"contractor_id": string,"contractor_name": string,"deductions": number,"is_opening": boolean,"paid": number,"payable": number | null,"project_id": string | null,"project_number": string | null,"retention": number,"retention_percent": number,"scope": string,"state": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "contractor_agreements_contractor_id_fkey"
      columns: ["contractor_id"]
isOneToOne: false
      referencedRelation: "contractor_balances"
      referencedColumns: ["contractor_id"]
    },{
      foreignKeyName: "contractor_agreements_contractor_id_fkey"
      columns: ["contractor_id"]
isOneToOne: false
      referencedRelation: "contractors"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contractor_agreements_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_accounting"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "contractor_agreements_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_finance_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "contractor_agreements_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_open_balances"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "contractor_agreements_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_production_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "contractor_agreements_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_profitability"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "contractor_agreements_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contractor_agreements_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects_list"
      referencedColumns: ["id"]
    }
                  ]
                },"contractor_balances": {
                  Row: {
                    "advances": number,"cheques_issued": number,"contractor_id": string,"contractor_number": string,"is_active": boolean,"name": string,"payable": number,"retention": number
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"custody_balances": {
                  Row: {
                    "balance": number | null,"employee_id": string,"employee_name": string
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"deliverable_quality": {
                  Row: {
                    "approved_quantity": number | null,"deliverable_id": string,"deliverable_now": number | null,"delivered_quantity": number,"project_id": string,"qc_waived_at": string | null,"qc_waived_by": string | null,"qc_waived_by_name": string | null,"qc_waived_reason": string | null,"quantity": number
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "project_deliverables_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_accounting"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_deliverables_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_finance_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_deliverables_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_open_balances"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_deliverables_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_production_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_deliverables_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_profitability"
      referencedColumns: ["project_id"]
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
    },{
      foreignKeyName: "project_deliverables_qc_waived_by_fkey"
      columns: ["qc_waived_by"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "project_deliverables_qc_waived_by_fkey"
      columns: ["qc_waived_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"files_usage": {
                  Row: {
                    "level": string | null,"limit_bytes": number | null,"used_bytes": number,"used_percent": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"fixed_asset_register": {
                  Row: {
                    "accumulated_depreciation": number,"acquired_on": string,"asset_number": string,"book_value": number | null,"cost": number,"created_at": string,"first_depreciation_month": string | null,"id": string,"monthly_depreciation": number | null,"name": string,"notes": string | null,"salvage_value": number,"state": string,"useful_life_months": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"material_recent_prices": {
                  Row: {
                    "change_percent": number | null,"doc_number": string,"material_id": string,"movement_date": string,"previous_price": number | null,"recency": number | null,"seq": number,"supplier_id": string | null,"supplier_name": string | null,"unit_price": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "money_documents_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "supplier_balances"
      referencedColumns: ["supplier_id"]
    },{
      foreignKeyName: "money_documents_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "material_stock"
      referencedColumns: ["material_id"]
    },{
      foreignKeyName: "stock_movements_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materials"
      referencedColumns: ["id"]
    }
                  ]
                },"material_stock": {
                  Row: {
                    "average_cost": number | null,"base_unit": string,"is_active": boolean,"is_low": boolean | null,"location": string | null,"material_id": string,"material_number": string,"min_level": number,"name": string,"notes": string | null,"quantity": number,"shortage": number | null,"value": number
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"my_work_today": {
                  Row: {
                    "artwork_version_id": string | null,"assignee_id": string | null,"assignee_name": string | null,"client_id": string | null,"client_name": string | null,"contractor_id": string | null,"created_at": string,"cycle_id": string | null,"cycle_no": number | null,"cycle_state": string | null,"deliverable_description": string | null,"deliverable_id": string | null,"deliverable_no": number | null,"design_answer": string | null,"design_sent_at": string | null,"design_version_no": number | null,"due_date": string | null,"hold_reason": string | null,"id": string,"is_overdue": boolean,"is_preflight_confirmed": boolean | null,"kind": string,"my_task": string | null,"photo_count": number | null,"priority": string,"project_id": string | null,"project_lifecycle": string | null,"project_number": string | null,"project_title": string | null,"quantity": number | null,"required_photos": number | null,"requires_qc": boolean,"reviewer_id": string | null,"reviewer_name": string | null,"site_warnings": (string)[] | null,"state": string,"submitted_at": string | null,"supervisor_id": string | null,"supervisor_name": string | null,"title": string,"updated_at": string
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
      foreignKeyName: "work_items_artwork_version_fk"
      columns: ["artwork_version_id"]
isOneToOne: false
      referencedRelation: "design_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_items_assignee_id_fkey"
      columns: ["assignee_id"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "work_items_assignee_id_fkey"
      columns: ["assignee_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_items_contractor_fk"
      columns: ["contractor_id"]
isOneToOne: false
      referencedRelation: "contractor_balances"
      referencedColumns: ["contractor_id"]
    },{
      foreignKeyName: "work_items_contractor_fk"
      columns: ["contractor_id"]
isOneToOne: false
      referencedRelation: "contractors"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_items_deliverable_id_fkey"
      columns: ["deliverable_id"]
isOneToOne: false
      referencedRelation: "deliverable_quality"
      referencedColumns: ["deliverable_id"]
    },{
      foreignKeyName: "work_items_deliverable_id_fkey"
      columns: ["deliverable_id"]
isOneToOne: false
      referencedRelation: "project_deliverables"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_items_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_accounting"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "work_items_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_finance_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "work_items_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_open_balances"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "work_items_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_production_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "work_items_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_profitability"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "work_items_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_items_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_items_reviewer_id_fkey"
      columns: ["reviewer_id"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "work_items_reviewer_id_fkey"
      columns: ["reviewer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_items_supervisor_id_fkey"
      columns: ["supervisor_id"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "work_items_supervisor_id_fkey"
      columns: ["supervisor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"open_items": {
                  Row: {
                    "age_days": number | null,"amount": number | null,"item_date": string | null,"open_amount": number | null,"party_id": string | null,"party_type": string | null,"project_id": string | null,"source_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"opening_balance_difference": {
                  Row: {
                    "difference": number
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"partner_figures": {
                  Row: {
                    "available_cash": number | null,"balance": number,"company_cash": number,"entitlement": number,"is_active": boolean,"name": string,"partner_id": string,"sort_order": number,"withdrawals": number
                  }
                  ComputedFields: never
                  Insert: {
                           "available_cash"?: never,"balance"?: never,"company_cash"?: never,"entitlement"?: never,"is_active"?: boolean | null,"name"?: string | null,"partner_id"?: string | null,"sort_order"?: number | null,"withdrawals"?: never
                         }
                        Update: {
                           "available_cash"?: never,"balance"?: never,"company_cash"?: never,"entitlement"?: never,"is_active"?: boolean | null,"name"?: string | null,"partner_id"?: string | null,"sort_order"?: number | null,"withdrawals"?: never
                         }
                        Relationships: [
                    
                  ]
                },"party_aging": {
                  Row: {
                    "cheques": number | null,"d0_30": number,"d31_60": number,"d61_90": number,"d90_plus": number,"oldest_days": number | null,"on_account": number | null,"party_id": string | null,"party_name": string | null,"party_number": string | null,"party_type": string | null,"retention": number | null,"total": number
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"party_statement": {
                  Row: {
                    "amount": number | null,"balance": number | null,"description": string | null,"entry_date": string,"entry_id": string,"entry_number": string,"party_id": string | null,"party_type": string | null,"project_id": string | null,"relates_to_month": string | null,"reverses_entry_id": string | null,"seq": number | null,"source_id": string | null,"source_type": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "journal_entries_reverses_entry_id_fkey"
      columns: ["reverses_entry_id"]
isOneToOne: true
      referencedRelation: "journal_entries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_entries_reverses_entry_id_fkey"
      columns: ["reverses_entry_id"]
isOneToOne: true
      referencedRelation: "party_statement"
      referencedColumns: ["entry_id"]
    },{
      foreignKeyName: "journal_entries_reverses_entry_id_fkey"
      columns: ["reverses_entry_id"]
isOneToOne: true
      referencedRelation: "profit_lines"
      referencedColumns: ["entry_id"]
    },{
      foreignKeyName: "journal_lines_project_fk"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_accounting"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "journal_lines_project_fk"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_finance_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "journal_lines_project_fk"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_open_balances"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "journal_lines_project_fk"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_production_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "journal_lines_project_fk"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_profitability"
      referencedColumns: ["project_id"]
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
                },"profit_lines": {
                  Row: {
                    "account_code": string,"amount": number | null,"description": string | null,"entry_date": string,"entry_id": string,"entry_number": string,"memo": string | null,"period_month": string,"project_id": string | null,"relates_to_month": string | null,"source_type": string | null
                  }
                  ComputedFields: never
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
      foreignKeyName: "journal_lines_project_fk"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_accounting"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "journal_lines_project_fk"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_finance_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "journal_lines_project_fk"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_open_balances"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "journal_lines_project_fk"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_production_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "journal_lines_project_fk"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_profitability"
      referencedColumns: ["project_id"]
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
                },"profit_summary": {
                  Row: {
                    "cost_of_sales": number,"depreciation": number,"is_provisional": boolean | null,"net_profit": number,"operating_expenses": number,"other_expenses": number,"other_income": number,"period_month": string,"project_revenue": number,"stock_losses": number
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"project_accounting": {
                  Row: {
                    "actual_cost": number,"cheques_pending": number,"client_id": string,"contract_value": number | null,"contractor_advances": number,"contractor_open": number,"cost_contractors": number,"cost_custody": number,"cost_direct": number,"cost_of_sales": number,"cost_opening": number,"cost_suppliers": number,"deposit": number,"expected_cost": number,"finance_state": string | null,"gross_profit": number | null,"is_provisional": boolean | null,"lifecycle": string,"opening_receivable": number,"outstanding": number | null,"project_id": string,"project_number": string,"receivable": number,"received": number | null,"revenue": number,"supplier_open": number,"title": string,"work_in_progress": number | null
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
    }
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
      referencedRelation: "project_accounting"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_contracts_project_id_fkey"
      columns: ["project_id"]
isOneToOne: true
      referencedRelation: "project_finance_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_contracts_project_id_fkey"
      columns: ["project_id"]
isOneToOne: true
      referencedRelation: "project_open_balances"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_contracts_project_id_fkey"
      columns: ["project_id"]
isOneToOne: true
      referencedRelation: "project_production_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_contracts_project_id_fkey"
      columns: ["project_id"]
isOneToOne: true
      referencedRelation: "project_profitability"
      referencedColumns: ["project_id"]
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
    }
                  ]
                },"project_finance_state": {
                  Row: {
                    "finance_state": string | null,"project_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"project_open_balances": {
                  Row: {
                    "contractor_advances": number,"contractor_open": number,"project_id": string,"supplier_open": number
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"project_production_state": {
                  Row: {
                    "production_state": string | null,"project_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"project_profitability": {
                  Row: {
                    "actual_cost": number,"client_id": string,"client_name": string,"client_name_search": string | null,"contract_value": number | null,"cost_of_sales": number,"created_at": string,"division": string,"expected_cost": number,"expected_cost_missing": boolean,"expected_profit": number | null,"gross_profit": number | null,"is_provisional": boolean | null,"lifecycle": string,"project_id": string,"project_number": string,"revenue": number,"title": string,"title_search": string | null,"work_in_progress": number | null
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
      foreignKeyName: "projects_division_fkey"
      columns: ["division"]
isOneToOne: false
      referencedRelation: "division_rules"
      referencedColumns: ["division"]
    }
                  ]
                },"projects_list": {
                  Row: {
                    "client_id": string,"client_name": string,"client_name_search": string | null,"client_number": string,"coordinator_id": string | null,"coordinator_name": string | null,"created_at": string,"current_value": number | null,"deadline": string | null,"designer_id": string | null,"designer_name": string | null,"division": string,"execution_employee_id": string | null,"execution_employee_name": string | null,"id": string,"is_overdue": boolean,"lifecycle": string,"opening_kind": string | null,"priority": string,"project_number": string,"quotation_id": string | null,"quotation_number": string | null,"title": string,"title_search": string | null,"updated_at": string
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
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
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
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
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
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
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
                },"qc_photos_list": {
                  Row: {
                    "added_by": string | null,"created_at": string,"cycle_id": string,"cycle_no": number,"cycle_state": string,"file_id": string,"file_state": string,"id": string,"is_reused_from_other_item": boolean,"label": string | null,"reused_from_cycle_no": number | null,"reused_from_title": string | null,"reused_from_work_item_id": string | null,"sha256": string | null,"thumbnail_file_id": string | null,"work_item_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "qc_cycles_work_item_id_fkey"
      columns: ["reused_from_work_item_id"]
isOneToOne: false
      referencedRelation: "my_work_today"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "qc_cycles_work_item_id_fkey"
      columns: ["work_item_id"]
isOneToOne: false
      referencedRelation: "my_work_today"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "qc_cycles_work_item_id_fkey"
      columns: ["reused_from_work_item_id"]
isOneToOne: false
      referencedRelation: "work_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "qc_cycles_work_item_id_fkey"
      columns: ["work_item_id"]
isOneToOne: false
      referencedRelation: "work_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "qc_cycles_work_item_id_fkey"
      columns: ["reused_from_work_item_id"]
isOneToOne: false
      referencedRelation: "work_items_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "qc_cycles_work_item_id_fkey"
      columns: ["work_item_id"]
isOneToOne: false
      referencedRelation: "work_items_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "qc_photos_added_by_fkey"
      columns: ["added_by"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "qc_photos_added_by_fkey"
      columns: ["added_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "qc_photos_cycle_id_fkey"
      columns: ["cycle_id"]
isOneToOne: false
      referencedRelation: "my_work_today"
      referencedColumns: ["cycle_id"]
    },{
      foreignKeyName: "qc_photos_cycle_id_fkey"
      columns: ["cycle_id"]
isOneToOne: false
      referencedRelation: "qc_cycles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "qc_photos_cycle_id_fkey"
      columns: ["cycle_id"]
isOneToOne: false
      referencedRelation: "work_items_list"
      referencedColumns: ["cycle_id"]
    },{
      foreignKeyName: "qc_photos_file_id_fkey"
      columns: ["file_id"]
isOneToOne: false
      referencedRelation: "files"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "qc_photos_file_id_fkey"
      columns: ["file_id"]
isOneToOne: false
      referencedRelation: "qc_photos_list"
      referencedColumns: ["thumbnail_file_id"]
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
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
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
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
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
                },"stock_ledger_check": {
                  Row: {
                    "difference": number | null,"ledger_1200": number,"stock_value": number
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"supplier_balances": {
                  Row: {
                    "advances": number,"cheques_issued": number,"is_active": boolean,"name": string,"payable": number,"supplier_id": string,"supplier_number": string
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"trial_balance": {
                  Row: {
                    "account_type": string,"balance": number | null,"code": string,"name": string,"normal_side": string,"total_credit": number,"total_debit": number
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"work_items_list": {
                  Row: {
                    "artwork_version_id": string | null,"assignee_id": string | null,"assignee_name": string | null,"client_id": string | null,"client_name": string | null,"contractor_id": string | null,"created_at": string,"cycle_id": string | null,"cycle_no": number | null,"cycle_state": string | null,"deliverable_description": string | null,"deliverable_id": string | null,"deliverable_no": number | null,"design_answer": string | null,"design_sent_at": string | null,"design_version_no": number | null,"due_date": string | null,"hold_reason": string | null,"id": string,"is_overdue": boolean,"is_preflight_confirmed": boolean | null,"kind": string,"photo_count": number | null,"priority": string,"project_id": string | null,"project_lifecycle": string | null,"project_number": string | null,"project_title": string | null,"quantity": number | null,"required_photos": number | null,"requires_qc": boolean,"reviewer_id": string | null,"reviewer_name": string | null,"site_warnings": (string)[] | null,"state": string,"submitted_at": string | null,"supervisor_id": string | null,"supervisor_name": string | null,"title": string,"updated_at": string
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
      foreignKeyName: "work_items_artwork_version_fk"
      columns: ["artwork_version_id"]
isOneToOne: false
      referencedRelation: "design_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_items_assignee_id_fkey"
      columns: ["assignee_id"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "work_items_assignee_id_fkey"
      columns: ["assignee_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_items_contractor_fk"
      columns: ["contractor_id"]
isOneToOne: false
      referencedRelation: "contractor_balances"
      referencedColumns: ["contractor_id"]
    },{
      foreignKeyName: "work_items_contractor_fk"
      columns: ["contractor_id"]
isOneToOne: false
      referencedRelation: "contractors"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_items_deliverable_id_fkey"
      columns: ["deliverable_id"]
isOneToOne: false
      referencedRelation: "deliverable_quality"
      referencedColumns: ["deliverable_id"]
    },{
      foreignKeyName: "work_items_deliverable_id_fkey"
      columns: ["deliverable_id"]
isOneToOne: false
      referencedRelation: "project_deliverables"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_items_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_accounting"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "work_items_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_finance_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "work_items_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_open_balances"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "work_items_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_production_state"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "work_items_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_profitability"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "work_items_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_items_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects_list"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_items_reviewer_id_fkey"
      columns: ["reviewer_id"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "work_items_reviewer_id_fkey"
      columns: ["reviewer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_items_supervisor_id_fkey"
      columns: ["supervisor_id"]
isOneToOne: false
      referencedRelation: "custody_balances"
      referencedColumns: ["employee_id"]
    },{
      foreignKeyName: "work_items_supervisor_id_fkey"
      columns: ["supervisor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "abandoned_uploads":
{ Args: Record<PropertyKey, never>; Returns: {
              "created_at": string,"file_id": string,"has_bytes": boolean,"state": string,"storage_path": string
            }[]
                           },
"accept_contractor_work":
{ Args: { "p_agreement_id": string,"p_amount": number,"p_deduction"?: number,"p_deduction_reason"?: string,"p_description"?: string,"p_document_date"?: string,"p_request_id": string }; Returns: string
                           },
"accept_quotation":
{ Args: { "p_approved_at"?: string,"p_channel": string,"p_contact_name": string,"p_note"?: string,"p_proof_file_id"?: string,"p_quotation_id": string }; Returns: string
                           },
"add_design_version":
{ Args: { "p_checksum"?: string,"p_external_link"?: string,"p_note"?: string,"p_preview_file_id"?: string,"p_work_item_id": string }; Returns: string
                           },
"add_partner_share_version":
{ Args: { "p_effective_from": string,"p_partner_id": string,"p_shares": number }; Returns: string
                           },
"add_qc_photo":
{ Args: { "p_file_id": string,"p_label"?: string,"p_work_item_id": string }; Returns: string
                           },
"adjust_stock":
{ Args: { "p_counted_quantity": number,"p_date"?: string,"p_material_id": string,"p_reason": string,"p_request_id": string,"p_total_value"?: number,"p_unit_id"?: string }; Returns: string
                           },
"apply_advance":
{ Args: { "p_agreement_id"?: string,"p_amount": number,"p_description"?: string,"p_document_date"?: string,"p_request_id": string,"p_supplier_id"?: string }; Returns: string
                           },
"apply_job_template":
{ Args: { "p_deliverable_id"?: string,"p_project_id": string,"p_template_id": string }; Returns: (string)[]
                           },
"approve_change_order":
{ Args: { "p_approved_at"?: string,"p_channel": string,"p_contact_name": string,"p_id": string,"p_note"?: string,"p_proof_file_id"?: string }; Returns: string
                           },
"archive_abandoned_uploads":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"archive_client":
{ Args: { "p_client_id": string,"p_reason": string }; Returns: undefined
                           },
"archive_job_template":
{ Args: { "p_archived"?: boolean,"p_template_id": string }; Returns: undefined
                           },
"assign_reviewer":
{ Args: { "p_reviewer_id": string,"p_work_item_id": string }; Returns: undefined
                           },
"bounce_cheque":
{ Args: { "p_document_id": string,"p_reason": string,"p_request_id": string }; Returns: undefined
                           },
"cancel_contractor_agreement":
{ Args: { "p_agreement_id": string,"p_reason": string }; Returns: undefined
                           },
"clear_cheque":
{ Args: { "p_cash_account_id": string,"p_cleared_on"?: string,"p_document_id": string,"p_request_id": string,"p_warning_reason"?: string }; Returns: undefined
                           },
"close_period":
{ Args: { "p_month": string }; Returns: undefined
                           },
"close_supplier_claim":
{ Args: { "p_claim_id": string,"p_note": string,"p_state": string }; Returns: undefined
                           },
"closing_checklist":
{ Args: { "p_month": string }; Returns: {
              "amount": number,"code": string,"items": number
            }[]
                           },
"confirm_delivery":
{ Args: { "p_delivered_on"?: string,"p_lines": Json,"p_note"?: string,"p_project_id": string,"p_proof_file_id"?: string,"p_recipient": string,"p_request_id": string }; Returns: string
                           },
"confirm_preflight":
{ Args: { "p_expected_updated_at": string,"p_work_item_id": string }; Returns: undefined
                           },
"convert_quotation_to_project":
{ Args: { "p_quotation_id": string }; Returns: string
                           },
"correct_partner_share":
{ Args: { "p_effective_from": string,"p_partner_id": string,"p_reason": string,"p_shares": number }; Returns: string
                           },
"create_change_order":
{ Args: { "p_description": string,"p_lines": Json,"p_project_id": string }; Returns: string
                           },
"create_client":
{ Args: { "p_address"?: string,"p_category"?: string,"p_contact_name"?: string,"p_email"?: string,"p_first_interaction_on"?: string,"p_name": string,"p_notes"?: string,"p_phone"?: string,"p_phone_alt"?: string }; Returns: string
                           },
"create_contractor_agreement":
{ Args: { "p_agreed_price": number,"p_contractor_id": string,"p_project_id": string,"p_request_id": string,"p_retention_percent"?: number,"p_scope": string }; Returns: string
                           },
"create_fixed_asset":
{ Args: { "p_acquired_on": string,"p_cost": number,"p_name": string,"p_notes"?: string }; Returns: string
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
"create_supplier_claim":
{ Args: { "p_amount"?: number,"p_description": string,"p_rejected_quantity": number,"p_supplier_id": string,"p_work_item_id"?: string }; Returns: string
                           },
"create_work_item":
{ Args: { "p_assignee_id"?: string,"p_contractor_id"?: string,"p_deliverable_id"?: string,"p_description"?: string,"p_due_date"?: string,"p_kind": string,"p_location"?: string,"p_notes"?: string,"p_photo_labels"?: (string)[],"p_priority"?: string,"p_project_id"?: string,"p_quantity"?: number,"p_reviewer_id"?: string,"p_spec"?: Json,"p_supervisor_id"?: string,"p_title": string }; Returns: string
                           },
"dashboard_money":
{ Args: { "p_from": string,"p_to": string }; Returns: {
              "available": number,"cheques_issued": number,"cheques_pending": number,"collected": number,"earned": number
            }[]
                           },
"dashboard_operations":
{ Args: { "p_from": string,"p_to": string }; Returns: Json
                           },
"expire_quotation":
{ Args: { "p_quotation_id": string }; Returns: undefined
                           },
"finalise_distribution":
{ Args: { "p_month": string,"p_request_id": string }; Returns: string
                           },
"find_client_duplicates":
{ Args: { "p_rows": Json }; Returns: {
              "client_id": string,"client_name": string,"client_number": string,"is_archived": boolean,"matched_on": string,"other_row": number,"row_no": number
            }[]
                           },
"generate_notifications":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"get_my_session":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"give_custody":
{ Args: { "p_amount": number,"p_cash_account_id": string,"p_description"?: string,"p_document_date"?: string,"p_employee_id": string,"p_method": string,"p_reference"?: string,"p_request_id": string,"p_warning_reason"?: string }; Returns: string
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
"issue_stock":
{ Args: { "p_date"?: string,"p_material_id": string,"p_note"?: string,"p_project_id": string,"p_quantity": number,"p_request_id": string,"p_unit_id"?: string }; Returns: string
                           },
"keep_project_deposit":
{ Args: { "p_amount"?: number,"p_project_id": string,"p_reason": string,"p_request_id": string }; Returns: string
                           },
"last_backup":
{ Args: Record<PropertyKey, never>; Returns: {
              "finished_at": string,"is_stale": boolean,"last_run_at": string,"last_run_note": string,"last_run_ok": boolean,"size_bytes": number
            }[]
                           },
"mark_all_read":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"mark_notification_read":
{ Args: { "p_id": string }; Returns: undefined
                           },
"normalize_arabic":
{ Args: { "p_text": string }; Returns: string
                           },
"normalize_phone":
{ Args: { "p_text": string }; Returns: string
                           },
"post_advance":
{ Args: { "p_agreement_id"?: string,"p_amount": number,"p_cash_account_id"?: string,"p_cheque_bank"?: string,"p_description"?: string,"p_document_date"?: string,"p_due_date"?: string,"p_method": string,"p_override_reason"?: string,"p_reference"?: string,"p_request_id": string,"p_supplier_id"?: string,"p_warning_reason"?: string }; Returns: string
                           },
"post_client_receipt":
{ Args: { "p_cash_account_id"?: string,"p_cheque_bank"?: string,"p_description"?: string,"p_document_date"?: string,"p_due_date"?: string,"p_lines": Json,"p_method": string,"p_reference"?: string,"p_request_id": string,"p_warning_reason"?: string }; Returns: string
                           },
"post_client_refund":
{ Args: { "p_amount": number,"p_cash_account_id": string,"p_description"?: string,"p_document_date"?: string,"p_method": string,"p_project_id": string,"p_reference"?: string,"p_request_id": string,"p_warning_reason"?: string }; Returns: string
                           },
"post_expense":
{ Args: { "p_cash_account_id": string,"p_description"?: string,"p_document_date"?: string,"p_lines": Json,"p_method": string,"p_reference"?: string,"p_request_id": string,"p_warning_reason"?: string }; Returns: string
                           },
"post_opening_balances":
{ Args: { "p_go_live_date": string,"p_lines": Json,"p_note"?: string,"p_request_id": string }; Returns: string
                           },
"post_other_income":
{ Args: { "p_amount": number,"p_cash_account_id": string,"p_description": string,"p_document_date"?: string,"p_method": string,"p_reference"?: string,"p_request_id": string }; Returns: string
                           },
"post_partner_capital":
{ Args: { "p_amount": number,"p_cash_account_id": string,"p_description"?: string,"p_document_date"?: string,"p_method": string,"p_partner_id": string,"p_reference"?: string,"p_request_id": string }; Returns: string
                           },
"post_partner_withdrawal":
{ Args: { "p_amount": number,"p_cash_account_id": string,"p_description"?: string,"p_document_date"?: string,"p_method": string,"p_partner_id": string,"p_reference"?: string,"p_request_id": string,"p_warning_reason"?: string }; Returns: string
                           },
"post_payment":
{ Args: { "p_agreement_id"?: string,"p_amount": number,"p_cash_account_id"?: string,"p_cheque_bank"?: string,"p_description"?: string,"p_document_date"?: string,"p_due_date"?: string,"p_method": string,"p_override_reason"?: string,"p_reference"?: string,"p_request_id": string,"p_supplier_id"?: string,"p_warning_reason"?: string }; Returns: string
                           },
"post_supplier_bill":
{ Args: { "p_description"?: string,"p_document_date"?: string,"p_due_date"?: string,"p_lines": Json,"p_reference"?: string,"p_request_id": string,"p_supplier_id": string,"p_warning_reason"?: string }; Returns: string
                           },
"preview_opening_balances":
{ Args: { "p_go_live_date": string,"p_lines": Json }; Returns: Json
                           },
"quotation_warnings":
{ Args: { "p_version_id": string }; Returns: (string)[]
                           },
"record_backup_run":
{ Args: { "p_manifest_sha256"?: string,"p_note"?: string,"p_ok": boolean,"p_size_bytes"?: number,"p_started_at": string }; Returns: string
                           },
"record_design_answer":
{ Args: { "p_answer": string,"p_approved_at"?: string,"p_channel"?: string,"p_contact_name"?: string,"p_note"?: string,"p_proof_file_id"?: string,"p_version_id": string }; Returns: string
                           },
"record_design_sent":
{ Args: { "p_sent_at"?: string,"p_version_id": string }; Returns: undefined
                           },
"record_login":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"record_printing_quantities":
{ Args: { "p_ordered": number,"p_received"?: number,"p_rejected"?: number,"p_work_item_id": string }; Returns: undefined
                           },
"refresh_my_notifications":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"reject_change_order":
{ Args: { "p_id": string,"p_reason": string }; Returns: undefined
                           },
"reject_quotation":
{ Args: { "p_quotation_id": string,"p_reason": string }; Returns: undefined
                           },
"release_retention":
{ Args: { "p_agreement_id": string,"p_amount": number,"p_deduction"?: number,"p_deduction_reason"?: string,"p_description"?: string,"p_document_date"?: string,"p_request_id": string }; Returns: string
                           },
"remove_qc_photo":
{ Args: { "p_photo_id": string }; Returns: undefined
                           },
"reopen_period":
{ Args: { "p_month": string,"p_reason": string }; Returns: undefined
                           },
"request_revision":
{ Args: { "p_note": string,"p_quotation_id": string }; Returns: undefined
                           },
"return_stock":
{ Args: { "p_date"?: string,"p_issue_id": string,"p_note"?: string,"p_quantity": number,"p_request_id": string,"p_unit_id"?: string }; Returns: string
                           },
"reverse_delivery":
{ Args: { "p_delivery_id": string,"p_reason": string,"p_request_id": string }; Returns: undefined
                           },
"reverse_depreciation":
{ Args: { "p_reason": string,"p_request_id": string,"p_run_id": string }; Returns: string
                           },
"reverse_distribution":
{ Args: { "p_distribution_id": string,"p_reason": string,"p_request_id": string }; Returns: string
                           },
"reverse_journal_entry":
{ Args: { "p_entry_id": string,"p_reason": string,"p_request_id": string }; Returns: string
                           },
"reverse_money_document":
{ Args: { "p_document_id": string,"p_reason": string,"p_request_id": string }; Returns: undefined
                           },
"reverse_opening_balances":
{ Args: { "p_opening_id": string,"p_reason": string,"p_request_id": string }; Returns: undefined
                           },
"review_qc":
{ Args: { "p_cycle_id": string,"p_decision": string,"p_reason"?: string }; Returns: undefined
                           },
"run_depreciation":
{ Args: { "p_month": string,"p_request_id": string }; Returns: string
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
"set_asset_useful_life":
{ Args: { "p_asset_id": string,"p_first_month": string,"p_months": number,"p_salvage_value"?: number }; Returns: undefined
                           },
"set_company_profile":
{ Args: { "p_address"?: string,"p_bank_details"?: string,"p_email"?: string,"p_logo_file_id"?: string,"p_name"?: string,"p_phone"?: string,"p_registration_no"?: string,"p_tax_no"?: string,"p_terms"?: string }; Returns: undefined
                           },
"set_division_rules":
{ Args: { "p_division": string,"p_min_charge"?: number,"p_min_margin_percent"?: number,"p_setup_charge"?: number }; Returns: undefined
                           },
"set_material_unit":
{ Args: { "p_factor": number,"p_material_id": string,"p_name": string }; Returns: string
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
"set_site_checklist":
{ Args: { "p_checklist": Json,"p_work_item_id": string }; Returns: undefined
                           },
"set_work_item_spec":
{ Args: { "p_artwork_version_id"?: string,"p_no_artwork_reason"?: string,"p_quantity": number,"p_spec": Json,"p_work_item_id": string }; Returns: undefined
                           },
"set_work_item_state":
{ Args: { "p_hold_reason"?: string,"p_note"?: string,"p_to": string,"p_work_item_id": string }; Returns: undefined
                           },
"settle_custody":
{ Args: { "p_cash_account_id"?: string,"p_description"?: string,"p_document_date"?: string,"p_employee_id": string,"p_lines": Json,"p_request_id": string,"p_warning_reason"?: string }; Returns: string
                           },
"split_by_shares":
{ Args: { "p_shares": (number)[],"p_total": number }; Returns: (number)[]
                           },
"submit_for_review":
{ Args: { "p_reviewer_id"?: string,"p_work_item_id": string }; Returns: string
                           },
"transfer_cash":
{ Args: { "p_amount": number,"p_description"?: string,"p_document_date"?: string,"p_from_cash_account_id": string,"p_reference"?: string,"p_request_id": string,"p_to_cash_account_id": string,"p_warning_reason"?: string }; Returns: string
                           },
"transfer_stock":
{ Args: { "p_date"?: string,"p_material_id": string,"p_note"?: string,"p_request_id": string,"p_to_location": string }; Returns: string
                           },
"unarchive_client":
{ Args: { "p_client_id": string }; Returns: undefined
                           },
"undo_cheque_clearance":
{ Args: { "p_document_id": string,"p_reason": string,"p_request_id": string }; Returns: undefined
                           },
"unwaive_deliverable_qc":
{ Args: { "p_deliverable_id": string,"p_reason": string }; Returns: undefined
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
"update_work_item":
{ Args: { "p_assignee_id"?: string,"p_contractor_id"?: string,"p_deliverable_id"?: string,"p_description"?: string,"p_due_date"?: string,"p_location"?: string,"p_notes"?: string,"p_photo_labels"?: (string)[],"p_priority"?: string,"p_supervisor_id"?: string,"p_title": string,"p_work_item_id": string }; Returns: undefined
                           },
"upsert_cash_account":
{ Args: { "p_id": string,"p_is_active": boolean,"p_name": string }; Returns: string
                           },
"upsert_contractor":
{ Args: { "p_id": string,"p_is_active"?: boolean,"p_name": string,"p_notes"?: string,"p_phone"?: string }; Returns: string
                           },
"upsert_expense_category":
{ Args: { "p_id": string,"p_is_active": boolean,"p_name": string }; Returns: string
                           },
"upsert_material":
{ Args: { "p_base_unit": string,"p_id": string,"p_is_active"?: boolean,"p_location"?: string,"p_min_level"?: number,"p_name": string,"p_notes"?: string }; Returns: string
                           },
"upsert_partner":
{ Args: { "p_id": string,"p_is_active": boolean,"p_name": string,"p_notes": string,"p_sort_order": number }; Returns: string
                           },
"upsert_supplier":
{ Args: { "p_id": string,"p_is_active"?: boolean,"p_name": string,"p_notes"?: string,"p_phone"?: string }; Returns: string
                           },
"waive_deliverable_qc":
{ Args: { "p_deliverable_id": string,"p_reason": string }; Returns: undefined
                           },
"waste_stock":
{ Args: { "p_date"?: string,"p_material_id": string,"p_note"?: string,"p_project_id"?: string,"p_quantity": number,"p_reason"?: string,"p_request_id": string,"p_unit_id"?: string }; Returns: string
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

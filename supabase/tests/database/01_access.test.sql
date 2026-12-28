begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create function pg_temp.mk_user(p_id uuid, p_name text) returns void language plpgsql as $$
begin
  insert into auth.users (id, email) values (p_id, p_name || '@users.invalid');
  insert into public.profiles (id, username, display_name_ar, must_change_password) values (p_id, p_name, 'مستخدم', false);
end $$;

select pg_temp.mk_user('00000000-0000-0000-0000-0000000000a1', 'active_one');
select pg_temp.mk_user('00000000-0000-0000-0000-0000000000a2', 'to_deactivate');
update public.profiles set is_active = false where id = '00000000-0000-0000-0000-0000000000a2';

-- Structural guarantees that also protect every later phase.
select is((select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity), 0::bigint,
  'every public table has RLS enabled');
select is((select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname in ('public', 'private') and c.relkind in ('r', 'v')
             and (has_table_privilege('anon', c.oid, 'select,insert,update,delete,truncate,references,trigger'))), 0::bigint,
  'anon has no privilege on any table or view');
select is((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public', 'private') and has_function_privilege('anon', p.oid, 'execute')), 0::bigint,
  'anon can execute no function');
select is((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'private' and has_function_privilege('authenticated', p.oid, 'execute')), 0::bigint,
  'browser role can execute no internal function');
select set_eq($$select p.proname::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and has_function_privilege('authenticated', p.oid, 'execute')$$,
  array['is_active_user', 'has_capability', 'reverse_journal_entry', 'close_period', 'reopen_period', 'split_by_shares',
    'get_my_session', 'record_login', 'set_setting', 'upsert_cash_account', 'upsert_expense_category', 'upsert_partner',
    'add_partner_share_version',
    -- batch A, clients and quotations
    'normalize_arabic', 'normalize_phone', 'create_client', 'update_client', 'archive_client', 'unarchive_client',
    'search_clients', 'create_quotation', 'save_quotation_draft', 'quotation_warnings', 'set_quotation_state',
    'send_quotation', 'request_revision', 'reject_quotation', 'expire_quotation', 'create_quotation_version',
    'accept_quotation', 'search_quotations', 'set_division_rules',
    -- batch A, projects
    'convert_quotation_to_project', 'update_project', 'set_project_lifecycle', 'create_change_order', 'approve_change_order',
    'reject_change_order', 'create_job_template', 'update_job_template', 'archive_job_template', 'global_search',
    -- batch B, part 0
    'withdraw_quotation', 'set_company_profile',
    -- batch B, files, work and quality control
    'create_work_item', 'update_work_item', 'set_work_item_spec', 'confirm_preflight', 'set_work_item_state',
    'record_printing_quantities', 'set_site_checklist', 'apply_job_template', 'add_design_version', 'record_design_sent',
    'record_design_answer', 'add_qc_photo', 'remove_qc_photo', 'assign_reviewer', 'submit_for_review', 'review_qc',
    -- batch B, money documents
    'upsert_supplier', 'upsert_contractor', 'create_contractor_agreement', 'cancel_contractor_agreement', 'post_client_receipt',
    'post_client_refund', 'post_supplier_bill', 'post_payment', 'post_advance', 'apply_advance', 'accept_contractor_work',
    'release_retention', 'give_custody', 'settle_custody', 'post_expense', 'post_other_income', 'post_partner_capital',
    'post_partner_withdrawal', 'transfer_cash', 'reverse_money_document', 'bounce_cheque', 'clear_cheque', 'undo_cheque_clearance',
    -- batch B, deliveries
    'confirm_delivery', 'reverse_delivery', 'keep_project_deposit',
    -- overnight, backup status
    'last_backup',
    -- overnight, dashboard and notifications
    'dashboard_money', 'dashboard_operations', 'refresh_my_notifications', 'mark_notification_read', 'mark_all_read',
    -- overnight, review fixes (QC waiver) and go-live data (opening balances, client duplicates)
    'waive_deliverable_qc', 'unwaive_deliverable_qc', 'preview_opening_balances', 'post_opening_balances',
    'reverse_opening_balances', 'find_client_duplicates',
    -- overnight, inventory
    'upsert_material', 'set_material_unit', 'issue_stock', 'return_stock', 'waste_stock', 'adjust_stock', 'transfer_stock',
    'create_supplier_claim', 'close_supplier_claim',
    -- overnight, profit, closing, distribution, assets
    'finalise_distribution', 'reverse_distribution', 'correct_partner_share', 'closing_checklist', 'create_fixed_asset',
    'set_asset_useful_life', 'run_depreciation', 'reverse_depreciation'],
  'browser role can execute only the intended public functions');
select is((select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'v' and not coalesce(c.reloptions @> array['security_invoker=true'], false)),
  0::bigint, 'every public view is security_invoker');
select is((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public', 'private') and p.prosecdef
             and not coalesce(p.proconfig @> array['search_path=""'], false)), 0::bigint,
  'every SECURITY DEFINER function pins search_path to empty');

-- 1. anon reads nothing and calls nothing.
set local role anon;
select throws_ok('select * from public.accounts', '42501', null, 'anon cannot read accounts');
select throws_ok('select * from public.profiles', '42501', null, 'anon cannot read profiles');
select throws_ok('select * from public.journal_lines', '42501', null, 'anon cannot read journal lines');
select throws_ok('select * from public.audit_logs', '42501', null, 'anon cannot read audit logs');
select throws_ok($$select public.has_capability('finance.view')$$, '42501', null, 'anon cannot call has_capability');
select throws_ok($$select public.split_by_shares(100, '{1,1}')$$, '42501', null, 'anon cannot call split_by_shares');
select throws_ok($$select public.close_period('2027-01-01')$$, '42501', null, 'anon cannot close a period');
reset role;

-- 2. a deactivated user with a valid token reads nothing.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select is((select count(*) from public.profiles), 0::bigint, 'deactivated user sees no profiles');
select is((select count(*) from public.accounts), 0::bigint, 'deactivated user sees no accounts');
select is((select count(*) from public.capabilities), 0::bigint, 'deactivated user sees no capabilities');
select is(public.is_active_user(), false, 'is_active_user is false for deactivated user');
select is(public.has_capability('finance.view'), false, 'has_capability is false for deactivated user');
select throws_ok($$select public.close_period('2027-01-01')$$, '42501', null, 'deactivated user cannot close a period');
reset role;

-- the active user can read, and sees all 13 capabilities.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is((select count(*) from public.accounts), 28::bigint, 'active user reads the chart of accounts');
select is((select count(*) from public.user_capabilities where user_id = '00000000-0000-0000-0000-0000000000a1'), 13::bigint,
  'new users receive all capabilities');

-- 5. no direct writes to ledger or audit tables for a normal user.
select throws_ok($$insert into public.journal_entries (entry_number, entry_date, period_id, request_id, payload_hash)
  values ('X', current_date, gen_random_uuid(), gen_random_uuid(), 'x')$$, '42501', null, 'cannot insert journal entry');
select throws_ok($$insert into public.journal_lines (entry_id, line_no, account_code, debit) values (gen_random_uuid(), 1, '1200', 1)$$,
  '42501', null, 'cannot insert journal line');
select throws_ok('update public.journal_entries set description = ''x''', '42501', null, 'cannot update journal entries');
select throws_ok('delete from public.journal_lines', '42501', null, 'cannot delete journal lines');
select throws_ok('truncate public.journal_lines', '42501', null, 'cannot truncate journal lines');
select throws_ok('delete from public.audit_logs', '42501', null, 'cannot delete audit logs');
select throws_ok('insert into public.audit_logs (action, entity, changes) values (''a'', ''b'', ''{}'')', '42501', null, 'cannot forge audit logs');
select throws_ok('update public.profiles set is_active = false', '42501', null, 'cannot update profiles directly');
select throws_ok('insert into public.document_counters values (''X'', 2027, 5)', '42501', null, 'cannot touch counters');
reset role;

-- even the table owner cannot rewrite history (needs real rows, or a row trigger never fires).
select private.post_journal_entry('00000000-0000-0000-0000-0000000000f1', 'setup', '[
  {"account":"1200","debit":100},{"account":"3900","credit":100}]'::jsonb);
set constraints all immediate; -- run the deferred balance checks now, so TRUNCATE reaches our own guard
select throws_ok('update public.journal_entries set description = ''x''', '42501', null, 'owner: update ledger entries blocked');
select throws_ok('delete from public.journal_lines', '42501', null, 'owner: delete ledger lines blocked');
select throws_ok('truncate public.journal_lines', '42501', null, 'owner: truncate ledger lines blocked');
select throws_ok('truncate public.audit_logs', '42501', null, 'owner: truncate audit blocked');

select * from finish();
rollback;

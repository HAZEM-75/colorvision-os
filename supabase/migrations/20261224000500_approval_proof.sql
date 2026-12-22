-- File proof on client approvals: accept_quotation and approve_change_order take an optional proof file.

drop function public.accept_quotation(uuid, text, text, timestamptz, text);
CREATE FUNCTION public.accept_quotation(p_quotation_id uuid, p_channel text, p_contact_name text, p_approved_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_note text DEFAULT NULL::text, p_proof_file_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_q public.quotations := private.lock_quotation(p_quotation_id);
  v_approval uuid;
begin
  if v_q.state <> 'sent' then
    raise exception 'illegal_transition: % to accepted', v_q.state using errcode = '55006';
  end if;
  if btrim(coalesce(p_note, '')) = '' and (now() at time zone 'Africa/Cairo')::date > (
    select valid_until from public.quotation_versions where quotation_id = p_quotation_id order by version_no desc limit 1) then
    raise exception 'note_required_after_validity: the validity date has passed, a note is required' using errcode = '22023';
  end if;
  v_approval := private.record_client_approval('quotation', p_quotation_id, p_channel, p_contact_name, p_approved_at, p_note, p_proof_file_id);
  update public.quotations set state = 'accepted', updated_at = now(), accepted_version_id = (
    select id from public.quotation_versions where quotation_id = p_quotation_id order by version_no desc limit 1)
  where id = p_quotation_id;
  return v_approval;
end $function$;

revoke execute on function public.accept_quotation(uuid, text, text, timestamptz, text, uuid) from public, anon;
grant execute on function public.accept_quotation(uuid, text, text, timestamptz, text, uuid) to authenticated;

drop function public.approve_change_order(uuid, text, text, timestamptz, text);
CREATE FUNCTION public.approve_change_order(p_id uuid, p_channel text, p_contact_name text, p_approved_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_note text DEFAULT NULL::text, p_proof_file_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_o public.change_orders := private.lock_change_order(p_id, 'approved');
  v_approval uuid;
  v_l public.change_order_lines;
  v_d public.project_deliverables;
begin
  if (select current_value from public.project_contract_value where project_id = v_o.project_id) + v_o.amount_delta < 0 then
    raise exception 'contract_value_negative: the contract value cannot go below zero' using errcode = '23514';
  end if;
  v_approval := private.record_client_approval('change_order', p_id, p_channel, p_contact_name, p_approved_at, p_note, p_proof_file_id);
  update public.change_orders set state = 'approved', approval_id = v_approval, decided_at = now(), decided_by = (select auth.uid())
  where id = p_id;

  for v_l in select * from public.change_order_lines where change_order_id = p_id order by line_no loop
    if v_l.kind = 'add' then
      insert into public.project_deliverables (project_id, deliverable_no, source, change_order_id, description,
        quantity, net_value, expected_cost)
      values (v_o.project_id,
        (select coalesce(max(deliverable_no), 0) + 1 from public.project_deliverables where project_id = v_o.project_id),
        'change_order', p_id, v_l.description, v_l.quantity_delta, v_l.amount_delta, v_l.expected_cost_delta);
    else
      select * into strict v_d from public.project_deliverables where id = v_l.deliverable_id for update;
      if v_d.quantity + v_l.quantity_delta < v_d.delivered_quantity then
        raise exception 'deliverable_below_delivered: line % would leave less than the delivered quantity', v_l.line_no
          using errcode = '23514';
      end if;
      if v_d.net_value + v_l.amount_delta < 0 then
        raise exception 'deliverable_value_negative: line % would leave a value below zero', v_l.line_no using errcode = '23514';
      end if;
      update public.project_deliverables set quantity = quantity + v_l.quantity_delta,
        net_value = net_value + v_l.amount_delta, expected_cost = expected_cost + v_l.expected_cost_delta
      where id = v_d.id;
    end if;
  end loop;
  perform private.reconcile_project(v_o.project_id, 'change_order', p_id);
  return v_approval;
end $function$;

revoke execute on function public.approve_change_order(uuid, text, text, timestamptz, text, uuid) from public, anon;
grant execute on function public.approve_change_order(uuid, text, text, timestamptz, text, uuid) to authenticated;

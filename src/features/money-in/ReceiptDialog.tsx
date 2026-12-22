import { useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { rpc, unwrap } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { formatMoney, parseMoney } from '../../lib/money';
import { useQuery } from '../../lib/useQuery';
import { useToast } from '../../components/Toast';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { DateField, Select, TextInput } from '../../components/Field';
import { MoneyInput } from '../../components/MoneyInput';
import { useWarningFlow } from '../money/warnings';
import { LIFECYCLE_LABEL } from '../projects/labels';
import { METHOD_OPTIONS, useCashAccounts } from './shared';

type Proj = {
  id: string;
  project_number: string;
  title: string;
  lifecycle: string;
};

export function useClients() {
  return useQuery(
    () =>
      unwrap<{ id: string; name: string }[]>(
        supabase.from('clients_list').select('id,name').order('name'),
      ),
    [],
  );
}

function useProjects(clientId: string) {
  return useQuery(
    () =>
      clientId
        ? unwrap<Proj[]>(
            supabase
              .from('projects')
              .select('id,project_number,title,lifecycle')
              .eq('client_id', clientId)
              .order('project_number'),
          )
        : Promise.resolve([] as Proj[]),
    [clientId],
  );
}

/** Mount only while open: the request id is created once per dialog and reused on every retry. */
export function ReceiptDialog({
  clientId: initialClient,
  onClose,
  onDone,
}: {
  clientId?: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const rid = useRef(crypto.randomUUID());
  const clients = useClients();
  const cash = useCashAccounts();
  const [clientId, setClientId] = useState(initialClient ?? '');
  const projects = useProjects(clientId);
  const [method, setMethod] = useState('cash');
  const [account, setAccount] = useState('');
  const [total, setTotal] = useState('');
  const [alloc, setAlloc] = useState<Record<string, string>>({});
  const [date, setDate] = useState('');
  const [ref, setRef] = useState('');
  const [bank, setBank] = useState('');
  const [due, setDue] = useState('');
  const [desc, setDesc] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const isCheque = method === 'cheque';
  const list = projects.data ?? [];
  const single = list.length === 1 ? list[0]! : null;

  const parsedTotal = parseMoney(total);
  const lines = list
    .map((p) => ({
      id: p.id,
      m: parseMoney(single ? total : (alloc[p.id] ?? '')),
    }))
    .filter((l) => l.m.ok);
  const sum = lines.reduce((s, l) => s + (l.m.ok ? l.m.piasters : 0n), 0n);

  const run = async (reason?: string) => {
    await rpc('post_client_receipt', {
      p_request_id: rid.current,
      p_lines: lines.map((l) => ({
        project_id: l.id,
        amount: Number(l.m.ok ? l.m.piasters : 0n),
      })),
      p_method: method,
      p_cash_account_id: isCheque ? null : account,
      p_document_date: date || null,
      p_reference: ref.trim() || null,
      p_cheque_bank: isCheque ? bank.trim() || null : null,
      p_due_date: isCheque ? due || null : null,
      p_description: desc.trim() || null,
      p_warning_reason: reason ?? null,
    });
    toast('تم تسجيل الإيصال');
    onDone();
    onClose();
  };
  const flow = useWarningFlow(run, (e) => setErr(errorMessage(e)));

  const submit = async () => {
    setErr('');
    if (!clientId) return setErr('اختار العميل');
    if (!parsedTotal.ok) return setErr('اكتب إجمالي المبلغ');
    if (!lines.length) return setErr('وزّع المبلغ على مشروع واحد على الأقل');
    if (sum !== parsedTotal.piasters)
      return setErr(
        `مجموع التوزيع ${formatMoney(sum)} لازم يساوي الإجمالي ${formatMoney(parsedTotal.piasters)}`,
      );
    if (isCheque && !ref.trim()) return setErr('اكتب رقم الشيك');
    if (!isCheque && !account) return setErr('اختار الخزنة أو الحساب');
    setBusy(true);
    try {
      await flow.start();
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Dialog
        open
        onClose={onClose}
        title="إيصال استلام من عميل"
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              إلغاء
            </Button>
            <Button disabled={busy} onClick={submit}>
              تسجيل
            </Button>
          </>
        }
      >
        <Select
          label="العميل"
          value={clientId}
          onChange={(v) => {
            setClientId(v);
            setAlloc({});
          }}
          options={(clients.data ?? []).map((c) => ({
            value: c.id,
            label: c.name,
          }))}
          placeholder="اختار العميل"
        />
        <Select
          label="طريقة الدفع"
          value={method}
          onChange={setMethod}
          options={METHOD_OPTIONS}
        />
        {!isCheque && (
          <Select
            label="الخزنة / الحساب"
            value={account}
            onChange={setAccount}
            options={(cash.data ?? []).map((a) => ({
              value: a.id,
              label: a.name,
            }))}
            placeholder="اختار"
          />
        )}
        {isCheque && (
          <>
            <p className="mb-2 rounded-ctl bg-warn-soft p-2 text-sm text-warn">
              الشيك مش بيتحسب فلوس مستلمة غير لما يتحصّل.
            </p>
            <TextInput
              label="رقم الشيك"
              value={ref}
              onChange={setRef}
              ltr
              required
            />
            <TextInput label="البنك" value={bank} onChange={setBank} />
            <DateField label="تاريخ الاستحقاق" value={due} onChange={setDue} />
          </>
        )}
        <MoneyInput
          label="إجمالي المبلغ"
          value={total}
          onChange={(t) => setTotal(t)}
          required
        />
        {clientId && (
          <fieldset className="mb-3 rounded-ctl border border-line p-2">
            <legend className="px-1 text-sm font-semibold">
              التوزيع على المشاريع
            </legend>
            {list.length === 0 && (
              <p className="text-sm text-muted">
                {projects.loading ? 'جاري التحميل…' : 'مفيش مشاريع للعميل ده'}
              </p>
            )}
            {single ? (
              <p className="text-sm">
                {single.project_number} · {single.title}:{' '}
                <b>
                  {parsedTotal.ok ? formatMoney(parsedTotal.piasters) : '—'}
                </b>
              </p>
            ) : (
              list.map((p) => (
                <MoneyInput
                  key={p.id}
                  label={`${p.project_number} · ${p.title} (${LIFECYCLE_LABEL[p.lifecycle] ?? p.lifecycle})`}
                  value={alloc[p.id] ?? ''}
                  onChange={(t) => setAlloc((o) => ({ ...o, [p.id]: t }))}
                />
              ))
            )}
            {!single && list.length > 0 && (
              <p className="text-xs text-muted">
                الموزّع: {formatMoney(sum)}
                {parsedTotal.ok && sum !== parsedTotal.piasters
                  ? ` · باقي ${formatMoney(parsedTotal.piasters - sum)}`
                  : ''}
              </p>
            )}
          </fieldset>
        )}
        <DateField
          label="تاريخ الإيصال (فاضي = النهارده)"
          value={date}
          onChange={setDate}
        />
        {!isCheque && (
          <TextInput
            label="رقم المرجع (اختياري)"
            value={ref}
            onChange={setRef}
            ltr
          />
        )}
        <TextInput label="ملاحظات" value={desc} onChange={setDesc} />
        {err && (
          <p role="alert" className="text-sm text-danger">
            {err}
          </p>
        )}
      </Dialog>
      {flow.dialog}
    </>
  );
}

export function RefundDialog({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const rid = useRef(crypto.randomUUID());
  const clients = useClients();
  const cash = useCashAccounts();
  const [clientId, setClientId] = useState('');
  const projects = useProjects(clientId);
  const [projectId, setProjectId] = useState('');
  const [method, setMethod] = useState('cash');
  const [account, setAccount] = useState('');
  const [amount, setAmount] = useState('');
  const [ref, setRef] = useState('');
  const [desc, setDesc] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (reason?: string) => {
    const m = parseMoney(amount);
    await rpc('post_client_refund', {
      p_request_id: rid.current,
      p_project_id: projectId,
      p_amount: Number(m.ok ? m.piasters : 0n),
      p_method: method,
      p_cash_account_id: account,
      p_reference: ref.trim() || null,
      p_description: desc.trim() || null,
      p_warning_reason: reason ?? null,
    });
    toast('تم تسجيل الرد');
    onDone();
    onClose();
  };
  const flow = useWarningFlow(run, (e) => setErr(errorMessage(e)));
  const submit = async () => {
    setErr('');
    if (!projectId) return setErr('اختار المشروع');
    if (!parseMoney(amount).ok) return setErr('اكتب المبلغ');
    if (!account) return setErr('اختار الخزنة أو الحساب');
    setBusy(true);
    try {
      await flow.start();
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Dialog
        open
        onClose={onClose}
        title="رد مبلغ لعميل"
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              إلغاء
            </Button>
            <Button disabled={busy} onClick={submit}>
              تسجيل
            </Button>
          </>
        }
      >
        <Select
          label="العميل"
          value={clientId}
          onChange={(v) => {
            setClientId(v);
            setProjectId('');
          }}
          options={(clients.data ?? []).map((c) => ({
            value: c.id,
            label: c.name,
          }))}
          placeholder="اختار العميل"
        />
        <Select
          label="المشروع"
          value={projectId}
          onChange={setProjectId}
          options={(projects.data ?? []).map((p) => ({
            value: p.id,
            label: `${p.project_number} · ${p.title}`,
          }))}
          placeholder="اختار المشروع"
        />
        <MoneyInput
          label="المبلغ"
          value={amount}
          onChange={setAmount}
          required
        />
        <Select
          label="طريقة الدفع"
          value={method}
          onChange={setMethod}
          options={METHOD_OPTIONS.filter((o) => o.value !== 'cheque')}
        />
        <Select
          label="الخزنة / الحساب"
          value={account}
          onChange={setAccount}
          options={(cash.data ?? []).map((a) => ({
            value: a.id,
            label: a.name,
          }))}
          placeholder="اختار"
        />
        <TextInput
          label="رقم المرجع (اختياري)"
          value={ref}
          onChange={setRef}
          ltr
        />
        <TextInput label="ملاحظات" value={desc} onChange={setDesc} />
        {err && (
          <p role="alert" className="text-sm text-danger">
            {err}
          </p>
        )}
      </Dialog>
      {flow.dialog}
    </>
  );
}

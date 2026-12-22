import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { rpc, unwrap } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { formatDateTime } from '../../lib/dates';
import { formatMoney, parseMoney, MONEY_ERROR_AR } from '../../lib/money';
import { useQuery } from '../../lib/useQuery';
import { useToast } from '../../components/Toast';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { DataTable } from '../../components/DataTable';
import { ConfirmWithReason } from '../../components/ConfirmWithReason';
import { MoneyInput } from '../../components/MoneyInput';
import { Select, TextArea, TextInput } from '../../components/Field';
import { StatusBadge } from '../../components/StatusBadge';
import { CHANNEL_OPTIONS } from '../quotations/labels';
import { CO_STATE_LABEL, CO_STATE_TONE, type Project } from './labels';

type CO = {
  id: string;
  change_number: string;
  description: string;
  amount_delta: number;
  expected_cost_delta: number;
  state: string;
  reject_reason: string | null;
  created_at: string;
};
const M = (n: number) => formatMoney(BigInt(n));

export function ChangeOrdersTab({
  project,
  onChanged,
}: {
  project: Project;
  onChanged: () => void;
}) {
  const toast = useToast();
  const active = project.lifecycle === 'active';
  const [creating, setCreating] = useState(false);
  const [approving, setApproving] = useState<CO | null>(null);
  const [rejecting, setRejecting] = useState<CO | null>(null);
  const res = useQuery(
    () =>
      unwrap<CO[]>(
        supabase
          .from('change_orders')
          .select('*')
          .eq('project_id', project.id)
          .order('change_no'),
      ),
    [project.id],
  );
  const done = () => {
    res.reload();
    onChanged();
  };

  return (
    <>
      {active && (
        <div className="mb-4">
          <Button onClick={() => setCreating(true)}>أمر تغيير جديد</Button>
        </div>
      )}
      <DataTable
        columns={[
          {
            key: 'n',
            header: 'الرقم',
            render: (c) => (
              <span className="ltr font-semibold">{c.change_number}</span>
            ),
          },
          {
            key: 'd',
            header: 'الوصف',
            render: (c) => (
              <span className="break-words">
                {c.description}
                {c.reject_reason && (
                  <span className="block text-xs text-muted">
                    سبب الرفض: {c.reject_reason}
                  </span>
                )}
              </span>
            ),
          },
          {
            key: 'a',
            header: 'فرق القيمة',
            numeric: true,
            render: (c) => <span className="ltr">{M(c.amount_delta)}</span>,
          },
          {
            key: 'e',
            header: 'فرق التكلفة المتوقعة',
            numeric: true,
            render: (c) => (
              <span className="ltr">{M(c.expected_cost_delta)}</span>
            ),
          },
          {
            key: 's',
            header: 'الحالة',
            render: (c) => (
              <StatusBadge tone={CO_STATE_TONE[c.state] ?? 'neutral'}>
                {CO_STATE_LABEL[c.state] ?? c.state}
              </StatusBadge>
            ),
          },
          {
            key: 'c',
            header: 'التاريخ',
            render: (c) => formatDateTime(c.created_at),
          },
          {
            key: 'x',
            header: '',
            render: (c) =>
              c.state === 'pending' ? (
                <span className="flex gap-2">
                  {active && (
                    <Button onClick={() => setApproving(c)}>
                      موافقة العميل
                    </Button>
                  )}
                  <Button variant="secondary" onClick={() => setRejecting(c)}>
                    رفض
                  </Button>
                </span>
              ) : null,
          },
        ]}
        rows={res.data ?? []}
        rowKey={(c) => c.id}
        loading={res.loading}
        error={res.error}
        onRetry={res.reload}
        emptyTitle="مفيش أوامر تغيير"
        emptyHint="أي زيادة أو نقص في الشغل بعد العقد بيتسجل هنا وبيحتاج موافقة العميل."
        page={0}
        pageSize={1000}
        total={res.data?.length ?? 0}
        onPageChange={() => undefined}
      />
      {creating && (
        <CreateDialog
          projectId={project.id}
          onClose={() => setCreating(false)}
          onDone={() => {
            setCreating(false);
            toast('تم تسجيل أمر التغيير');
            done();
          }}
        />
      )}
      {approving && (
        <ApproveDialog
          co={approving}
          onClose={() => setApproving(null)}
          onDone={() => {
            setApproving(null);
            toast('تم تسجيل الموافقة');
            done();
          }}
        />
      )}
      <ConfirmWithReason
        open={!!rejecting}
        title={`رفض ${rejecting?.change_number ?? ''}`}
        description="الرفض نهائي. لو محتاج تصحيح اعمل أمر تغيير جديد."
        confirmLabel="رفض"
        danger
        onClose={() => setRejecting(null)}
        onConfirm={async (reason) => {
          await rpc('reject_change_order', {
            p_id: rejecting!.id,
            p_reason: reason,
          });
          toast('تم الرفض');
          done();
        }}
      />
    </>
  );
}

function CreateDialog({
  projectId,
  onClose,
  onDone,
}: {
  projectId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState('0');
  const [cost, setCost] = useState('0');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const a = parseMoney(amount, { allowNegative: true });
    const c = parseMoney(cost, { allowNegative: true });
    if (!desc.trim()) return setErr('اكتب وصف التغيير');
    if (!a.ok) return setErr(`فرق القيمة: ${MONEY_ERROR_AR[a.reason]}`);
    if (!c.ok) return setErr(`فرق التكلفة: ${MONEY_ERROR_AR[c.reason]}`);
    setBusy(true);
    setErr('');
    try {
      await rpc('create_change_order', {
        p_project_id: projectId,
        p_description: desc.trim(),
        p_amount_delta: a.piasters.toString(),
        p_expected_cost_delta: c.piasters.toString(),
      });
      onDone();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title="أمر تغيير جديد"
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
      <p className="mb-3 text-xs text-muted">
        بعد التسجيل مينفعش يتعدّل. لو غلطت ارفضه واعمل غيره.
      </p>
      <TextArea label="وصف التغيير" value={desc} onChange={setDesc} required />
      <MoneyInput
        label="فرق القيمة"
        value={amount}
        onChange={(t) => setAmount(t)}
        allowNegative
        required
        hint="بالجنيه. اكتب ناقص قبل الرقم لو التغيير تخفيض، أو 0."
      />
      <MoneyInput
        label="فرق التكلفة المتوقعة"
        value={cost}
        onChange={(t) => setCost(t)}
        allowNegative
        required
        hint="بالجنيه. 0 لو مفيش فرق."
      />
      {err && (
        <p role="alert" className="text-sm text-danger">
          {err}
        </p>
      )}
    </Dialog>
  );
}

function ApproveDialog({
  co,
  onClose,
  onDone,
}: {
  co: CO;
  onClose: () => void;
  onDone: () => void;
}) {
  const [channel, setChannel] = useState('whatsapp');
  const [contact, setContact] = useState('');
  const [at, setAt] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setErr('');
    if (!contact.trim())
      return setErr('اكتب اسم الشخص اللي وافق من طرف العميل');
    let iso: string | null = null;
    if (at) {
      const d = new Date(at);
      if (Number.isNaN(d.getTime())) return setErr('وقت الموافقة غير صحيح');
      if (d.getTime() > Date.now())
        return setErr('وقت الموافقة مينفعش يكون في المستقبل');
      iso = d.toISOString();
    }
    setBusy(true);
    try {
      await rpc('approve_change_order', {
        p_id: co.id,
        p_channel: channel,
        p_contact_name: contact.trim(),
        p_approved_at: iso, // null = now
        p_note: note.trim() || null,
      });
      onDone();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title={`موافقة العميل على ${co.change_number}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button disabled={busy} onClick={submit}>
            تسجيل الموافقة
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm">
        فرق القيمة:{' '}
        <span className="ltr font-semibold">{M(co.amount_delta)}</span>
      </p>
      <Select
        label="وسيلة الموافقة"
        value={channel}
        options={CHANNEL_OPTIONS}
        onChange={setChannel}
        required
      />
      <TextInput
        label="اسم اللي وافق"
        value={contact}
        onChange={setContact}
        required
      />
      <TextInput
        label="وقت الموافقة"
        type="datetime-local"
        value={at}
        onChange={setAt}
        ltr
        hint="سيبه فاضي لو الموافقة دلوقتي"
      />
      <TextArea label="ملاحظة (اختياري)" value={note} onChange={setNote} />
      {err && (
        <p role="alert" className="text-sm text-danger">
          {err}
        </p>
      )}
    </Dialog>
  );
}

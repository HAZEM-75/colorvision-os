import { FileUploader } from '../../components/files/FileUploader';
import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { rpc, unwrap } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { formatDateTime } from '../../lib/dates';
import {
  formatMoney,
  parseMoney,
  toLatinDigits,
  MONEY_ERROR_AR,
} from '../../lib/money';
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
type Deliverable = {
  id: string;
  deliverable_no: number;
  description: string;
  quantity: number;
  delivered_quantity: number;
};
type COLine = {
  id: string;
  change_order_id: string;
  line_no: number;
  kind: string;
  description: string | null;
  deliverable_id: string | null;
  quantity_delta: number;
  amount_delta: number;
  expected_cost_delta: number;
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
  const lines = useQuery(async () => {
    const [ls, ds] = await Promise.all([
      unwrap<COLine[]>(
        supabase.from('change_order_lines').select('*').order('line_no'),
      ),
      unwrap<Deliverable[]>(
        supabase
          .from('project_deliverables')
          .select('*')
          .eq('project_id', project.id),
      ),
    ]);
    return { ls, ds };
  }, [project.id]);
  const done = () => {
    lines.reload();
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
                {(lines.data?.ls ?? [])
                  .filter((l) => l.change_order_id === c.id)
                  .map((l) => (
                    <span key={l.id} className="block text-xs text-muted">
                      {l.kind === 'add' ? 'جديد' : 'تعديل'}:{' '}
                      {l.description ||
                        lines.data?.ds.find((d) => d.id === l.deliverable_id)
                          ?.description ||
                        ''}{' '}
                      · كمية {l.quantity_delta} · قيمة {M(l.amount_delta)}
                    </span>
                  ))}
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

type LineDraft = {
  key: number;
  kind: 'add' | 'adjust';
  description: string;
  quantity: string; // add: quantity; adjust: quantity change (may be negative)
  unitPrice: string;
  amount: string; // adjust: amount change
  cost: string; // add: expected cost; adjust: expected cost change
  deliverableId: string;
};
let lineSeq = 0;
const blankLine = (): LineDraft => ({
  key: ++lineSeq,
  kind: 'add',
  description: '',
  quantity: '1',
  unitPrice: '0',
  amount: '0',
  cost: '0',
  deliverableId: '',
});

/** Signed decimal text (up to 3 decimals) -> number, or null. */
function parseQty(text: string): number | null {
  const t = toLatinDigits(text).trim().replace('٫', '.');
  return /^-?\d+(\.\d{1,3})?$/.test(t) ? Number(t) : null;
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
  const [lines, setLines] = useState<LineDraft[]>([blankLine()]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const dels = useQuery(
    () =>
      unwrap<Deliverable[]>(
        supabase
          .from('project_deliverables')
          .select('*')
          .eq('project_id', projectId)
          .order('deliverable_no'),
      ),
    [projectId],
  );
  const patch = (key: number, p: Partial<LineDraft>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...p } : l)));

  /** Builds the payload and the preview total; returns an Arabic error text instead when a line is invalid. */
  const build = (): { payload: unknown[]; total: bigint } | string => {
    const payload: unknown[] = [];
    let total = 0n;
    for (const [i, l] of lines.entries()) {
      const at = `بند ${i + 1}: `;
      const q = parseQty(l.quantity);
      const c = parseMoney(l.cost, { allowNegative: l.kind === 'adjust' });
      if (!c.ok) return at + `التكلفة: ${MONEY_ERROR_AR[c.reason]}`;
      if (l.kind === 'add') {
        const p = parseMoney(l.unitPrice);
        if (!l.description.trim()) return at + 'اكتب وصف البند';
        if (q === null || q <= 0) return at + 'الكمية لازم تكون أكبر من صفر';
        if (!p.ok) return at + `سعر الوحدة: ${MONEY_ERROR_AR[p.reason]}`;
        total += BigInt(Math.round(q * Number(p.piasters)));
        payload.push({
          kind: 'add',
          description: l.description.trim(),
          quantity: q,
          unit_price: Number(p.piasters),
          expected_cost: Number(c.piasters),
        });
      } else {
        const a = parseMoney(l.amount, { allowNegative: true });
        if (!l.deliverableId) return at + 'اختار البند من العقد';
        if (q === null) return at + 'تغيير الكمية غير صحيح';
        if (!a.ok) return at + `تغيير القيمة: ${MONEY_ERROR_AR[a.reason]}`;
        if (q === 0 && a.piasters === 0n)
          return at + 'لازم تغيّر الكمية أو القيمة';
        total += a.piasters;
        payload.push({
          kind: 'adjust',
          deliverable_id: l.deliverableId,
          quantity_delta: q,
          amount_delta: Number(a.piasters),
          expected_cost_delta: Number(c.piasters),
          ...(l.description.trim()
            ? { description: l.description.trim() }
            : {}),
        });
      }
    }
    return { payload, total };
  };
  const built = build();

  const submit = async () => {
    if (!desc.trim()) return setErr('اكتب وصف التغيير');
    if (typeof built === 'string') return setErr(built);
    setBusy(true);
    setErr('');
    try {
      await rpc('create_change_order', {
        p_project_id: projectId,
        p_description: desc.trim(),
        p_lines: built.payload as never,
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
      {lines.map((l, i) => (
        <fieldset
          key={l.key}
          className="mb-3 rounded-ctl border border-line p-3"
        >
          <legend className="px-1 text-sm font-semibold">بند {i + 1}</legend>
          <Select
            label="النوع"
            value={l.kind}
            options={[
              { value: 'add', label: 'بند جديد' },
              { value: 'adjust', label: 'تعديل بند في العقد' },
            ]}
            onChange={(v) => patch(l.key, { kind: v as LineDraft['kind'] })}
          />
          {l.kind === 'adjust' && (
            <Select
              label="البند"
              value={l.deliverableId}
              placeholder="اختار"
              options={(dels.data ?? []).map((d) => ({
                value: d.id,
                label: `${d.deliverable_no}. ${d.description} (كمية ${d.quantity}، متسلّم ${d.delivered_quantity})`,
              }))}
              onChange={(v) => patch(l.key, { deliverableId: v })}
              required
            />
          )}
          <TextInput
            label={l.kind === 'add' ? 'وصف البند' : 'ملاحظة (اختياري)'}
            value={l.description}
            onChange={(v) => patch(l.key, { description: v })}
            required={l.kind === 'add'}
          />
          <TextInput
            label={l.kind === 'add' ? 'الكمية' : 'تغيير الكمية'}
            value={l.quantity}
            onChange={(v) => patch(l.key, { quantity: v })}
            ltr
            inputMode="decimal"
            hint={
              l.kind === 'adjust' ? 'ناقص قبل الرقم للتخفيض، أو 0' : undefined
            }
          />
          {l.kind === 'add' ? (
            <MoneyInput
              label="سعر الوحدة"
              value={l.unitPrice}
              onChange={(t) => patch(l.key, { unitPrice: t })}
              required
            />
          ) : (
            <MoneyInput
              label="تغيير القيمة"
              value={l.amount}
              onChange={(t) => patch(l.key, { amount: t })}
              allowNegative
              required
              hint="بالجنيه. ناقص قبل الرقم للتخفيض، أو 0."
            />
          )}
          <MoneyInput
            label={
              l.kind === 'add'
                ? 'التكلفة المتوقعة للبند'
                : 'تغيير التكلفة المتوقعة'
            }
            value={l.cost}
            onChange={(t) => patch(l.key, { cost: t })}
            allowNegative={l.kind === 'adjust'}
            required
            hint="0 معناها التكلفة غير مسجلة."
          />
          {lines.length > 1 && (
            <Button
              variant="ghost"
              onClick={() =>
                setLines((ls) => ls.filter((x) => x.key !== l.key))
              }
            >
              حذف البند
            </Button>
          )}
        </fieldset>
      ))}
      <Button
        variant="secondary"
        onClick={() => setLines((ls) => [...ls, blankLine()])}
      >
        إضافة بند
      </Button>
      <p className="my-3 text-sm font-semibold">
        إجمالي فرق القيمة:{' '}
        <span className="ltr">
          {typeof built === 'string' ? '—' : formatMoney(built.total)}
        </span>
      </p>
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
  const [proofId, setProofId] = useState<string | null>(null);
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
        p_proof_file_id: proofId,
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
      <FileUploader
        kind="proof"
        label="إضافة إثبات (صورة أو ملف) اختياري"
        accept="image/*,application/pdf"
        onFile={(id) => setProofId(id)}
      />
      {err && (
        <p role="alert" className="text-sm text-danger">
          {err}
        </p>
      )}
    </Dialog>
  );
}

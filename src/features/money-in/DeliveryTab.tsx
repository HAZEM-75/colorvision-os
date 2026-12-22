import { useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { rpc, unwrap } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { formatDate } from '../../lib/dates';
import { useAuth } from '../../lib/auth';
import { useQuery } from '../../lib/useQuery';
import { useToast } from '../../components/Toast';
import { Button } from '../../components/Button';
import { StatusBadge } from '../../components/StatusBadge';
import { DateField, TextInput } from '../../components/Field';
import { LoadingState, ErrorState } from '../../components/States';
import { FileUploader } from '../../components/files/FileUploader';
import { ReasonRpc } from './shared';
import type { Project } from '../projects/labels';

type Del = {
  id: string;
  description: string;
  quantity: number;
  delivered_quantity: number;
  unit_label: string | null;
};
type Delivery = {
  id: string;
  delivery_number: string;
  delivered_on: string;
  recipient: string;
  state: string;
  note: string | null;
  reversal_reason: string | null;
};
type Line = { delivery_id: string; deliverable_id: string; quantity: number };

const QTY = /^\d+(\.\d{1,3})?$/;
// Quantities are numeric(,3): round the subtraction so 0.1+0.2 style noise never shows.
const remaining = (d: Del) =>
  Math.round((d.quantity - d.delivered_quantity) * 1000) / 1000;

export function DeliveryTab({
  project,
  onChanged,
}: {
  project: Project;
  onChanged: () => void;
}) {
  const { can } = useAuth();
  const [version, setVersion] = useState(0);
  const [reversing, setReversing] = useState<Delivery | null>(null);
  const res = useQuery(async () => {
    const dels = await unwrap<Del[]>(
      supabase
        .from('project_deliverables')
        .select('id,description,quantity,delivered_quantity,unit_label')
        .eq('project_id', project.id)
        .order('deliverable_no'),
    );
    const deliveries = await unwrap<Delivery[]>(
      supabase
        .from('project_deliveries')
        .select(
          'id,delivery_number,delivered_on,recipient,state,note,reversal_reason',
        )
        .eq('project_id', project.id)
        .order('created_at', { ascending: false }),
    );
    const lines = deliveries.length
      ? await unwrap<Line[]>(
          supabase
            .from('project_delivery_lines')
            .select('delivery_id,deliverable_id,quantity')
            .in(
              'delivery_id',
              deliveries.map((d) => d.id),
            ),
        )
      : [];
    return { dels, deliveries, lines };
  }, [project.id, version]);
  if (res.loading) return <LoadingState />;
  if (res.error || !res.data)
    return <ErrorState message={res.error ?? ''} onRetry={res.reload} />;
  const { dels, deliveries, lines } = res.data;
  const refresh = () => {
    setVersion((v) => v + 1);
    onChanged();
  };
  const name = (id: string) =>
    dels.find((d) => d.id === id)?.description ?? '…';

  return (
    <div className="space-y-6">
      {project.lifecycle === 'active' && can('delivery.confirm') && (
        <DeliveryForm project={project} dels={dels} onDone={refresh} />
      )}
      <section>
        <h2 className="mb-2 font-bold">سجل التسليمات</h2>
        {deliveries.length === 0 && (
          <p className="text-sm text-muted">لسه ما اتسلمش حاجة.</p>
        )}
        <ul className="space-y-2">
          {deliveries.map((d) => (
            <li
              key={d.id}
              className="rounded-card border border-line bg-surface p-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="ltr font-semibold">{d.delivery_number}</span>
                <span className="text-sm">{formatDate(d.delivered_on)}</span>
                <span className="text-sm">المستلم: {d.recipient}</span>
                <StatusBadge tone={d.state === 'posted' ? 'ok' : 'neutral'}>
                  {d.state === 'posted' ? 'مسجّل' : 'معكوس'}
                </StatusBadge>
                {d.state === 'posted' && can('delivery.confirm') && (
                  <Button variant="ghost" onClick={() => setReversing(d)}>
                    عكس التسليم
                  </Button>
                )}
              </div>
              <ul className="mt-1 text-sm text-muted">
                {lines
                  .filter((l) => l.delivery_id === d.id)
                  .map((l) => (
                    <li key={l.deliverable_id}>
                      {name(l.deliverable_id)}: {l.quantity}
                    </li>
                  ))}
              </ul>
              {d.note && <p className="text-sm">{d.note}</p>}
              {d.reversal_reason && (
                <p className="text-sm text-danger">
                  سبب العكس: {d.reversal_reason}
                </p>
              )}
            </li>
          ))}
        </ul>
      </section>
      {reversing && (
        <ReasonRpc
          title={`عكس التسليم ${reversing.delivery_number}`}
          confirmLabel="اعكس التسليم"
          danger
          fn="reverse_delivery"
          args={{ p_delivery_id: reversing.id }}
          onClose={() => setReversing(null)}
          onDone={refresh}
        />
      )}
    </div>
  );
}

function DeliveryForm({
  project,
  dels,
  onDone,
}: {
  project: Project;
  dels: Del[];
  onDone: () => void;
}) {
  const toast = useToast();
  // One id per form; it is replaced only after a successful post, so retries and double clicks reuse it.
  const rid = useRef(crypto.randomUUID());
  const [qty, setQty] = useState<Record<string, string>>({});
  const [recipient, setRecipient] = useState('');
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');
  const [proof, setProof] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const open = dels.filter((d) => remaining(d) > 0);

  const submit = async () => {
    setErr('');
    const lines: { deliverable_id: string; quantity: number }[] = [];
    for (const d of open) {
      const t = (qty[d.id] ?? '').trim();
      if (!t) continue;
      if (!QTY.test(t) || Number(t) <= 0)
        return setErr(`كمية غير صحيحة في: ${d.description}`);
      if (Number(t) > remaining(d))
        return setErr(`الكمية أكبر من المتبقي في: ${d.description}`);
      lines.push({ deliverable_id: d.id, quantity: Number(t) });
    }
    if (!lines.length) return setErr('اكتب كمية بند واحد على الأقل');
    if (!recipient.trim()) return setErr('اكتب اسم المستلم');
    setBusy(true);
    try {
      await rpc('confirm_delivery', {
        p_request_id: rid.current,
        p_project_id: project.id,
        p_lines: lines,
        p_recipient: recipient.trim(),
        p_delivered_on: date || null,
        p_proof_file_id: proof,
        p_note: note.trim() || null,
      });
      rid.current = crypto.randomUUID();
      toast('تم تأكيد التسليم');
      setQty({});
      setRecipient('');
      setNote('');
      setProof(null);
      onDone();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-card border border-line bg-surface p-4">
      <h2 className="mb-3 font-bold">تسليم جديد</h2>
      {open.length === 0 ? (
        <p className="text-sm text-muted">كل البنود اتسلمت.</p>
      ) : (
        <>
          {open.map((d) => (
            <TextInput
              key={d.id}
              label={`${d.description} (المتبقي ${remaining(d)}${d.unit_label ? ' ' + d.unit_label : ''} من ${d.quantity})`}
              value={qty[d.id] ?? ''}
              onChange={(v) => setQty((o) => ({ ...o, [d.id]: v }))}
              inputMode="decimal"
              ltr
              placeholder="0"
            />
          ))}
          <TextInput
            label="المستلم"
            value={recipient}
            onChange={setRecipient}
            required
          />
          <DateField
            label="تاريخ التسليم (فاضي = النهارده)"
            value={date}
            onChange={setDate}
          />
          <TextInput label="ملاحظة" value={note} onChange={setNote} />
          <FileUploader
            kind="proof"
            accept="image/*,application/pdf"
            label={proof ? 'تغيير إثبات التسليم' : 'إثبات التسليم (اختياري)'}
            onFile={(id) => setProof(id)}
          />
          {err && (
            <p
              role="alert"
              className="mb-2 rounded-ctl bg-danger-soft p-2 text-sm font-semibold text-danger"
            >
              {err}
            </p>
          )}
          <Button disabled={busy} onClick={submit}>
            تأكيد التسليم
          </Button>
        </>
      )}
    </section>
  );
}

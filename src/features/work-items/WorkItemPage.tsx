import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { supabase } from '../../lib/supabase';
import { rpc, unwrap } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { formatDate } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { useQuery } from '../../lib/useQuery';
import { Button } from '../../components/Button';
import { ConfirmWithReason } from '../../components/ConfirmWithReason';
import { Dialog } from '../../components/Dialog';
import { Select, TextArea } from '../../components/Field';
import { PageHeader } from '../../components/PageHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { ErrorState, LoadingState } from '../../components/States';
import { useToast } from '../../components/Toast';
import { PRIORITY_LABEL } from '../projects/labels';
import { QcPanel } from '../qc/QcPanel';
import { DesignPanel } from './DesignPanel';
import { PreflightPanel } from './PreflightPanel';
import { PrintingPanel } from './PrintingPanel';
import { SitePanel } from './SitePanel';
import { WorkItemForm } from './WorkItemForm';
import {
  HOLD_LABEL,
  HOLD_OPTIONS,
  KIND_LABEL,
  STATE_LABEL,
  STATE_TONE,
  nextStates,
  warningLabel,
  type WorkItemRow,
} from './labels';

export type WorkItem = {
  id: string;
  kind: string;
  title: string;
  description: string | null;
  notes: string | null;
  location: string | null;
  project_id: string | null;
  deliverable_id: string | null;
  assignee_id: string | null;
  supervisor_id: string | null;
  contractor_id: string | null;
  reviewer_id: string | null;
  priority: string;
  due_date: string | null;
  quantity: number | null;
  spec: unknown;
  spec_confirmed_at: string | null;
  artwork_version_id: string | null;
  no_artwork_reason: string | null;
  site_checklist: unknown;
  ordered_quantity: number | null;
  received_quantity: number | null;
  rejected_quantity: number | null;
  hold_note: string | null;
  cancel_reason: string | null;
  expected_cost_lines: unknown;
  updated_at: string;
};
type CostLine = {
  description: string;
  quantity: number;
  unit_label?: string;
  unit_price: number;
  price_date: string;
};

export function WorkItemPage() {
  const { id = '' } = useParams();
  const toast = useToast();
  const res = useQuery(async () => {
    const [row, item] = await Promise.all([
      unwrap<WorkItemRow>(
        supabase.from('work_items_list').select('*').eq('id', id).single(),
      ),
      unwrap<WorkItem>(
        supabase.from('work_items').select('*').eq('id', id).single(),
      ),
    ]);
    return { row, item };
  }, [id]);
  const [edit, setEdit] = useState(false);
  const [hold, setHold] = useState(false);
  const [holdReason, setHoldReason] = useState('');
  const [holdNote, setHoldNote] = useState('');
  const [cancel, setCancel] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  // Keep the panels mounted while refreshing the same item (photo uploads, unsaved text).
  if (res.loading && res.data?.item.id !== id) return <LoadingState />;
  if (res.error || !res.data)
    return (
      <ErrorState
        message={res.error ?? 'أمر الشغل غير موجود'}
        onRetry={res.reload}
      />
    );
  const { row, item } = res.data;
  const reload = res.reload;

  const move = async (to: string, extra: Record<string, unknown> = {}) => {
    setBusy(true);
    setErr('');
    try {
      await rpc('set_work_item_state', {
        p_work_item_id: id,
        p_to: to,
        ...extra,
      });
      toast('اتغيّرت الحالة', 'ok');
      setHold(false);
      reload();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const onMove = (to: string) => {
    setErr('');
    if (to === 'on_hold') setHold(true);
    else if (to === 'cancelled') setCancel(true);
    else move(to);
  };
  const costLines = (
    Array.isArray(item.expected_cost_lines) ? item.expected_cost_lines : []
  ) as CostLine[];
  const pf = item.kind === 'printing' || item.kind === 'execution';

  return (
    <>
      <PageHeader
        title={row.title}
        subtitle={KIND_LABEL[row.kind]}
        actions={
          <>
            <StatusBadge tone={STATE_TONE[row.state] ?? 'neutral'}>
              {STATE_LABEL[row.state] ?? row.state}
              {row.state === 'on_hold' && row.hold_reason
                ? ` (${HOLD_LABEL[row.hold_reason] ?? row.hold_reason})`
                : ''}
            </StatusBadge>
            {row.is_overdue && <StatusBadge tone="danger">متأخر</StatusBadge>}
          </>
        }
      />
      <div className="mb-4 grid gap-1 text-sm text-muted sm:grid-cols-2">
        {row.project_id && (
          <p>
            المشروع:{' '}
            <Link
              className="font-semibold text-brand underline"
              to={`/projects/${row.project_id}`}
            >
              {row.project_number} · {row.project_title}
            </Link>
          </p>
        )}
        {row.client_name && <p>العميل: {row.client_name}</p>}
        {row.deliverable_no != null && (
          <p>
            بند العقد: {row.deliverable_no}. {row.deliverable_description}
          </p>
        )}
        <p>المسؤول: {row.assignee_name ?? '—'}</p>
        <p>المشرف: {row.supervisor_name ?? '—'}</p>
        <p>المراجع: {row.reviewer_name ?? '—'}</p>
        <p>الموعد: {row.due_date ? formatDate(row.due_date) : '—'}</p>
        <p>الأولوية: {PRIORITY_LABEL[row.priority] ?? row.priority}</p>
        {item.location && <p>الموقع: {item.location}</p>}
        {item.quantity != null && <p>الكمية: {item.quantity}</p>}
      </div>
      {item.description && <p className="mb-2 text-sm">{item.description}</p>}
      {item.notes && <p className="mb-2 text-sm text-muted">{item.notes}</p>}
      {item.hold_note && row.state === 'on_hold' && (
        <p className="mb-2 text-sm text-muted">سبب الإيقاف: {item.hold_note}</p>
      )}
      {item.cancel_reason && row.state === 'cancelled' && (
        <p className="mb-2 text-sm text-muted">
          سبب الإلغاء: {item.cancel_reason}
        </p>
      )}

      <div className="mb-6 flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => setEdit(true)}>
          تعديل البيانات
        </Button>
        {nextStates(row.state, row.kind, !!row.deliverable_id).map((s) => (
          <Button
            key={s}
            variant={s === 'cancelled' ? 'danger' : 'secondary'}
            disabled={busy}
            onClick={() => onMove(s)}
          >
            {s === 'cancelled' ? 'إلغاء' : `نقل إلى «${STATE_LABEL[s]}»`}
          </Button>
        ))}
      </div>
      {err && (
        <p role="alert" className="mb-4 text-sm text-danger">
          {err}
        </p>
      )}

      {pf && <PreflightPanel row={row} item={item} onChanged={reload} />}
      {item.kind === 'printing' && (
        <PrintingPanel item={item} onChanged={reload} />
      )}
      {item.kind === 'execution' && (
        <SitePanel row={row} item={item} onChanged={reload} />
      )}
      {item.kind === 'design' && (
        <DesignPanel workItemId={id} onChanged={reload} />
      )}
      {row.requires_qc && (
        <QcPanel key={row.state} workItemId={id} onChanged={reload} />
      )}

      {costLines.length > 0 && (
        <section className="mb-6 rounded-card border border-line bg-surface p-4">
          <h2 className="mb-1 font-bold">التكلفة المتوقعة من القالب</h2>
          <p className="mb-2 text-xs text-muted">
            تقدير مش تكلفة فعلية. كل سعر بتاريخه.
          </p>
          <ul className="space-y-1 text-sm">
            {costLines.map((c, i) => (
              <li key={i}>
                {c.description} · {c.quantity} {c.unit_label ?? ''} · سعر{' '}
                {formatMoney(BigInt(c.unit_price))} بتاريخ{' '}
                {formatDate(c.price_date)}
              </li>
            ))}
          </ul>
        </section>
      )}
      {(row.site_warnings?.length ?? 0) > 0 && item.kind !== 'execution' && (
        <p className="text-sm text-warn">
          {row.site_warnings!.map(warningLabel).join('، ')}
        </p>
      )}

      <Dialog
        open={edit}
        onClose={() => setEdit(false)}
        title="تعديل أمر الشغل"
      >
        <WorkItemForm
          workItemId={id}
          init={{
            kind: item.kind,
            title: item.title,
            project_id: item.project_id ?? '',
            deliverable_id: item.deliverable_id ?? '',
            description: item.description ?? '',
            notes: item.notes ?? '',
            location: item.location ?? '',
            priority: item.priority,
            due_date: item.due_date ?? '',
            assignee_id: item.assignee_id ?? '',
            supervisor_id: item.supervisor_id ?? '',
            contractor_id: item.contractor_id ?? '',
            reviewer_id: item.reviewer_id ?? '',
          }}
          onSaved={() => {
            setEdit(false);
            toast('اتحفظت التعديلات', 'ok');
            reload();
          }}
          onCancel={() => setEdit(false)}
        />
      </Dialog>
      <Dialog
        open={hold}
        onClose={() => setHold(false)}
        title="إيقاف أمر الشغل"
        footer={
          <>
            <Button variant="secondary" onClick={() => setHold(false)}>
              إلغاء
            </Button>
            <Button
              disabled={busy || !holdReason}
              onClick={() =>
                move('on_hold', {
                  p_hold_reason: holdReason,
                  p_note: holdNote.trim() || null,
                })
              }
            >
              إيقاف
            </Button>
          </>
        }
      >
        <Select
          label="سبب الإيقاف"
          value={holdReason}
          placeholder="اختار"
          onChange={setHoldReason}
          options={HOLD_OPTIONS}
          required
        />
        <TextArea label="ملاحظة" value={holdNote} onChange={setHoldNote} />
      </Dialog>
      <ConfirmWithReason
        open={cancel}
        danger
        title="إلغاء أمر الشغل"
        confirmLabel="إلغاء الأمر"
        onClose={() => setCancel(false)}
        onConfirm={(reason) =>
          rpc('set_work_item_state', {
            p_work_item_id: id,
            p_to: 'cancelled',
            p_note: reason,
          }).then(() => reload())
        }
      />
    </>
  );
}

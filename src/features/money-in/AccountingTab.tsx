import { useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { rpc, unwrap } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { formatMoney, parseMoney } from '../../lib/money';
import { useAuth } from '../../lib/auth';
import { useQuery } from '../../lib/useQuery';
import { useToast } from '../../components/Toast';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { StatusBadge } from '../../components/StatusBadge';
import { TextArea } from '../../components/Field';
import { MoneyInput } from '../../components/MoneyInput';
import { LoadingState, ErrorState } from '../../components/States';
import { big } from './shared';
import type { Project } from '../projects/labels';

type Acc = {
  contract_value: number | null;
  received: number | null;
  outstanding: number | null;
  cheques_pending: number;
  deposit: number;
  expected_cost: number;
  actual_cost: number;
  cost_suppliers: number;
  cost_contractors: number;
  cost_custody: number;
  cost_direct: number;
  gross_profit: number | null;
  is_provisional: boolean | null;
};

export function AccountingTab({
  project,
  onChanged,
}: {
  project: Project;
  onChanged: () => void;
}) {
  const { can } = useAuth();
  const [keeping, setKeeping] = useState(false);
  const res = useQuery(
    async () =>
      (
        await unwrap<Acc[]>(
          supabase
            .from('project_accounting')
            .select('*')
            .eq('project_id', project.id),
        )
      )[0] ?? null,
    [project.id],
  );
  if (res.loading) return <LoadingState />;
  if (res.error) return <ErrorState message={res.error} onRetry={res.reload} />;
  const a = res.data;
  if (!a)
    return (
      <p role="status" className="rounded-card border border-line p-4 text-sm">
        مفيش صلاحية لعرض حسابات المشروع.
      </p>
    );
  const m = (n: number | null) => formatMoney(big(n));
  const cell = (label: string, v: string, note?: string) => (
    <div className="rounded-card border border-line bg-surface p-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="ltr text-start text-lg font-bold">{v}</dd>
      {note && <p className="text-xs text-muted">{note}</p>}
    </div>
  );
  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cell('قيمة العقد', m(a.contract_value))}
        {cell('المستلم فعلاً (محصّل)', m(a.received))}
        {cell('المتبقي على العميل', m(a.outstanding))}
        {cell(
          'شيكات لسه ما اتحصّلتش',
          m(a.cheques_pending),
          'مش محسوبة ضمن المستلم',
        )}
        {cell('التكلفة المتوقعة', m(a.expected_cost))}
        {cell('التكلفة الفعلية', m(a.actual_cost))}
      </dl>
      <section>
        <h2 className="mb-2 font-bold">التكلفة الفعلية حسب النوع</h2>
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {cell('موردين', m(a.cost_suppliers))}
          {cell('مقاولين', m(a.cost_contractors))}
          {cell('عهد', m(a.cost_custody))}
          {cell('مصروفات مباشرة', m(a.cost_direct))}
        </dl>
      </section>
      <section className="rounded-card border border-line bg-surface p-3">
        <h2 className="mb-1 font-bold">
          إجمالي الربح{' '}
          {a.is_provisional && <StatusBadge tone="warn">مؤقت</StatusBadge>}
        </h2>
        <p className="ltr text-start text-lg font-bold">{m(a.gross_profit)}</p>
        {a.is_provisional && (
          <p className="text-xs text-muted">
            مؤقت لحد ما المشروع يتقفل. الإيراد بيتحسب على اللي اتسلّم.
          </p>
        )}
      </section>
      {project.lifecycle === 'cancelled' &&
        a.deposit > 0 &&
        can('finance.post') && (
          <div>
            <Button variant="secondary" onClick={() => setKeeping(true)}>
              احتفظ بالعربون كإيراد آخر
            </Button>
            <p className="mt-1 text-xs text-muted">
              العربون المحصّل: {m(a.deposit)}. الشيكات اللي لسه ما اتحصّلتش مش
              بتتحسب.
            </p>
          </div>
        )}
      {keeping && (
        <KeepDepositDialog
          projectId={project.id}
          deposit={a.deposit}
          onClose={() => setKeeping(false)}
          onDone={() => {
            res.reload();
            onChanged();
          }}
        />
      )}
    </div>
  );
}

function KeepDepositDialog({
  projectId,
  deposit,
  onClose,
  onDone,
}: {
  projectId: string;
  deposit: number;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const rid = useRef(crypto.randomUUID());
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setErr('');
    const p = amount.trim() ? parseMoney(amount) : null;
    if (p && !p.ok) return setErr('المبلغ غير صحيح');
    if (!reason.trim()) return setErr('اكتب السبب');
    setBusy(true);
    try {
      await rpc('keep_project_deposit', {
        p_request_id: rid.current,
        p_project_id: projectId,
        p_reason: reason.trim(),
        p_amount: p && p.ok ? Number(p.piasters) : null,
      });
      toast('تم');
      onDone();
      onClose();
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
      title="احتفاظ بالعربون كإيراد آخر"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button disabled={busy} onClick={save}>
            تأكيد
          </Button>
        </>
      }
    >
      <MoneyInput
        label={`المبلغ (فاضي = كل العربون ${formatMoney(big(deposit))})`}
        value={amount}
        onChange={setAmount}
      />
      <TextArea label="السبب" value={reason} onChange={setReason} required />
      {err && (
        <p role="alert" className="text-sm text-danger">
          {err}
        </p>
      )}
    </Dialog>
  );
}

import { supabase } from '../../lib/supabase';
import { unwrap } from '../../lib/rpc';
import { formatDateTime } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { useQuery } from '../../lib/useQuery';
import { DataTable } from '../../components/DataTable';
import { LoadingState, ErrorState } from '../../components/States';
import { CHANNEL_LABEL } from '../quotations/labels';
import type { Project } from './labels';

type Value = {
  original_value: number;
  approved_total: number;
  pending_total: number;
  current_value: number;
};
type Contract = {
  version_no: number;
  approval_id: string;
  title: string;
  description: string | null;
  client_notes: string | null;
  subtotal: number;
  discount_amount: number;
  total: number;
};
type Line = {
  id: string;
  line_no: number;
  description: string;
  pricing_mode: string;
  unit_label: string | null;
  quantity: number;
  width_m: number | null;
  height_m: number | null;
  waste_percent: number;
  unit_price: number;
  billable_quantity: number;
  line_total: number;
};
type Approval = {
  channel: string;
  contact_name: string;
  approved_at: string;
  note: string | null;
};

type Deliverable = {
  id: string;
  deliverable_no: number;
  description: string;
  quantity: number;
  delivered_quantity: number;
  net_value: number;
};
const M = (n: number) => formatMoney(BigInt(n));

export function ContractTab({ project }: { project: Project }) {
  const res = useQuery(async () => {
    const id = project.id;
    const [value, contract, lines, dels] = await Promise.all([
      unwrap<Value>(
        supabase
          .from('project_contract_value')
          .select('*')
          .eq('project_id', id)
          .single(),
      ),
      unwrap<Contract>(
        supabase
          .from('project_contracts')
          .select('*')
          .eq('project_id', id)
          .single(),
      ),
      unwrap<Line[]>(
        supabase
          .from('project_contract_lines')
          .select('*')
          .eq('project_id', id)
          .order('line_no'),
      ),
      unwrap<Deliverable[]>(
        supabase
          .from('project_deliverables')
          .select('*')
          .eq('project_id', id)
          .order('deliverable_no'),
      ),
    ]);
    const approval = await unwrap<Approval>(
      supabase
        .from('client_approvals')
        .select('channel,contact_name,approved_at,note')
        .eq('id', contract.approval_id)
        .single(),
    );
    return { value, contract, lines, approval, dels };
  }, [project.id]);
  if (res.loading) return <LoadingState />;
  if (res.error || !res.data)
    return <ErrorState message={res.error ?? ''} onRetry={res.reload} />;
  const { value, contract: c, lines, approval, dels } = res.data;

  const stat = (label: string, v: string, strong?: boolean) => (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd
        className={`text-sm tabular-nums ${strong ? 'text-lg font-bold' : 'font-semibold'}`}
      >
        {v}
      </dd>
    </div>
  );

  return (
    <>
      <div
        role="note"
        className="mb-4 rounded-card border border-line bg-brand-soft p-3 text-sm font-semibold"
      >
        عقد مجمّد: بنود العقد اتنسخت من عرض السعر (إصدار {c.version_no}) ومش
        بتتعدّل. أي تغيير بيتم من تبويب «أوامر التغيير».
      </div>
      <section className="mb-6 rounded-card border border-line bg-surface p-4">
        <h2 className="mb-3 font-bold">قيمة العقد</h2>
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stat('القيمة الأصلية', M(value.original_value))}
          {stat('أوامر تغيير موافق عليها', M(value.approved_total))}
          {stat('أوامر تغيير منتظرة (مش محسوبة)', M(value.pending_total))}
          {stat('القيمة الحالية', M(value.current_value), true)}
        </dl>
      </section>
      <section className="mb-6 rounded-card border border-line bg-surface p-4">
        <h2 className="mb-3 font-bold">{c.title}</h2>
        {c.description && <p className="mb-2 text-sm">{c.description}</p>}
        {c.client_notes && (
          <p className="mb-2 break-words text-sm text-muted">
            {c.client_notes}
          </p>
        )}
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {stat('الإجمالي قبل الخصم', M(c.subtotal))}
          {stat('الخصم', M(c.discount_amount))}
          {stat('إجمالي العقد', M(c.total), true)}
        </dl>
      </section>
      <section className="mb-6">
        <h2 className="mb-2 font-bold">بنود العقد</h2>
        <DataTable
          columns={[
            { key: 'n', header: '#', render: (l) => l.line_no },
            { key: 'd', header: 'البند', render: (l) => l.description },
            {
              key: 'q',
              header: 'الكمية',
              numeric: true,
              render: (l) =>
                l.pricing_mode === 'area'
                  ? `${l.width_m}×${l.height_m} م × ${l.quantity}` +
                    (l.waste_percent ? ` (هالك ${l.waste_percent}%)` : '')
                  : `${l.quantity} ${l.unit_label ?? ''}`,
            },
            {
              key: 'p',
              header: 'السعر',
              numeric: true,
              render: (l) =>
                M(l.unit_price) + (l.pricing_mode === 'area' ? ' / م²' : ''),
            },
            {
              key: 't',
              header: 'الإجمالي',
              numeric: true,
              render: (l) => M(l.line_total),
            },
          ]}
          rows={lines}
          rowKey={(l) => l.id}
          emptyTitle="مفيش بنود"
          page={0}
          pageSize={1000}
          total={lines.length}
          onPageChange={() => undefined}
        />
      </section>
      <section className="mb-6">
        <h2 className="mb-2 font-bold">المطلوب تسليمه (بعد أوامر التغيير)</h2>
        <DataTable
          columns={[
            { key: 'n', header: '#', render: (d) => d.deliverable_no },
            { key: 'd', header: 'البند', render: (d) => d.description },
            {
              key: 'q',
              header: 'الكمية',
              numeric: true,
              render: (d) => d.quantity,
            },
            {
              key: 'v',
              header: 'القيمة',
              numeric: true,
              render: (d) => M(d.net_value),
            },
            {
              key: 'x',
              header: 'المتسلّم',
              numeric: true,
              render: (d) => d.delivered_quantity,
            },
          ]}
          rows={dels}
          rowKey={(d) => d.id}
          emptyTitle="مفيش بنود"
          page={0}
          pageSize={1000}
          total={dels.length}
          onPageChange={() => undefined}
        />
      </section>
      <section className="rounded-card border border-line bg-surface p-4">
        <h2 className="mb-3 font-bold">موافقة العميل على عرض السعر</h2>
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {stat('الوسيلة', CHANNEL_LABEL[approval.channel] ?? approval.channel)}
          {stat('اللي وافق', approval.contact_name)}
          {stat('الوقت', formatDateTime(approval.approved_at))}
        </dl>
        {approval.note && (
          <p className="mt-2 break-words text-sm">{approval.note}</p>
        )}
      </section>
    </>
  );
}

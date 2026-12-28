import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button } from '../../components/Button';
import { DateField } from '../../components/Field';
import { FilterBar } from '../../components/FilterBar';
import { PageHeader } from '../../components/PageHeader';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../lib/auth';
import { formatDate, todayCairo } from '../../lib/dates';
import { rpc } from '../../lib/rpc';
import { useQuery } from '../../lib/useQuery';
import { ReceiptDialog } from '../money-in/ReceiptDialog';
import { PRODUCTION } from '../money-in/StateBadges';
import { fm } from '../money-out/labels';
import type { Tone } from '../projects/labels';
import { STATE_LABEL } from '../work-items/labels';

type Money = {
  earned: number;
  collected: number;
  available: number;
  cheques_pending: number;
  cheques_issued: number;
};
type Operations = {
  projects: Record<string, number>;
  work: Record<string, number>;
  overdue_work: number;
  overdue_projects: number;
  my_reviews: number;
  projects_created: number;
  deliveries: number;
};
type Range = { from: string; to: string };

const args = (r: Range) => ({ p_from: r.from, p_to: r.to });

export function DashboardPage() {
  const { can } = useAuth();
  const nav = useNavigate();
  const today = todayCairo();
  const initial = { from: `${today.slice(0, 8)}01`, to: today };
  const [range, setRange] = useState<Range>(initial);
  const [receipt, setReceipt] = useState(false);
  const [version, setVersion] = useState(0);
  const ready = !!range.from && !!range.to;

  return (
    <>
      <PageHeader
        title="لوحة المتابعة"
        subtitle="صورة عامة عن الشغل والفلوس. شغلك إنت في صفحة شغلي النهارده."
        actions={
          <>
            <Button onClick={() => nav('/quotations/new')}>عرض سعر جديد</Button>
            {can('finance.post') && (
              <Button variant="secondary" onClick={() => setReceipt(true)}>
                إيصال جديد
              </Button>
            )}
            {can('delivery.confirm') && (
              <Button variant="secondary" onClick={() => nav('/projects')}>
                تسليم من مشروع
              </Button>
            )}
            <Button
              variant="secondary"
              onClick={() => nav('/work-items/new?kind=general')}
            >
              مهمة جديدة
            </Button>
          </>
        }
      />
      <FilterBar onReset={() => setRange(initial)}>
        <DateField
          label="من"
          value={range.from}
          max={range.to || undefined}
          onChange={(from) => setRange((r) => ({ ...r, from }))}
        />
        <DateField
          label="إلى"
          value={range.to}
          max={today}
          onChange={(to) => setRange((r) => ({ ...r, to }))}
        />
      </FilterBar>
      {ready ? (
        <>
          <OperationsSection range={range} />
          {can('finance.view') && (
            <MoneySection range={range} version={version} />
          )}
        </>
      ) : (
        <EmptyState title="اختار تاريخ البداية والنهاية" />
      )}
      {receipt && (
        <ReceiptDialog
          onClose={() => setReceipt(false)}
          onDone={() => setVersion((v) => v + 1)}
        />
      )}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

function MoneySection({ range, version }: { range: Range; version: number }) {
  const res = useQuery(
    async () => (await rpc<Money[]>('dashboard_money', args(range)))[0],
    [range, version],
  );
  const m = res.data;
  return (
    <Section title="الفلوس">
      {res.error ? (
        <ErrorState message={res.error} onRetry={res.reload} />
      ) : !m ? (
        <LoadingState />
      ) : (
        <div className="grid gap-3 md:grid-cols-3">
          <MoneyTile
            basis="مكتسب"
            tone="info"
            title="إيراد الشغل اللي اتسلّم"
            value={m.earned}
            note="خلال الفترة. بيتحسب وقت التسليم، سواء العميل دفع أو لأ."
            to="/reports/profitability"
            more="ربحية المشاريع"
          />
          <MoneyTile
            basis="محصّل"
            tone="ok"
            title="اللي دخل من العملاء"
            value={m.collected}
            note={`خلال الفترة، بعد خصم المرتجع. شيكات لسه ما اتحصلتش: ${fm(m.cheques_pending)}`}
            to="/collections"
            more="التحصيل"
          />
          <MoneyTile
            basis="متاح"
            tone="neutral"
            title="الموجود في الخزن والحسابات"
            value={m.available}
            note={`في نهاية يوم ${formatDate(range.to)}، من غير الشيكات اللي لسه ما اتحصلتش. شيكات علينا لسه ما اتصرفتش: ${fm(m.cheques_issued)}`}
            to="/cash-accounts"
            more="الخزن والحسابات"
          />
        </div>
      )}
    </Section>
  );
}

function MoneyTile({
  basis,
  tone,
  title,
  value,
  note,
  to,
  more,
}: {
  basis: string;
  tone: Tone;
  title: string;
  value: number;
  note: string;
  to: string;
  more: string;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4">
      <StatusBadge tone={tone}>{basis}</StatusBadge>
      <p className="text-sm font-semibold">{title}</p>
      <p className="text-xl font-bold">{fm(value)}</p>
      <p className="text-xs text-muted">{note}</p>
      <Link
        to={to}
        className="mt-auto pt-1 text-sm font-semibold text-brand underline"
      >
        {more}
      </Link>
    </div>
  );
}

function OperationsSection({ range }: { range: Range }) {
  const res = useQuery(
    () => rpc<Operations>('dashboard_operations', args(range)),
    [range],
  );
  const o = res.data;
  return (
    <Section title="التشغيل">
      {res.error ? (
        <ErrorState message={res.error} onRetry={res.reload} />
      ) : !o ? (
        <LoadingState />
      ) : (
        <>
          <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-5">
            <CountTile
              label="شغل متأخر"
              value={o.overdue_work}
              to="/reports/overdue"
              alert
            />
            <CountTile
              label="مشاريع فات ميعادها"
              value={o.overdue_projects}
              to="/projects"
              alert
            />
            <CountTile
              label="مستني مراجعتي"
              value={o.my_reviews}
              to="/"
              alert
            />
            <CountTile
              label="مشاريع جديدة في الفترة"
              value={o.projects_created}
              to="/projects"
            />
            <CountTile
              label="تسليمات في الفترة"
              value={o.deliveries}
              to="/projects"
            />
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <StateCounts
              title="المشاريع الشغالة دلوقتي"
              counts={o.projects}
              labels={Object.entries(PRODUCTION).map(([k, [label]]) => [
                k,
                label.replace('الإنتاج: ', ''),
              ])}
              empty="مفيش مشاريع شغالة"
              hint="المشروع بيتعمل من عرض سعر العميل وافق عليه."
            />
            <StateCounts
              title="أوامر الشغل المفتوحة دلوقتي"
              counts={o.work}
              labels={Object.entries(STATE_LABEL)}
              empty="مفيش أوامر شغل مفتوحة"
              hint="أوامر الشغل بتتعمل من صفحة المشروع."
            />
          </div>
        </>
      )}
    </Section>
  );
}

function CountTile({
  label,
  value,
  to,
  alert,
}: {
  label: string;
  value: number;
  to: string;
  alert?: boolean;
}) {
  return (
    <Link
      to={to}
      className="rounded-card border border-line bg-surface p-4 hover:bg-bg"
    >
      <span
        className={`block text-2xl font-bold ${alert && value > 0 ? 'text-danger' : ''}`}
      >
        {value}
      </span>
      <span className="text-sm text-muted">{label}</span>
    </Link>
  );
}

function StateCounts({
  title,
  counts,
  labels,
  empty,
  hint,
}: {
  title: string;
  counts: Record<string, number>;
  labels: [string, string][];
  empty: string;
  hint: string;
}) {
  const shown = labels.filter(([k]) => counts[k]);
  if (shown.length === 0) return <EmptyState title={empty} hint={hint} />;
  return (
    <div className="rounded-card border border-line bg-surface p-4">
      <h3 className="mb-2 font-semibold">{title}</h3>
      <dl>
        {shown.map(([k, label]) => (
          <div
            key={k}
            className="flex justify-between border-t border-line py-2 text-sm first:border-0"
          >
            <dt>{label}</dt>
            <dd className="font-bold">{counts[k]}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

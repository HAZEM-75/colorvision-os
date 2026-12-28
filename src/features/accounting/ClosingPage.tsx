import { useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { rpc, unwrap } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { formatMoney } from '../../lib/money';
import { useAuth } from '../../lib/auth';
import { useQuery } from '../../lib/useQuery';
import { useToast } from '../../components/Toast';
import { Button } from '../../components/Button';
import { PageHeader } from '../../components/PageHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { TextInput } from '../../components/Field';
import { ConfirmWithReason } from '../../components/ConfirmWithReason';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import { CHECK_LABEL } from './pure';

const M = (n: number | bigint) => formatMoney(BigInt(n));
type Check = { code: string; items: number; amount: number };
type Period = {
  period_month: string;
  state: 'open' | 'closed';
  distribution_finalised: boolean;
};
type Dist = {
  id: string;
  distribution_number: string;
  period_month: string;
  state: 'posted' | 'reversed';
  net_profit: number;
  retention_percent: number;
  retention_amount: number;
  distributable: number;
};
type Share = {
  distribution_id: string;
  partner_id: string;
  shares: number;
  total_shares: number;
  amount: number;
};

const lastMonth = () => {
  const d = new Date(Date.now() + 2 * 3600 * 1000);
  d.setUTCMonth(d.getUTCMonth() - 1);
  return d.toISOString().slice(0, 7);
};

export function ClosingPage() {
  const { can } = useAuth();
  const toast = useToast();
  const [month, setMonth] = useState(lastMonth());
  const [version, setVersion] = useState(0);
  const refresh = () => setVersion((v) => v + 1);
  const [reversing, setReversing] = useState<Dist | null>(null);
  const [err, setErr] = useState('');
  const closeRid = useRef(crypto.randomUUID());
  const distRid = useRef(crypto.randomUUID());
  const res = useQuery(async () => {
    const [periods, dists, shares, partners, profit] = await Promise.all([
      unwrap<Period[]>(
        supabase
          .from('accounting_periods')
          .select('period_month,state,distribution_finalised')
          .order('period_month', { ascending: false }),
      ),
      unwrap<Dist[]>(
        supabase
          .from('distributions')
          .select('*')
          .order('period_month', { ascending: false }),
      ),
      can('partners.view')
        ? unwrap<Share[]>(
            supabase
              .from('distribution_shares')
              .select('distribution_id,partner_id,shares,total_shares,amount'),
          )
        : Promise.resolve([] as Share[]),
      unwrap<{ id: string; name: string }[]>(
        supabase.from('partners').select('id,name'),
      ),
      unwrap<{ period_month: string; net_profit: number }[]>(
        supabase.from('profit_summary').select('period_month,net_profit'),
      ),
    ]);
    return { periods, dists, shares, partners, profit };
  }, [version]);
  const check = useQuery(
    () =>
      unwrap<Check[]>(
        supabase.rpc('closing_checklist', { p_month: `${month}-01` }),
      ),
    [month, version],
  );
  if (res.loading) return <LoadingState />;
  if (res.error || !res.data)
    return <ErrorState message={res.error ?? ''} onRetry={res.reload} />;
  const { periods, dists, shares, partners, profit } = res.data;
  const live = dists.filter((d) => d.state === 'posted');
  const latestLive = live.length
    ? live.reduce((a, b) => (a.period_month > b.period_month ? a : b))
    : null;
  const periodOf = periods.find((p) => p.period_month === `${month}-01`);
  const warnings = (check.data ?? []).filter((c) => c.items > 0);
  const act = async (fn: () => Promise<unknown>, done: string) => {
    setErr('');
    try {
      await fn();
      toast(done);
      refresh();
    } catch (e) {
      setErr(errorMessage(e));
    }
  };
  const nameOf = (id: string) => partners.find((p) => p.id === id)?.name ?? '';
  return (
    <>
      <PageHeader
        title="قفل الشهر والتوزيع"
        subtitle="راجع التحذيرات، اقفل الشهر، وبعدها وزّع الربح على الشركاء. التحذيرات مش بتمنع القفل."
      />
      {err && (
        <p
          role="alert"
          className="mb-3 rounded-ctl bg-danger-soft p-2 text-sm font-semibold text-danger"
        >
          {err}
        </p>
      )}
      <section className="mb-6 rounded-card border border-line bg-surface p-4">
        <TextInput
          label="الشهر"
          type="month"
          value={month}
          onChange={setMonth}
          ltr
        />
        <h2 className="mb-2 font-bold">قبل القفل</h2>
        {check.loading ? (
          <LoadingState />
        ) : check.error ? (
          <ErrorState message={check.error} onRetry={check.reload} />
        ) : warnings.length === 0 ? (
          <p className="mb-2 text-sm">
            <StatusBadge tone="ok">مفيش تحذيرات</StatusBadge>
          </p>
        ) : (
          <ul className="mb-2 space-y-1 text-sm">
            {warnings.map((c) => (
              <li key={c.code} className="flex flex-wrap items-center gap-2">
                <StatusBadge tone="warn">تحذير</StatusBadge>
                <span>{CHECK_LABEL[c.code] ?? c.code}:</span>
                <strong className="ltr">
                  {c.items}
                  {c.amount !== 0 ? ` · ${M(c.amount)}` : ''}
                </strong>
              </li>
            ))}
          </ul>
        )}
        {can('periods.close') && (
          <div className="flex flex-wrap items-center gap-2">
            {periodOf?.state === 'closed' ? (
              <StatusBadge tone="ok">الشهر مقفول</StatusBadge>
            ) : (
              <Button
                onClick={() =>
                  act(async () => {
                    await rpc('close_period', { p_month: `${month}-01` });
                    closeRid.current = crypto.randomUUID();
                  }, 'تم قفل الشهر')
                }
              >
                اقفل الشهر
              </Button>
            )}
            {periodOf?.state === 'closed' &&
              !live.some((d) => d.period_month === `${month}-01`) && (
                <Button
                  onClick={() =>
                    act(async () => {
                      await rpc('finalise_distribution', {
                        p_request_id: distRid.current,
                        p_month: `${month}-01`,
                      });
                      distRid.current = crypto.randomUUID();
                    }, 'اتوزّع الربح')
                  }
                >
                  وزّع الربح
                </Button>
              )}
          </div>
        )}
      </section>
      <h2 className="mb-2 font-bold">التوزيعات</h2>
      {dists.length === 0 ? (
        <EmptyState title="مفيش توزيعات لسه" hint="الشهر لازم يتقفل الأول." />
      ) : (
        <ul className="space-y-3">
          {dists.map((d) => (
            <li
              key={d.id}
              className="rounded-card border border-line bg-surface p-3 text-sm"
            >
              <div className="flex flex-wrap items-center gap-2">
                <strong className="ltr">{d.distribution_number}</strong>
                <span className="ltr">{d.period_month.slice(0, 7)}</span>
                <StatusBadge tone={d.state === 'posted' ? 'ok' : 'neutral'}>
                  {d.state === 'posted' ? 'ساري' : 'معكوس'}
                </StatusBadge>
                {latestLive?.id === d.id && can('periods.close') && (
                  <Button variant="secondary" onClick={() => setReversing(d)}>
                    عكس التوزيع
                  </Button>
                )}
              </div>
              <p className="mt-1">
                صافي الربح {M(d.net_profit)} · محتجز {M(d.retention_amount)} (
                {d.retention_percent}%) · الموزّع{' '}
                <strong className="ltr">{M(d.distributable)}</strong>
              </p>
              <ul className="mt-1">
                {shares
                  .filter((s) => s.distribution_id === d.id)
                  .map((s) => (
                    <li key={s.partner_id}>
                      {nameOf(s.partner_id)}: {s.shares}/{s.total_shares} →{' '}
                      <span className="ltr">{M(s.amount)}</span>
                    </li>
                  ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-muted">
        صافي ربح الشهور: {profit.length} شهر عليه حركة. قيد التوزيع بيتسجل في
        الشهر المفتوح الحالي وعليه علامة الشهر اللي بيخصه.
      </p>
      <ConfirmWithReason
        open={reversing !== null}
        title={
          reversing ? `عكس توزيع ${reversing.period_month.slice(0, 7)}` : ''
        }
        description="الأحدث بس هو اللي ينفع يتعكس. السبب بيتسجل."
        confirmLabel="عكس"
        danger
        onClose={() => setReversing(null)}
        onConfirm={async (reason) => {
          await rpc('reverse_distribution', {
            p_request_id: crypto.randomUUID(),
            p_distribution_id: reversing!.id,
            p_reason: reason,
          });
          toast('اتعكس التوزيع');
          refresh();
        }}
      />
    </>
  );
}

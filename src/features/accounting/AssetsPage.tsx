import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { rpc, unwrap } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { formatDate } from '../../lib/dates';
import { formatMoney, parseMoney } from '../../lib/money';
import { useAuth } from '../../lib/auth';
import { useQuery } from '../../lib/useQuery';
import { useToast } from '../../components/Toast';
import { Button } from '../../components/Button';
import { PageHeader } from '../../components/PageHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { MoneyInput } from '../../components/MoneyInput';
import { DateField, TextInput } from '../../components/Field';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';

const M = (n: number) => formatMoney(BigInt(n));
type Asset = {
  id: string;
  asset_number: string;
  name: string;
  cost: number;
  salvage_value: number;
  acquired_on: string;
  useful_life_months: number | null;
  first_depreciation_month: string | null;
  state: string;
  accumulated_depreciation: number;
  book_value: number;
  monthly_depreciation: number | null;
};
type Run = {
  id: string;
  period_month: string;
  total: number;
  reversed: boolean;
};

export function AssetsPage() {
  const { can } = useAuth();
  const toast = useToast();
  const [version, setVersion] = useState(0);
  const refresh = () => setVersion((v) => v + 1);
  const res = useQuery(async () => {
    const [assets, runs, ledger] = await Promise.all([
      unwrap<Asset[]>(
        supabase.from('fixed_asset_register').select('*').order('asset_number'),
      ),
      unwrap<Run[]>(
        supabase
          .from('depreciation_runs')
          .select('id,period_month,total,reversed')
          .order('period_month', { ascending: false }),
      ),
      unwrap<{ code: string; items: number; amount: number }[]>(
        supabase.rpc('closing_checklist', {
          p_month: new Date().toISOString().slice(0, 7) + '-01',
        }),
      ).catch(() => []),
    ]);
    return {
      assets,
      runs,
      difference:
        ledger.find((c) => c.code === 'asset_register_difference')?.amount ?? 0,
    };
  }, [version]);
  const [name, setName] = useState('');
  const [cost, setCost] = useState('');
  const [date, setDate] = useState('');
  const [life, setLife] = useState<Record<string, string>>({});
  const [first, setFirst] = useState<Record<string, string>>({});
  const [runMonth, setRunMonth] = useState('');
  const [err, setErr] = useState('');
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
  if (res.loading) return <LoadingState />;
  if (res.error || !res.data)
    return <ErrorState message={res.error ?? ''} onRetry={res.reload} />;
  const { assets, runs, difference } = res.data;
  const latest = runs.find((r) => !r.reversed);
  const post = can('finance.post');
  return (
    <>
      <PageHeader
        title="الأصول الثابتة والإهلاك"
        subtitle="الإهلاك بالقسط الثابت. الأصل ما بيتهلكش غير لما تكتب عمره الافتراضي وأول شهر."
      />
      {err && (
        <p
          role="alert"
          className="mb-3 rounded-ctl bg-danger-soft p-2 text-sm font-semibold text-danger"
        >
          {err}
        </p>
      )}
      {difference !== 0 && (
        <p className="mb-3 rounded-ctl bg-warn-soft p-2 text-sm">
          فرق بين سجل الأصول وحساب الأصول الثابتة في الدفاتر:{' '}
          <strong className="ltr">{M(difference)}</strong>. السجل مش بيعمل قيد،
          التكلفة بتدخل الدفاتر من بند معدات أو الأرصدة الافتتاحية.
        </p>
      )}
      {post && (
        <section className="mb-4 rounded-card border border-line bg-surface p-4">
          <h2 className="mb-2 font-bold">أصل جديد في السجل</h2>
          <TextInput label="الاسم" value={name} onChange={setName} />
          <MoneyInput label="التكلفة" value={cost} onChange={setCost} />
          <DateField label="تاريخ الشراء" value={date} onChange={setDate} />
          <Button
            onClick={() =>
              act(async () => {
                const c = parseMoney(cost);
                if (!c.ok || c.piasters <= 0n)
                  throw new Error(
                    'lines_invalid: التكلفة لازم تكون أكبر من صفر',
                  );
                await rpc('create_fixed_asset', {
                  p_name: name,
                  p_cost: Number(c.piasters),
                  p_acquired_on: date,
                  p_notes: null,
                });
                setName('');
                setCost('');
              }, 'اتضاف الأصل')
            }
          >
            إضافة
          </Button>
        </section>
      )}
      {assets.length === 0 ? (
        <EmptyState title="مفيش أصول في السجل" />
      ) : (
        <ul className="space-y-3">
          {assets.map((a) => (
            <li
              key={a.id}
              className="rounded-card border border-line bg-surface p-3 text-sm"
            >
              <div className="flex flex-wrap items-center gap-2">
                <strong className="ltr">{a.asset_number}</strong>
                <span>{a.name}</span>
                {a.useful_life_months == null ? (
                  <StatusBadge>الإهلاك مش شغّال</StatusBadge>
                ) : (
                  <StatusBadge tone="ok">بيتهلك</StatusBadge>
                )}
              </div>
              <p className="mt-1">
                التكلفة <span className="ltr">{M(a.cost)}</span> · مجمّع الإهلاك{' '}
                <span className="ltr">{M(a.accumulated_depreciation)}</span> ·
                القيمة الدفترية{' '}
                <strong className="ltr">{M(a.book_value)}</strong> · اشتُري{' '}
                {formatDate(a.acquired_on)}
              </p>
              {a.useful_life_months != null ? (
                <p>
                  العمر {a.useful_life_months} شهر من{' '}
                  {a.first_depreciation_month?.slice(0, 7)} · القسط الشهري حوالي{' '}
                  <span className="ltr">{M(a.monthly_depreciation ?? 0)}</span>
                </p>
              ) : (
                post && (
                  <div className="mt-2 grid gap-2 sm:grid-cols-3">
                    <TextInput
                      label="العمر بالشهور"
                      value={life[a.id] ?? ''}
                      onChange={(v) => setLife({ ...life, [a.id]: v })}
                      inputMode="numeric"
                      ltr
                    />
                    <TextInput
                      label="أول شهر إهلاك"
                      type="month"
                      value={first[a.id] ?? ''}
                      onChange={(v) => setFirst({ ...first, [a.id]: v })}
                      ltr
                    />
                    <div className="self-end">
                      <Button
                        onClick={() =>
                          act(async () => {
                            const n = Number(life[a.id]);
                            if (!Number.isInteger(n) || n <= 0)
                              throw new Error(
                                'lines_invalid: العمر عدد شهور أكبر من صفر',
                              );
                            await rpc('set_asset_useful_life', {
                              p_asset_id: a.id,
                              p_months: n,
                              p_first_month: `${first[a.id]}-01`,
                              p_salvage_value: 0,
                            });
                          }, 'اتفعّل الإهلاك')
                        }
                      >
                        فعّل الإهلاك
                      </Button>
                    </div>
                  </div>
                )
              )}
            </li>
          ))}
        </ul>
      )}
      {post && (
        <section className="mt-6 rounded-card border border-line bg-surface p-4">
          <h2 className="mb-2 font-bold">تشغيل إهلاك شهر</h2>
          <TextInput
            label="الشهر (لازم يكون خلص)"
            type="month"
            value={runMonth}
            onChange={setRunMonth}
            ltr
          />
          <Button
            onClick={() =>
              act(async () => {
                await rpc('run_depreciation', {
                  p_request_id: crypto.randomUUID(),
                  p_month: `${runMonth}-01`,
                });
              }, 'اتحسب الإهلاك')
            }
          >
            احسب الإهلاك
          </Button>
          {runs.length > 0 && (
            <ul className="mt-3 text-sm">
              {runs.map((r) => (
                <li
                  key={r.id}
                  className="flex flex-wrap items-center gap-2 border-b border-line py-1"
                >
                  <span className="ltr">{r.period_month.slice(0, 7)}</span>
                  <span className="ltr">{M(r.total)}</span>
                  {r.reversed ? (
                    <StatusBadge>معكوس</StatusBadge>
                  ) : (
                    latest?.id === r.id && (
                      <Button
                        variant="ghost"
                        onClick={() => {
                          const reason = window.prompt('سبب عكس الإهلاك؟');
                          if (reason?.trim())
                            void act(
                              () =>
                                rpc('reverse_depreciation', {
                                  p_request_id: crypto.randomUUID(),
                                  p_run_id: r.id,
                                  p_reason: reason.trim(),
                                }),
                              'اتعكس الإهلاك',
                            );
                        }}
                      >
                        عكس
                      </Button>
                    )
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}

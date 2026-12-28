import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { rpc, unwrap } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { formatMoney } from '../../lib/money';
import { useAuth } from '../../lib/auth';
import { useQuery } from '../../lib/useQuery';
import { useToast } from '../../components/Toast';
import { Button } from '../../components/Button';
import { PageHeader } from '../../components/PageHeader';
import { DateField, Select, TextInput } from '../../components/Field';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';

const M = (n: number) => formatMoney(BigInt(n));
type Fig = {
  partner_id: string;
  name: string;
  entitlement: number;
  withdrawals: number;
  balance: number;
  available_cash: number;
  company_cash: number;
};

export function PartnersFiguresPage() {
  const { can } = useAuth();
  const toast = useToast();
  const [version, setVersion] = useState(0);
  const res = useQuery(
    () =>
      unwrap<Fig[]>(
        supabase.from('partner_figures').select('*').order('sort_order'),
      ),
    [version],
  );
  const [partner, setPartner] = useState('');
  const [date, setDate] = useState('');
  const [shares, setShares] = useState('');
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  if (res.loading) return <LoadingState />;
  if (res.error || !res.data)
    return <ErrorState message={res.error ?? ''} onRetry={res.reload} />;
  const rows = res.data;
  return (
    <>
      <PageHeader
        title="أرصدة الشركاء"
        subtitle="أربعة أرقام منفصلة لكل شريك. السحوبات عمرها ما بتغيّر الربح."
      />
      {rows.length === 0 ? (
        <EmptyState
          title="مفيش بيانات"
          hint="محتاج صلاحية عرض بيانات الشركاء."
        />
      ) : (
        <div className="max-w-full overflow-x-auto rounded-card border border-line bg-surface">
          <table className="w-full min-w-max text-sm">
            <thead className="bg-bg text-muted">
              <tr>
                {[
                  'الشريك',
                  'المستحق من التوزيعات',
                  'السحوبات',
                  'الرصيد (الشركة مدينة له)',
                  'المتاح سحبه دلوقتي',
                ].map((h) => (
                  <th key={h} className="p-2 text-start">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.partner_id} className="border-t border-line">
                  <td className="p-2">{r.name}</td>
                  <td className="ltr p-2">{M(r.entitlement)}</td>
                  <td className="ltr p-2">{M(r.withdrawals)}</td>
                  <td
                    className={`ltr p-2 ${r.balance < 0 ? 'text-danger' : ''}`}
                  >
                    {M(r.balance)}
                  </td>
                  <td className="ltr p-2">{M(r.available_cash)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows[0] && (
        <p className="mt-2 text-xs text-muted">
          الكاش الفعلي في الشركة:{' '}
          <span className="ltr">{M(rows[0].company_cash)}</span>. الشيكات اللي
          ما اتصرفتش مش محسوبة. المتاح = الأقل بين رصيد الشريك والكاش.
        </p>
      )}
      {can('settings.manage') && rows.length > 0 && (
        <section className="mt-6 rounded-card border border-line bg-surface p-4">
          <h2 className="mb-1 font-bold">تصحيح نسبة مكتوبة غلط</h2>
          <p className="mb-2 text-xs text-muted">
            بنفس التاريخ بس، وبسبب، ومش لو توزيع ساري اتحسب بيها. غير كده ضيف
            نسبة جديدة من الإعدادات.
          </p>
          {err && (
            <p role="alert" className="mb-2 text-sm text-danger">
              {err}
            </p>
          )}
          <Select
            label="الشريك"
            value={partner}
            onChange={setPartner}
            placeholder="اختار"
            options={rows.map((r) => ({ value: r.partner_id, label: r.name }))}
          />
          <DateField
            label="تاريخ بداية النسبة"
            value={date}
            onChange={setDate}
          />
          <TextInput
            label="النسبة الصح (عدد صحيح)"
            value={shares}
            onChange={setShares}
            inputMode="numeric"
            ltr
          />
          <TextInput label="السبب" value={reason} onChange={setReason} />
          <Button
            onClick={async () => {
              setErr('');
              try {
                if (!/^\d+$/.test(shares) || Number(shares) <= 0)
                  throw new Error(
                    'lines_invalid: النسبة لازم تكون رقم صحيح أكبر من صفر',
                  );
                await rpc('correct_partner_share', {
                  p_partner_id: partner,
                  p_effective_from: date,
                  p_shares: Number(shares),
                  p_reason: reason,
                });
                toast('اتصحّحت النسبة');
                setShares('');
                setReason('');
                setVersion((v) => v + 1);
              } catch (e) {
                setErr(errorMessage(e));
              }
            }}
          >
            صحّح
          </Button>
        </section>
      )}
    </>
  );
}

/** Minimum charge, setup charge and minimum margin per division. Empty = no rule. A breach only warns and needs a written reason. */
import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { rpc, unwrap } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { useQuery } from '../../lib/useQuery';
import { parseMoney, piastersToInput } from '../../lib/money';
import { toLatinDigits } from '../../lib/money';
import { PageHeader } from '../../components/PageHeader';
import { Button } from '../../components/Button';
import { MoneyInput } from '../../components/MoneyInput';
import { TextInput } from '../../components/Field';
import { ErrorState, LoadingState } from '../../components/States';
import { useToast } from '../../components/Toast';

type Row = {
  division: string;
  min_charge: number | string | null;
  setup_charge: number | string | null;
  min_margin_percent: number | string | null;
};
const LABEL: Record<string, string> = {
  execution: 'التنفيذ',
  printing: 'الطباعة',
  design: 'التصميم',
};
const ORDER = ['execution', 'printing', 'design'];

const moneyText = (v: number | string | null) =>
  v === null ? '' : piastersToInput(BigInt(v));

function DivisionCard({ row, onSaved }: { row: Row; onSaved: () => void }) {
  const toast = useToast();
  const [min, setMin] = useState(moneyText(row.min_charge));
  const [setup, setSetup] = useState(moneyText(row.setup_charge));
  const [margin, setMargin] = useState(
    row.min_margin_percent === null ? '' : String(row.min_margin_percent),
  );
  const [err, setErr] = useState('');

  const save = async () => {
    const m = parseMoney(min);
    const s = parseMoney(setup);
    const pct = toLatinDigits(margin).trim();
    if (min.trim() && !m.ok) return setErr('الحد الأدنى للسعر غير صحيح');
    if (setup.trim() && !s.ok) return setErr('رسوم التجهيز غير صحيحة');
    if (pct && !(/^\d{1,3}(\.\d{1,2})?$/.test(pct) && Number(pct) <= 100))
      return setErr('نسبة الهامش من 0 إلى 100 بحد أقصى خانتين عشريتين');
    try {
      await rpc('set_division_rules', {
        p_division: row.division,
        p_min_charge: min.trim() && m.ok ? m.piasters.toString() : null,
        p_setup_charge: setup.trim() && s.ok ? s.piasters.toString() : null,
        p_min_margin_percent: pct ? pct : null,
      });
      setErr('');
      toast('تم الحفظ');
      onSaved();
    } catch (e) {
      setErr(errorMessage(e));
    }
  };

  return (
    <section className="mb-4 rounded-card border border-line bg-surface p-4">
      <h2 className="mb-3 text-base font-bold">
        {LABEL[row.division] ?? row.division}
      </h2>
      <div className="grid gap-x-4 md:grid-cols-3">
        <MoneyInput label="أقل سعر للعرض" value={min} onChange={setMin} />
        <MoneyInput
          label="رسوم التجهيز / الانتقال"
          value={setup}
          onChange={setSetup}
        />
        <TextInput
          label="أقل هامش ربح (%)"
          value={margin}
          onChange={setMargin}
          ltr
          inputMode="decimal"
          hint="مثال: 20 أو 12.5"
        />
      </div>
      {err && (
        <p role="alert" className="mb-2 text-sm text-danger">
          {err}
        </p>
      )}
      <Button onClick={save}>حفظ</Button>
    </section>
  );
}

export function DivisionRulesPage() {
  const q = useQuery(
    () =>
      unwrap<Row[]>(
        supabase
          .from('division_rules')
          .select('division,min_charge,setup_charge,min_margin_percent'),
      ),
    [],
  );
  return (
    <div>
      <PageHeader title="قواعد الأقسام" />
      <p className="mb-4 max-w-2xl text-sm text-muted">
        الخانة الفاضية معناها مفيش قاعدة. لو عرض سعر خالف قاعدة من دول، النظام
        يحذّر بس ولا يمنع الإرسال، ولازم المستخدم يكتب سبب مكتوب قبل الإرسال.
      </p>
      {q.loading && <LoadingState />}
      {q.error && <ErrorState message={q.error} onRetry={q.reload} />}
      {q.data &&
        [...q.data]
          .sort((a, b) => ORDER.indexOf(a.division) - ORDER.indexOf(b.division))
          .map((r) => (
            <DivisionCard
              key={`${r.division}-${r.min_charge}-${r.setup_charge}-${r.min_margin_percent}`}
              row={r}
              onSaved={q.reload}
            />
          ))}
    </div>
  );
}

import { Button } from '../../components/Button';
import { MoneyInput } from '../../components/MoneyInput';
import { Select, TextInput } from '../../components/Field';
import { formatMoney } from '../../lib/money';
import { emptyLine, type LineDraft, type LineErrors } from './draft';
import { lineTotal, type PreviewLine } from './math';

const MODES = [
  { value: 'unit', label: 'بالوحدة' },
  { value: 'area', label: 'بالمساحة (م²)' },
];

export function LinesEditor({
  lines,
  errors,
  preview,
  serverTotals,
  onChange,
}: {
  lines: LineDraft[];
  errors: LineErrors[];
  preview: (PreviewLine | null)[];
  /** line totals from the server when nothing is unsaved */
  serverTotals: bigint[] | null;
  onChange: (l: LineDraft[]) => void;
}) {
  const set = (i: number, p: Partial<LineDraft>) =>
    onChange(lines.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= lines.length) return;
    const c = [...lines];
    [c[i], c[j]] = [c[j]!, c[i]!];
    onChange(c);
  };
  return (
    <section aria-label="البنود" className="mb-4">
      <h2 className="mb-2 text-lg font-bold">البنود</h2>
      {lines.length === 0 && (
        <p className="mb-2 rounded-card border border-dashed border-line p-4 text-center text-sm text-muted">
          لسه مفيش بنود. ضيف أول بند.
        </p>
      )}
      {lines.map((l, i) => {
        const e = errors[i] ?? {};
        const p = preview[i];
        const total = serverTotals ? serverTotals[i] : p ? lineTotal(p) : null;
        return (
          <div
            key={l.key}
            className="mb-3 rounded-card border border-line bg-surface p-3"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <strong>بند {i + 1}</strong>
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  aria-label={`رفع البند ${i + 1}`}
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                >
                  ↑
                </Button>
                <Button
                  variant="ghost"
                  aria-label={`تنزيل البند ${i + 1}`}
                  disabled={i === lines.length - 1}
                  onClick={() => move(i, 1)}
                >
                  ↓
                </Button>
                <Button
                  variant="danger"
                  aria-label={`حذف البند ${i + 1}`}
                  onClick={() => onChange(lines.filter((_, j) => j !== i))}
                >
                  حذف
                </Button>
              </div>
            </div>
            <TextInput
              label="الوصف"
              value={l.description}
              onChange={(v) => set(i, { description: v })}
              error={e.description}
              required
            />
            <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2 lg:grid-cols-4">
              <Select
                label="طريقة التسعير"
                value={l.mode}
                options={MODES}
                onChange={(v) => set(i, { mode: v as 'unit' | 'area' })}
              />
              <TextInput
                label="الكمية"
                value={l.qty}
                onChange={(v) => set(i, { qty: v })}
                error={e.qty}
                inputMode="decimal"
                ltr
                required
              />
              {l.mode === 'area' ? (
                <>
                  <TextInput
                    label="العرض (متر)"
                    value={l.width}
                    onChange={(v) => set(i, { width: v })}
                    error={e.width}
                    inputMode="decimal"
                    ltr
                    required
                  />
                  <TextInput
                    label="الارتفاع (متر)"
                    value={l.height}
                    onChange={(v) => set(i, { height: v })}
                    error={e.height}
                    inputMode="decimal"
                    ltr
                    required
                  />
                  <TextInput
                    label="نسبة الهالك %"
                    value={l.waste}
                    onChange={(v) => set(i, { waste: v })}
                    error={e.waste}
                    inputMode="decimal"
                    ltr
                  />
                </>
              ) : (
                <TextInput
                  label="اسم الوحدة"
                  value={l.unitLabel}
                  onChange={(v) => set(i, { unitLabel: v })}
                  hint="مثال: قطعة، متر"
                />
              )}
              <MoneyInput
                label={l.mode === 'area' ? 'سعر المتر المربع' : 'سعر الوحدة'}
                value={l.price}
                onChange={(t) => set(i, { price: t })}
                required
              />
              <MoneyInput
                label="التكلفة المتوقعة للبند كله"
                value={l.cost}
                onChange={(t) => set(i, { cost: t })}
                hint="سيبه فاضي لو مفيش تكلفة"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex min-h-10 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={l.setup}
                  onChange={(ev) => set(i, { setup: ev.target.checked })}
                />
                بند رسوم تجهيز / انتقال
              </label>
              <div className="font-bold tabular-nums">
                إجمالي البند:{' '}
                {total === null || total === undefined
                  ? '—'
                  : formatMoney(total)}
              </div>
            </div>
          </div>
        );
      })}
      <Button
        variant="secondary"
        onClick={() => onChange([...lines, emptyLine()])}
      >
        + إضافة بند
      </Button>
    </section>
  );
}

/** Read-only lines for frozen versions. Server numbers only. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- rows come straight from PostgREST
export function LinesView({ lines }: { lines: any[] }) {
  if (lines.length === 0)
    return <p className="text-sm text-muted">مفيش بنود في النسخة دي.</p>;
  return (
    <section aria-label="البنود" className="mb-4">
      <h2 className="mb-2 text-lg font-bold">البنود</h2>
      <ul className="space-y-2">
        {lines.map((l) => (
          <li
            key={l.id}
            className="rounded-card border border-line bg-surface p-3 text-sm"
          >
            <div className="flex flex-wrap justify-between gap-2">
              <strong>
                {l.line_no}. {l.description}
                {l.is_setup_charge && (
                  <span className="text-muted"> (رسوم تجهيز)</span>
                )}
              </strong>
              <strong className="tabular-nums">
                {formatMoney(BigInt(l.line_total))}
              </strong>
            </div>
            <div className="mt-1 text-muted">
              {l.pricing_mode === 'area'
                ? `${num(l.width_m)} × ${num(l.height_m)} م، كمية ${num(l.quantity)}، هالك ${num(l.waste_percent)}%، مساحة ${num(l.billable_quantity)} م²`
                : `كمية ${num(l.quantity)} ${l.unit_label ?? ''}`}
              {' × '}
              {formatMoney(BigInt(l.unit_price))}
              {' · تكلفة '}
              {formatMoney(BigInt(l.expected_cost))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
const num = (v: unknown) => {
  const s = String(v ?? '');
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
};

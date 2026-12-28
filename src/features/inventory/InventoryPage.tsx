import { useRef, useState } from 'react';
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
import { DateField, Select, TextInput } from '../../components/Field';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import {
  MOVEMENT_LABEL,
  parseCount,
  parseQuantity,
  shortageText,
} from './pure';

type Stock = {
  material_id: string;
  material_number: string;
  name: string;
  base_unit: string;
  min_level: number;
  location: string | null;
  is_active: boolean;
  quantity: number;
  value: number;
  average_cost: number | null;
  is_low: boolean;
  shortage: number;
};
type Unit = { id: string; material_id: string; name: string; factor: number };
type Opt = { id: string; label: string };
type Movement = {
  id: string;
  seq: number;
  material_id: string;
  kind: string;
  movement_date: string;
  quantity: number;
  value: number;
  project_id: string | null;
  reason: string | null;
  note: string | null;
};
type Price = {
  material_id: string;
  movement_date: string;
  supplier_name: string | null;
  doc_number: string | null;
  unit_price: number;
  change_percent: number | null;
  recency: number;
};
type Claim = {
  id: string;
  claim_number: string;
  supplier_id: string;
  rejected_quantity: number;
  amount: number | null;
  description: string;
  state: string;
  closing_note: string | null;
};

const TABS = [
  ['stock', 'الخامات'],
  ['move', 'صرف ومرتجع وهالك'],
  ['count', 'جرد'],
  ['log', 'الحركات'],
  ['prices', 'الأسعار'],
  ['claims', 'مطالبات الموردين'],
] as const;
type Tab = (typeof TABS)[number][0];

const M = (n: number) => formatMoney(BigInt(Math.round(n)));
const Q = (n: number) => String(Number(n));

export function InventoryPage() {
  const [tab, setTab] = useState<Tab>('stock');
  const [version, setVersion] = useState(0);
  const refresh = () => setVersion((v) => v + 1);
  const res = useQuery(async () => {
    const [stock, units, projects, suppliers, check] = await Promise.all([
      unwrap<Stock[]>(
        supabase.from('material_stock').select('*').order('name').limit(2000),
      ),
      unwrap<Unit[]>(
        supabase.from('material_units').select('*').order('name').limit(5000),
      ),
      unwrap<{ id: string; project_number: string; title: string }[]>(
        supabase
          .from('projects')
          .select('id,project_number,title')
          .eq('lifecycle', 'active')
          .order('project_number')
          .limit(2000),
      ),
      unwrap<{ id: string; name: string }[]>(
        supabase.from('suppliers').select('id,name').order('name').limit(2000),
      ),
      unwrap<{ difference: number }[]>(
        supabase.from('stock_ledger_check').select('difference'),
      ),
    ]);
    return {
      stock,
      units,
      projects: projects.map((p) => ({
        id: p.id,
        label: `${p.project_number} · ${p.title}`,
      })),
      suppliers: suppliers.map((s) => ({ id: s.id, label: s.name })),
      difference: check[0]?.difference ?? 0,
    };
  }, [version]);

  if (res.loading) return <LoadingState />;
  if (res.error || !res.data)
    return <ErrorState message={res.error ?? ''} onRetry={res.reload} />;
  const d = res.data;
  const total = d.stock.reduce((s, r) => s + Number(r.value), 0);
  const low = d.stock.filter((s) => s.is_low && s.is_active);

  return (
    <>
      <PageHeader
        title="المخزون"
        subtitle="الخامات بتتشترى بفاتورة مورد أو مصروف وبتتصرف على مشروع بمتوسط التكلفة. الأرقام هنا هي نفسها حساب 1200 في الدفاتر."
      />
      <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
        <span>
          قيمة المخزون: <strong className="ltr">{M(total)}</strong>
        </span>
        {d.difference === 0 ? (
          <StatusBadge tone="ok">مطابق للدفاتر</StatusBadge>
        ) : (
          <StatusBadge tone="danger">
            فرق عن الدفاتر {M(d.difference)}
          </StatusBadge>
        )}
        {low.length > 0 && (
          <StatusBadge tone="warn">{low.length} تحت الحد الأدنى</StatusBadge>
        )}
      </div>
      <div className="mb-4 flex gap-1 overflow-x-auto" role="tablist">
        {TABS.map(([k, label]) => (
          <Button
            key={k}
            role="tab"
            aria-selected={tab === k}
            variant={tab === k ? 'primary' : 'secondary'}
            onClick={() => setTab(k)}
          >
            {label}
          </Button>
        ))}
      </div>
      {tab === 'stock' && <StockTab d={d} low={low} onChanged={refresh} />}
      {tab === 'move' && <MoveTab d={d} onChanged={refresh} />}
      {tab === 'count' && <CountTab d={d} onChanged={refresh} />}
      {tab === 'log' && <LogTab d={d} version={version} />}
      {tab === 'prices' && <PricesTab d={d} />}
      {tab === 'claims' && (
        <ClaimsTab d={d} version={version} onChanged={refresh} />
      )}
    </>
  );
}

type Data = {
  stock: Stock[];
  units: Unit[];
  projects: Opt[];
  suppliers: Opt[];
  difference: number;
};

/** One request id per form, replaced only after success so a retry or double click posts once. */
function useRequestId() {
  const id = useRef(crypto.randomUUID());
  return {
    get: () => id.current,
    renew: () => (id.current = crypto.randomUUID()),
  };
}

function Submit({
  run,
  label,
  onDone,
  done,
}: {
  run: () => Promise<unknown>;
  label: string;
  onDone: () => void;
  done: string;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  return (
    <div className="mt-3">
      {err && (
        <p role="alert" className="mb-2 text-sm text-danger">
          {err}
        </p>
      )}
      <Button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setErr('');
          try {
            await run();
            toast(done);
            onDone();
          } catch (e) {
            setErr(errorMessage(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? '...' : label}
      </Button>
    </div>
  );
}

const fail = (msg: string): never => {
  throw new Error(`lines_invalid: ${msg}`);
};

function StockTab({
  d,
  low,
  onChanged,
}: {
  d: Data;
  low: Stock[];
  onChanged: () => void;
}) {
  const { can } = useAuth();
  const manage = can('finance.post') || can('inventory.adjust');
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  return (
    <>
      {low.length > 0 && (
        <section className="mb-4 rounded-card border border-line bg-warn-soft p-3">
          <h2 className="mb-1 font-bold">محتاج تطلبه</h2>
          <ul className="text-sm">
            {low.map((s) => (
              <li key={s.material_id}>
                {s.name}: {shortageText(s.shortage, s.base_unit)} (الموجود{' '}
                {Q(s.quantity)}، الحد الأدنى {Q(s.min_level)})
              </li>
            ))}
          </ul>
        </section>
      )}
      {manage && (
        <Button className="mb-3" onClick={() => setEditing('new')}>
          خامة جديدة
        </Button>
      )}
      {editing && (
        <MaterialForm
          key={editing}
          material={d.stock.find((s) => s.material_id === editing)}
          units={d.units.filter((u) => u.material_id === editing)}
          onClose={() => setEditing(null)}
          onChanged={onChanged}
        />
      )}
      {d.stock.length === 0 ? (
        <EmptyState
          title="مفيش خامات لسه"
          hint="ضيف خامة، وبعدها اشتريها من فاتورة مورد أو مصروف بسطر 'مخزون'."
        />
      ) : (
        <div className="max-w-full overflow-x-auto rounded-card border border-line bg-surface">
          <table className="w-full min-w-max text-sm">
            <thead className="bg-bg text-muted">
              <tr>
                {[
                  'الرقم',
                  'الخامة',
                  'الكمية',
                  'الوحدة',
                  'القيمة',
                  'متوسط التكلفة',
                  'المكان',
                  '',
                ].map((h) => (
                  <th key={h} className="p-2 text-start">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {d.stock.map((s) => (
                <tr key={s.material_id} className="border-t border-line">
                  <td className="ltr p-2">{s.material_number}</td>
                  <td className="p-2">
                    {s.name} {!s.is_active && <StatusBadge>موقوفة</StatusBadge>}{' '}
                    {s.is_low && s.is_active && (
                      <StatusBadge tone="warn">تحت الحد</StatusBadge>
                    )}
                  </td>
                  <td className="ltr p-2">{Q(s.quantity)}</td>
                  <td className="p-2">{s.base_unit}</td>
                  <td className="ltr p-2">{M(s.value)}</td>
                  <td className="ltr p-2">
                    {s.average_cost == null
                      ? '—'
                      : formatMoney(BigInt(Math.round(Number(s.average_cost))))}
                  </td>
                  <td className="p-2">{s.location ?? '—'}</td>
                  <td className="p-2">
                    {manage && (
                      <Button
                        variant="ghost"
                        onClick={() => setEditing(s.material_id)}
                      >
                        تعديل
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function MaterialForm({
  material,
  units,
  onClose,
  onChanged,
}: {
  material?: Stock;
  units: Unit[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const [name, setName] = useState(material?.name ?? '');
  const [base, setBase] = useState(material?.base_unit ?? '');
  const [min, setMin] = useState(material ? Q(material.min_level) : '0');
  const [location, setLocation] = useState(material?.location ?? '');
  const [active, setActive] = useState(material?.is_active ?? true);
  const [unitName, setUnitName] = useState('');
  const [factor, setFactor] = useState('');
  return (
    <section className="mb-4 rounded-card border border-line bg-surface p-4">
      <h2 className="mb-2 font-bold">
        {material ? 'تعديل الخامة' : 'خامة جديدة'}
      </h2>
      <TextInput label="الاسم" value={name} onChange={setName} />
      <TextInput
        label="الوحدة الأساسية (متر، لتر، قطعة...)"
        value={base}
        onChange={setBase}
      />
      <TextInput
        label="الحد الأدنى"
        value={min}
        onChange={setMin}
        inputMode="decimal"
        ltr
      />
      <TextInput label="مكان التخزين" value={location} onChange={setLocation} />
      {material && (
        <label className="mb-2 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
          />
          الخامة شغّالة
        </label>
      )}
      <Submit
        label="حفظ"
        done="اتحفظت الخامة"
        onDone={() => {
          onChanged();
          onClose();
        }}
        run={async () => {
          const m = parseCount(min);
          if (m === null) fail('الحد الأدنى رقم صفر أو أكتر');
          await rpc('upsert_material', {
            p_id: material?.material_id ?? null,
            p_name: name,
            p_base_unit: base,
            p_min_level: m,
            p_location: location || null,
            p_notes: null,
            p_is_active: active,
          });
        }}
      />
      {material && (
        <div className="mt-4 border-t border-line pt-3">
          <h3 className="mb-1 font-semibold">وحدات التحويل</h3>
          <p className="mb-2 text-xs text-muted">
            مثال: لفة = 50 {material.base_unit}. الكميات بتتخزن دايماً بالوحدة
            الأساسية.
          </p>
          <ul className="mb-2 text-sm">
            {units.map((u) => (
              <li key={u.id}>
                1 {u.name} = {Q(u.factor)} {material.base_unit}
              </li>
            ))}
          </ul>
          <TextInput
            label="اسم الوحدة"
            value={unitName}
            onChange={setUnitName}
          />
          <TextInput
            label={`تساوي كام ${material.base_unit}`}
            value={factor}
            onChange={setFactor}
            inputMode="decimal"
            ltr
          />
          <Submit
            label="إضافة وحدة"
            done="اتحفظت الوحدة"
            onDone={onChanged}
            run={async () => {
              const f = parseQuantity(factor);
              if (f === null) fail('معامل التحويل لازم يكون أكبر من صفر');
              await rpc('set_material_unit', {
                p_material_id: material.material_id,
                p_name: unitName,
                p_factor: f,
              });
            }}
          />
        </div>
      )}
      <Button variant="ghost" className="mt-2" onClick={onClose}>
        إغلاق
      </Button>
    </section>
  );
}

const unitOptions = (d: Data, material: string, base?: string) =>
  d.units
    .filter((u) => u.material_id === material)
    .map((u) => ({
      value: u.id,
      label: `${u.name} (${Q(u.factor)} ${base ?? ''})`,
    }));

function MoveTab({ d, onChanged }: { d: Data; onChanged: () => void }) {
  const { can } = useAuth();
  const [kind, setKind] = useState<'issue' | 'return' | 'waste' | 'transfer'>(
    'issue',
  );
  const rid = useRequestId();
  const [material, setMaterial] = useState('');
  const [project, setProject] = useState('');
  const [issueId, setIssueId] = useState('');
  const [qty, setQty] = useState('');
  const [unit, setUnit] = useState('');
  const [reason, setReason] = useState('');
  const [date, setDate] = useState('');
  const [place, setPlace] = useState('');
  const issues = useQuery(
    async () =>
      kind === 'return'
        ? unwrap<Movement[]>(
            supabase
              .from('stock_movements')
              .select(
                'id,seq,material_id,kind,movement_date,quantity,value,project_id,reason,note',
              )
              .eq('kind', 'issue')
              .is('reverses', null)
              .order('seq', { ascending: false })
              .limit(200),
          )
        : [],
    [kind],
  );
  if (!(can('finance.post') || can('inventory.adjust')))
    return (
      <EmptyState title="مفيش صلاحية" hint="الصرف محتاج صلاحية تسجيل مالي." />
    );
  const mat = d.stock.find((s) => s.material_id === material);
  const matName = (id: string) =>
    d.stock.find((s) => s.material_id === id)?.name ?? '';
  const done = () => {
    rid.renew();
    setQty('');
    setReason('');
    onChanged();
  };
  return (
    <section className="rounded-card border border-line bg-surface p-4">
      <Select
        label="نوع الحركة"
        value={kind}
        onChange={(v) => setKind(v as typeof kind)}
        options={[
          { value: 'issue', label: 'صرف على مشروع' },
          { value: 'return', label: 'مرتجع من مشروع' },
          { value: 'waste', label: 'هالك' },
          { value: 'transfer', label: 'نقل لمكان تاني' },
        ]}
      />
      {kind !== 'return' && (
        <Select
          label="الخامة"
          value={material}
          onChange={setMaterial}
          placeholder="اختار"
          options={d.stock
            .filter((s) => s.is_active)
            .map((s) => ({
              value: s.material_id,
              label: `${s.name} (الموجود ${Q(s.quantity)} ${s.base_unit})`,
            }))}
        />
      )}
      {kind === 'return' && (
        <Select
          label="الصرف اللي بيرجع منه"
          value={issueId}
          onChange={setIssueId}
          placeholder="اختار"
          options={(issues.data ?? []).map((m) => ({
            value: m.id,
            label: `${formatDate(m.movement_date)} · ${matName(m.material_id)} · ${Q(-m.quantity)}`,
          }))}
        />
      )}
      {(kind === 'issue' || kind === 'waste') && (
        <Select
          label={kind === 'issue' ? 'المشروع' : 'المشروع (لو الهالك بتاعه)'}
          value={project}
          onChange={setProject}
          placeholder={kind === 'issue' ? 'اختار' : 'من غير مشروع'}
          options={d.projects.map((p) => ({ value: p.id, label: p.label }))}
        />
      )}
      {kind !== 'transfer' && (
        <>
          <TextInput
            label={`الكمية${mat ? ` (${mat.base_unit})` : ''}`}
            value={qty}
            onChange={setQty}
            inputMode="decimal"
            ltr
          />
          {kind !== 'return' &&
            material &&
            unitOptions(d, material, mat?.base_unit).length > 0 && (
              <Select
                label="بوحدة"
                value={unit}
                onChange={setUnit}
                placeholder={`الوحدة الأساسية (${mat?.base_unit ?? ''})`}
                options={unitOptions(d, material, mat?.base_unit)}
              />
            )}
        </>
      )}
      {kind === 'waste' && !project && (
        <TextInput
          label="السبب (مطلوب لو من غير مشروع)"
          value={reason}
          onChange={setReason}
        />
      )}
      {kind === 'transfer' && (
        <TextInput label="المكان الجديد" value={place} onChange={setPlace} />
      )}
      <DateField label="التاريخ (اختياري)" value={date} onChange={setDate} />
      <Submit
        label="تسجيل"
        done="اتسجّلت الحركة"
        onDone={done}
        run={async () => {
          const q = kind === 'transfer' ? 1 : parseQuantity(qty);
          if (q === null)
            fail('الكمية لازم تكون أكبر من صفر وبحد أقصى 3 أرقام عشرية');
          const common = { p_request_id: rid.get(), p_date: date || null };
          if (kind === 'issue')
            await rpc('issue_stock', {
              ...common,
              p_material_id: material,
              p_project_id: project,
              p_quantity: q,
              p_unit_id: unit || null,
              p_note: null,
            });
          else if (kind === 'return')
            await rpc('return_stock', {
              ...common,
              p_issue_id: issueId,
              p_quantity: q,
              p_unit_id: null,
              p_note: null,
            });
          else if (kind === 'waste')
            await rpc('waste_stock', {
              ...common,
              p_material_id: material,
              p_quantity: q,
              p_reason: reason || null,
              p_project_id: project || null,
              p_unit_id: unit || null,
              p_note: null,
            });
          else
            await rpc('transfer_stock', {
              ...common,
              p_material_id: material,
              p_to_location: place,
              p_note: null,
            });
        }}
      />
    </section>
  );
}

function CountTab({ d, onChanged }: { d: Data; onChanged: () => void }) {
  const { can } = useAuth();
  const rid = useRequestId();
  const [material, setMaterial] = useState('');
  const [counted, setCounted] = useState('');
  const [reason, setReason] = useState('');
  const [value, setValue] = useState('');
  if (!can('inventory.adjust'))
    return (
      <EmptyState
        title="الجرد محتاج صلاحية تسوية المخزون"
        hint="اطلب من المسؤول."
      />
    );
  const mat = d.stock.find((s) => s.material_id === material);
  const c = parseCount(counted);
  const diff = mat && c !== null ? c - Number(mat.quantity) : null;
  const needsValue =
    mat && diff !== null && diff > 0 && Number(mat.quantity) === 0;
  return (
    <section className="rounded-card border border-line bg-surface p-4">
      <Select
        label="الخامة"
        value={material}
        onChange={setMaterial}
        placeholder="اختار"
        options={d.stock.map((s) => ({
          value: s.material_id,
          label: `${s.name} (الدفاتر ${Q(s.quantity)} ${s.base_unit})`,
        }))}
      />
      <TextInput
        label="الكمية اللي اتعدّت فعلاً"
        value={counted}
        onChange={setCounted}
        inputMode="decimal"
        ltr
      />
      {mat && diff !== null && diff !== 0 && (
        <p className="mb-2 text-sm">
          الفرق: <strong className="ltr">{Q(diff)}</strong> {mat.base_unit} (
          {diff < 0
            ? 'عجز بيتحمّل على خسائر المخزون'
            : 'زيادة بتقلّل خسائر المخزون'}
          ).
        </p>
      )}
      {needsValue && (
        <MoneyInput
          label="قيمة الكمية اللي لقيتها (مفيش رصيد نسعّر بيه)"
          value={value}
          onChange={setValue}
        />
      )}
      <TextInput label="السبب" value={reason} onChange={setReason} />
      <Submit
        label="تسوية الجرد"
        done="اتسجّل الجرد"
        onDone={() => {
          rid.renew();
          setCounted('');
          setReason('');
          onChanged();
        }}
        run={async () => {
          if (c === null) fail('اكتب الكمية المعدودة (صفر أو أكتر)');
          let total: number | null = null;
          if (needsValue) {
            const r = parseMoney(value);
            if (!r.ok || r.piasters <= 0n) fail('اكتب قيمة أكبر من صفر');
            else total = Number(r.piasters);
          }
          await rpc('adjust_stock', {
            p_request_id: rid.get(),
            p_material_id: material,
            p_counted_quantity: c,
            p_reason: reason,
            p_unit_id: null,
            p_total_value: total,
            p_date: null,
          });
        }}
      />
    </section>
  );
}

function LogTab({ d, version }: { d: Data; version: number }) {
  const [material, setMaterial] = useState('');
  const res = useQuery(() => {
    let q = supabase
      .from('stock_movements')
      .select(
        'id,seq,material_id,kind,movement_date,quantity,value,project_id,reason,note',
      )
      .order('seq', { ascending: false })
      .limit(300);
    if (material) q = q.eq('material_id', material);
    return unwrap<Movement[]>(q);
  }, [material, version]);
  const name = (id: string) =>
    d.stock.find((s) => s.material_id === id)?.name ?? '';
  return (
    <>
      <Select
        label="الخامة"
        value={material}
        onChange={setMaterial}
        placeholder="كل الخامات"
        options={d.stock.map((s) => ({ value: s.material_id, label: s.name }))}
      />
      {res.loading ? (
        <LoadingState />
      ) : res.error ? (
        <ErrorState message={res.error} onRetry={res.reload} />
      ) : (res.data ?? []).length === 0 ? (
        <EmptyState title="مفيش حركات" />
      ) : (
        <div className="max-w-full overflow-x-auto rounded-card border border-line bg-surface">
          <table className="w-full min-w-max text-sm">
            <thead className="bg-bg text-muted">
              <tr>
                {[
                  'التاريخ',
                  'الخامة',
                  'النوع',
                  'الكمية',
                  'القيمة',
                  'السبب',
                ].map((h) => (
                  <th key={h} className="p-2 text-start">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(res.data ?? []).map((m) => (
                <tr key={m.id} className="border-t border-line">
                  <td className="p-2">{formatDate(m.movement_date)}</td>
                  <td className="p-2">{name(m.material_id)}</td>
                  <td className="p-2">{MOVEMENT_LABEL[m.kind] ?? m.kind}</td>
                  <td className="ltr p-2">{Q(m.quantity)}</td>
                  <td className="ltr p-2">{M(m.value)}</td>
                  <td className="p-2">{m.reason ?? m.note ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function PricesTab({ d }: { d: Data }) {
  const res = useQuery(
    () =>
      unwrap<Price[]>(
        supabase
          .from('material_recent_prices')
          .select(
            'material_id,movement_date,supplier_name,doc_number,unit_price,change_percent,recency',
          )
          .order('material_id')
          .order('recency'),
      ),
    [],
  );
  if (res.loading) return <LoadingState />;
  if (res.error) return <ErrorState message={res.error} onRetry={res.reload} />;
  const rows = res.data ?? [];
  if (rows.length === 0)
    return (
      <EmptyState
        title="مفيش مشتريات لسه"
        hint="الأسعار بتظهر من سطور 'مخزون' في الفواتير والمصروفات."
      />
    );
  return (
    <div className="max-w-full overflow-x-auto rounded-card border border-line bg-surface">
      <table className="w-full min-w-max text-sm">
        <thead className="bg-bg text-muted">
          <tr>
            {[
              'الخامة',
              'التاريخ',
              'المورد',
              'المستند',
              'سعر الوحدة',
              'التغيير',
            ].map((h) => (
              <th key={h} className="p-2 text-start">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-line">
              <td className="p-2">
                {d.stock.find((s) => s.material_id === r.material_id)?.name}
              </td>
              <td className="p-2">{formatDate(r.movement_date)}</td>
              <td className="p-2">{r.supplier_name ?? '—'}</td>
              <td className="ltr p-2">{r.doc_number ?? ''}</td>
              <td className="ltr p-2">
                {formatMoney(BigInt(Math.round(Number(r.unit_price))))}
              </td>
              <td className="ltr p-2">
                {r.change_percent == null
                  ? '—'
                  : `${r.change_percent > 0 ? '+' : ''}${r.change_percent}%`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ClaimsTab({
  d,
  version,
  onChanged,
}: {
  d: Data;
  version: number;
  onChanged: () => void;
}) {
  const { can } = useAuth();
  const res = useQuery(
    () =>
      unwrap<Claim[]>(
        supabase
          .from('supplier_claims')
          .select(
            'id,claim_number,supplier_id,rejected_quantity,amount,description,state,closing_note',
          )
          .order('created_at', { ascending: false })
          .limit(300),
      ),
    [version],
  );
  const [supplier, setSupplier] = useState('');
  const [qty, setQty] = useState('');
  const [text, setText] = useState('');
  const [amount, setAmount] = useState('');
  const [closing, setClosing] = useState<{
    id: string;
    state: 'settled' | 'cancelled';
  } | null>(null);
  const [note, setNote] = useState('');
  if (!can('finance.post') && !can('finance.view'))
    return <EmptyState title="مفيش صلاحية" />;
  return (
    <>
      <p className="mb-3 text-sm text-muted">
        مطالبة بتسجّل شغل المطبعة المرفوض عشان تتابع حقك عند المورد. مش بتعمل قيد
        محاسبي لحد ما يوصل إشعار دائن.
      </p>
      {can('finance.post') && (
        <section className="mb-4 rounded-card border border-line bg-surface p-4">
          <h2 className="mb-2 font-bold">مطالبة جديدة</h2>
          <Select
            label="المورد"
            value={supplier}
            onChange={setSupplier}
            placeholder="اختار"
            options={d.suppliers.map((s) => ({ value: s.id, label: s.label }))}
          />
          <TextInput
            label="الكمية المرفوضة"
            value={qty}
            onChange={setQty}
            inputMode="decimal"
            ltr
          />
          <TextInput label="الوصف" value={text} onChange={setText} />
          <MoneyInput
            label="قيمة المطالبة (اختياري)"
            value={amount}
            onChange={setAmount}
          />
          <Submit
            label="تسجيل المطالبة"
            done="اتسجّلت المطالبة"
            onDone={() => {
              setQty('');
              setText('');
              setAmount('');
              onChanged();
            }}
            run={async () => {
              const q = parseQuantity(qty);
              if (q === null) fail('الكمية المرفوضة لازم تكون أكبر من صفر');
              let a: number | null = null;
              if (amount.trim()) {
                const r = parseMoney(amount);
                if (!r.ok) fail('القيمة غير صحيحة');
                else a = Number(r.piasters);
              }
              await rpc('create_supplier_claim', {
                p_supplier_id: supplier,
                p_rejected_quantity: q,
                p_description: text,
                p_amount: a,
                p_work_item_id: null,
              });
            }}
          />
        </section>
      )}
      {res.loading ? (
        <LoadingState />
      ) : res.error ? (
        <ErrorState message={res.error} onRetry={res.reload} />
      ) : (res.data ?? []).length === 0 ? (
        <EmptyState title="مفيش مطالبات" />
      ) : (
        <ul className="space-y-2">
          {(res.data ?? []).map((c) => (
            <li
              key={c.id}
              className="rounded-card border border-line bg-surface p-3 text-sm"
            >
              <div className="flex flex-wrap items-center gap-2">
                <strong className="ltr">{c.claim_number}</strong>
                <span>
                  {d.suppliers.find((s) => s.id === c.supplier_id)?.label}
                </span>
                <StatusBadge tone={c.state === 'open' ? 'warn' : 'neutral'}>
                  {c.state === 'open'
                    ? 'مفتوحة'
                    : c.state === 'settled'
                      ? 'اتسوّت'
                      : 'اتلغت'}
                </StatusBadge>
                {c.amount != null && <span className="ltr">{M(c.amount)}</span>}
              </div>
              <p>
                {c.description} · مرفوض {Q(c.rejected_quantity)}
              </p>
              {c.closing_note && <p className="text-muted">{c.closing_note}</p>}
              {c.state === 'open' && can('finance.post') && (
                <div className="mt-2 flex gap-2">
                  <Button
                    variant="secondary"
                    onClick={() => setClosing({ id: c.id, state: 'settled' })}
                  >
                    اتسوّت
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => setClosing({ id: c.id, state: 'cancelled' })}
                  >
                    إلغاء
                  </Button>
                </div>
              )}
              {closing?.id === c.id && (
                <div className="mt-2">
                  <TextInput
                    label="ملاحظة (مطلوبة)"
                    value={note}
                    onChange={setNote}
                  />
                  <Submit
                    label="تأكيد"
                    done="اتقفلت المطالبة"
                    onDone={() => {
                      setClosing(null);
                      setNote('');
                      onChanged();
                    }}
                    run={() =>
                      rpc('close_supplier_claim', {
                        p_claim_id: c.id,
                        p_state: closing.state,
                        p_note: note,
                      })
                    }
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

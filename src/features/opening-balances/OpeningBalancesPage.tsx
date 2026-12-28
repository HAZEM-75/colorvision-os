import { useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { rpc, unwrap } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { formatDate } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { useAuth } from '../../lib/auth';
import { useQuery } from '../../lib/useQuery';
import { useToast } from '../../components/Toast';
import { Button } from '../../components/Button';
import { PageHeader } from '../../components/PageHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { DateField, Select, TextArea, TextInput } from '../../components/Field';
import { MoneyInput } from '../../components/MoneyInput';
import { ErrorState, LoadingState } from '../../components/States';
import { ReasonRpc } from '../money-in/shared';
import {
  KIND,
  KINDS,
  emptyItem,
  fromSaved,
  newDraft,
  toRpcLines,
  type Draft,
  type DraftItem,
  type Kind,
  type PartySource,
} from './lines';

type Doc = {
  id: string;
  doc_number: string;
  state: 'posted' | 'reversed';
  go_live_date: string;
  lines: Record<string, unknown>[];
  difference: number;
  note: string | null;
  created_at: string;
  reversal_reason: string | null;
};
type Opt = { id: string; name: string };
type Account = { code: string; name: string };
type Preview = {
  difference: number;
  total_debit: number;
  total_credit: number;
  accounts: { account: string; debit: number; credit: number }[];
  lines: { line_no: number; name: string | null; kind: Kind }[];
};
type Parties = Record<Exclude<PartySource, null>, Opt[]>;

const M = (n: number) => formatMoney(BigInt(n));

const opts = (rows: { id: string; name: string | null }[]): Opt[] =>
  rows.map((r) => ({ id: r.id, name: r.name ?? '' }));

async function loadParties(): Promise<Parties> {
  const some = (
    table:
      'cash_accounts' | 'clients' | 'suppliers' | 'contractors' | 'partners',
  ) =>
    unwrap<{ id: string; name: string }[]>(
      supabase.from(table).select('id,name').order('name').limit(2000),
    ).then(opts);
  const [cash_accounts, clients, suppliers, contractors, partners, staff] =
    await Promise.all([
      some('cash_accounts'),
      some('clients'),
      some('suppliers'),
      some('contractors'),
      some('partners'),
      unwrap<{ id: string; display_name_ar: string }[]>(
        supabase
          .from('profiles')
          .select('id,display_name_ar')
          .order('display_name_ar')
          .limit(500),
      ),
    ]);
  const employees = staff.map((r) => ({ id: r.id, name: r.display_name_ar }));
  const materials = await unwrap<
    { id: string; name: string; base_unit: string }[]
  >(
    supabase
      .from('materials')
      .select('id,name,base_unit')
      .order('name')
      .limit(2000),
  ).then((rows) =>
    rows.map((r) => ({ id: r.id, name: `${r.name} (${r.base_unit})` })),
  );
  return {
    materials,
    cash_accounts,
    clients,
    suppliers,
    contractors,
    employees,
    partners,
  };
}

export function OpeningBalancesPage() {
  const { can } = useAuth();
  const [version, setVersion] = useState(0);
  const res = useQuery(async () => {
    const docs = await unwrap<Doc[]>(
      supabase
        .from('opening_balances')
        .select(
          'id,doc_number,state,go_live_date,lines,difference,note,created_at,reversal_reason',
        )
        .order('created_at', { ascending: false }),
    );
    const parties = await loadParties();
    const accounts = await unwrap<Account[]>(
      supabase.from('accounts').select('code,name').order('code'),
    );
    return { docs, parties, accounts };
  }, [version]);
  const [reversing, setReversing] = useState<Doc | null>(null);
  const [seed, setSeed] = useState<Draft[] | null>(null);
  const [seedKey, setSeedKey] = useState(0);

  if (res.loading) return <LoadingState />;
  if (res.error || !res.data)
    return <ErrorState message={res.error ?? ''} onRetry={res.reload} />;
  const { docs, parties, accounts } = res.data;
  const posted = docs.find((d) => d.state === 'posted');
  const lastReversed = docs.find((d) => d.state === 'reversed');
  const refresh = () => setVersion((v) => v + 1);
  const nameOf = (src: PartySource, id: unknown) =>
    src && typeof id === 'string'
      ? (parties[src].find((p) => p.id === id)?.name ?? '…')
      : '';

  return (
    <>
      <PageHeader
        title="الأرصدة الافتتاحية"
        subtitle="الأرصدة اللي النظام بيبدأ بيها: خزنة، مديونيات، مستحقات، شركاء، وشغل جاري. مستند واحد مسجّل في المرة."
      />
      {posted && (
        <section className="mb-6 rounded-card border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-bold">المستند المسجّل</h2>
            <span className="ltr font-semibold">{posted.doc_number}</span>
            <StatusBadge tone="ok">مسجّل</StatusBadge>
            <span className="text-sm">
              تاريخ البداية: {formatDate(posted.go_live_date)}
            </span>
            {can('finance.reverse') && (
              <Button variant="danger" onClick={() => setReversing(posted)}>
                عكس المستند
              </Button>
            )}
          </div>
          <p className="mt-2 rounded-ctl bg-bg p-2 text-sm">
            الفرق اللي راح لحساب 3900 (أرصدة افتتاحية):{' '}
            <strong className="ltr">{M(posted.difference)}</strong>. ده ناتج
            الأصول ناقص الديون ورأس المال، ومش بيتحسب ربح.
          </p>
          {posted.note && <p className="mt-1 text-sm">{posted.note}</p>}
          <LinesList lines={posted.lines} nameOf={nameOf} />
        </section>
      )}
      {!posted && can('finance.post') && (
        <EntryForm
          key={seedKey}
          parties={parties}
          accounts={accounts}
          seed={seed}
          lastReversed={lastReversed}
          onUseReversed={() => {
            setSeed(fromSaved(lastReversed?.lines));
            setSeedKey((k) => k + 1);
          }}
          onPosted={() => {
            setSeed(null);
            refresh();
          }}
        />
      )}
      {!posted && !can('finance.post') && (
        <p className="text-sm text-muted">
          مفيش مستند مسجّل. التسجيل محتاج صلاحية تسجيل الحسابات.
        </p>
      )}
      {docs.some((d) => d.state === 'reversed') && (
        <section className="mt-6">
          <h2 className="mb-2 font-bold">مستندات معكوسة</h2>
          <ul className="space-y-1 text-sm">
            {docs
              .filter((d) => d.state === 'reversed')
              .map((d) => (
                <li
                  key={d.id}
                  className="rounded-ctl border border-line bg-surface p-2"
                >
                  <span className="ltr font-semibold">{d.doc_number}</span> ·{' '}
                  {formatDate(d.go_live_date)} · سبب العكس: {d.reversal_reason}
                </li>
              ))}
          </ul>
        </section>
      )}
      {reversing && (
        <ReasonRpc
          title={`عكس الأرصدة الافتتاحية ${reversing.doc_number}`}
          confirmLabel="اعكس المستند"
          danger
          fn="reverse_opening_balances"
          args={{ p_opening_id: reversing.id }}
          onClose={() => setReversing(null)}
          onDone={refresh}
        />
      )}
    </>
  );
}

function LinesList({
  lines,
  nameOf,
}: {
  lines: Record<string, unknown>[];
  nameOf: (src: PartySource, id: unknown) => string;
}) {
  return (
    <ul className="mt-3 space-y-1 text-sm">
      {lines.map((l, i) => {
        const k = KIND[l.kind as Kind];
        if (!k) return null;
        const who = k.partyField ? nameOf(k.party, l[k.partyField]) : '';
        return (
          <li
            key={i}
            className="flex flex-wrap justify-between gap-2 border-b border-line py-1"
          >
            <span>
              {k.label}
              {who ? ` · ${who}` : ''}
              {l.kind === 'fixed_asset' ? ` · ${String(l.description)}` : ''}
              {l.kind === 'stock' && l.quantity != null
                ? ` · الكمية ${String(l.quantity)}`
                : ''}
              {l.kind === 'open_project' && l.title
                ? ` · ${String(l.title)}`
                : ''}
            </span>
            <span className="ltr font-semibold">
              {l.kind === 'open_project'
                ? `عربون ${M(Number(l.deposit ?? 0))} / تكلفة ${M(Number(l.cost_to_date ?? 0))}`
                : M(Number(l.amount ?? 0))}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function EntryForm({
  parties,
  accounts,
  seed,
  lastReversed,
  onUseReversed,
  onPosted,
}: {
  parties: Parties;
  accounts: Account[];
  seed: Draft[] | null;
  lastReversed: Doc | undefined;
  onUseReversed: () => void;
  onPosted: () => void;
}) {
  const toast = useToast();
  const [date, setDate] = useState(
    lastReversed && seed ? lastReversed.go_live_date : '',
  );
  const [note, setNote] = useState('');
  const [drafts, setDrafts] = useState<Draft[]>(seed ?? []);
  const [kindToAdd, setKindToAdd] = useState<Kind>('cash');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{
    snap: string;
    data: Preview;
  } | null>(null);
  const rid = useRef<{ snap: string; id: string }>({ snap: '', id: '' });

  const conv = toRpcLines(drafts);
  const snap = JSON.stringify([date, conv.ok ? conv.lines : null, note.trim()]);
  const fresh = preview?.snap === snap;
  const patch = (key: string, p: Partial<Draft>) =>
    setDrafts((ds) => ds.map((d) => (d.key === key ? { ...d, ...p } : d)));
  const codeName = (code: string) =>
    accounts.find((a) => a.code === code)?.name ?? '';

  const check = (): string | null => {
    if (!date) return 'اختار تاريخ بداية التشغيل';
    return conv.ok ? null : conv.error;
  };
  const doPreview = async () => {
    setErr('');
    const problem = check();
    if (problem || !conv.ok) return setErr(problem ?? '');
    setBusy(true);
    try {
      const data = await rpc<Preview>('preview_opening_balances', {
        p_go_live_date: date,
        p_lines: conv.lines,
      });
      setPreview({ snap, data });
    } catch (e) {
      setPreview(null);
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const doPost = async () => {
    setErr('');
    if (!conv.ok || !fresh) return;
    // The same request id is reused for a retry of the same document, and replaced as soon as anything changes.
    if (rid.current.snap !== snap)
      rid.current = { snap, id: crypto.randomUUID() };
    setBusy(true);
    try {
      await rpc('post_opening_balances', {
        p_request_id: rid.current.id,
        p_go_live_date: date,
        p_lines: conv.lines,
        p_note: note.trim() || null,
      });
      toast('اتسجّلت الأرصدة الافتتاحية');
      onPosted();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-card border border-line bg-surface p-4">
      <h2 className="mb-1 font-bold">أرصدة جديدة</h2>
      <p className="mb-3 text-sm text-muted">
        اكتب الأرصدة، اضغط معاينة تشوف القيد والفرق، وبعدين سجّل. المعاينة مش
        بتكتب أي حاجة في النظام.
      </p>
      {lastReversed && !seed && (
        <Button variant="secondary" className="mb-3" onClick={onUseReversed}>
          ابدأ من المستند المعكوس {lastReversed.doc_number}
        </Button>
      )}
      <DateField
        label="تاريخ بداية التشغيل"
        value={date}
        onChange={setDate}
        required
      />
      {drafts.map((d, i) => (
        <LineEditor
          key={d.key}
          n={i + 1}
          d={d}
          parties={parties}
          onChange={(p) => patch(d.key, p)}
          onRemove={() => setDrafts((ds) => ds.filter((x) => x.key !== d.key))}
        />
      ))}
      <div className="mb-3 flex flex-wrap items-end gap-2">
        <div className="min-w-48 flex-1">
          <Select
            label="إضافة سطر"
            value={kindToAdd}
            onChange={(v) => setKindToAdd(v as Kind)}
            options={KINDS.map((k) => ({ value: k.kind, label: k.label }))}
          />
        </div>
        <Button
          variant="secondary"
          className="mb-3"
          onClick={() => setDrafts((ds) => [...ds, newDraft(kindToAdd)])}
        >
          إضافة
        </Button>
      </div>
      <TextArea
        label="ملاحظة (اختياري)"
        value={note}
        onChange={setNote}
        rows={2}
      />
      {err && (
        <p
          role="alert"
          className="mb-2 rounded-ctl bg-danger-soft p-2 text-sm font-semibold text-danger"
        >
          {err}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" disabled={busy} onClick={doPreview}>
          معاينة
        </Button>
        <Button disabled={busy || !fresh} onClick={doPost}>
          تسجيل الأرصدة
        </Button>
      </div>
      {preview && !fresh && (
        <p className="mt-2 text-sm text-muted">
          اتغيّر حاجة بعد المعاينة. اعمل معاينة تاني قبل التسجيل.
        </p>
      )}
      {preview && fresh && <PreviewBox p={preview.data} codeName={codeName} />}
    </section>
  );
}

function PreviewBox({
  p,
  codeName,
}: {
  p: Preview;
  codeName: (c: string) => string;
}) {
  return (
    <div className="mt-4 rounded-ctl border border-line p-3">
      <h3 className="mb-2 font-bold">معاينة القيد</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-start text-muted">
              <th className="p-1 text-start">الحساب</th>
              <th className="p-1 text-start">مدين</th>
              <th className="p-1 text-start">دائن</th>
            </tr>
          </thead>
          <tbody>
            {p.accounts.map((a) => (
              <tr key={a.account} className="border-t border-line">
                <td className="p-1">
                  <span className="ltr">{a.account}</span> {codeName(a.account)}
                </td>
                <td className="ltr p-1">{a.debit ? M(a.debit) : ''}</td>
                <td className="ltr p-1">{a.credit ? M(a.credit) : ''}</td>
              </tr>
            ))}
            <tr className="border-t border-line font-bold">
              <td className="p-1">الإجمالي</td>
              <td className="ltr p-1">{M(p.total_debit)}</td>
              <td className="ltr p-1">{M(p.total_credit)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-2 rounded-ctl bg-warn-soft p-2 text-sm">
        الفرق اللي هيروح لحساب 3900 (أرصدة افتتاحية):{' '}
        <strong className="ltr">{M(p.difference)}</strong>. هيفضل ظاهر، ومش
        بيدخل في الأرباح.
      </p>
    </div>
  );
}

function LineEditor({
  n,
  d,
  parties,
  onChange,
  onRemove,
}: {
  n: number;
  d: Draft;
  parties: Parties;
  onChange: (p: Partial<Draft>) => void;
  onRemove: () => void;
}) {
  const k = KIND[d.kind];
  const setItem = (i: number, p: Partial<DraftItem>) =>
    onChange({ items: d.items.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  return (
    <div className="mb-3 rounded-ctl border border-line p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <strong>
          {n}. {k.label}
        </strong>
        <Button variant="ghost" onClick={onRemove}>
          حذف السطر
        </Button>
      </div>
      {k.hint && <p className="mb-2 text-xs text-muted">{k.hint}</p>}
      {k.party && !d.projectId && (
        <Select
          label={k.partyLabel}
          value={d.party}
          onChange={(v) => onChange({ party: v })}
          placeholder="اختار"
          options={parties[k.party].map((o) => ({
            value: o.id,
            label: o.name,
          }))}
        />
      )}
      {d.projectId && (
        <p className="mb-2 text-sm">
          مشروع موجود من المستند المعكوس: {d.title || 'مشروع شغّال'}. هيتسجّل بنفس
          العربون والتكلفة تحت.
        </p>
      )}
      {d.kind === 'stock' && (
        <TextInput
          label="الكمية"
          value={d.quantity}
          onChange={(v) => onChange({ quantity: v })}
          inputMode="decimal"
          ltr
        />
      )}
      {d.kind === 'fixed_asset' && (
        <TextInput
          label="وصف الأصل"
          value={d.description}
          onChange={(v) => onChange({ description: v })}
        />
      )}
      {d.kind === 'open_project' ? (
        <>
          {!d.projectId && (
            <>
              <TextInput
                label="اسم المشروع"
                value={d.title}
                onChange={(v) => onChange({ title: v })}
              />
              {d.items.map((it, i) => (
                <div
                  key={i}
                  className="mb-2 rounded-ctl bg-bg p-2"
                  aria-label={`بند ${i + 1}`}
                >
                  <TextInput
                    label={`بند ${i + 1}: الوصف`}
                    value={it.description}
                    onChange={(v) => setItem(i, { description: v })}
                  />
                  <TextInput
                    label="الكمية المتبقية للتسليم"
                    value={it.quantity}
                    onChange={(v) => setItem(i, { quantity: v })}
                    inputMode="decimal"
                    ltr
                  />
                  <MoneyInput
                    label="سعر الوحدة"
                    value={it.unitPrice}
                    onChange={(t) => setItem(i, { unitPrice: t })}
                  />
                  <MoneyInput
                    label="التكلفة المتوقعة للبند (اختياري)"
                    value={it.expectedCost}
                    onChange={(t) => setItem(i, { expectedCost: t })}
                  />
                  {d.items.length > 1 && (
                    <Button
                      variant="ghost"
                      onClick={() =>
                        onChange({ items: d.items.filter((_, j) => j !== i) })
                      }
                    >
                      حذف البند
                    </Button>
                  )}
                </div>
              ))}
              <Button
                variant="secondary"
                className="mb-3"
                onClick={() => onChange({ items: [...d.items, emptyItem()] })}
              >
                إضافة بند
              </Button>
            </>
          )}
          <MoneyInput
            label="العربون الماسكينه (اختياري)"
            value={d.deposit}
            onChange={(t) => onChange({ deposit: t })}
          />
          <MoneyInput
            label="التكلفة اللي اتصرفت لحد دلوقتي (اختياري)"
            value={d.cost}
            onChange={(t) => onChange({ cost: t })}
          />
        </>
      ) : (
        <MoneyInput
          label="المبلغ"
          value={d.amount}
          allowNegative={k.signed}
          onChange={(t) => onChange({ amount: t })}
        />
      )}
    </div>
  );
}

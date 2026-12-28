import { useState } from 'react';
import { Link } from 'react-router';
import { DataTable } from '../../components/DataTable';
import { Select, TextInput } from '../../components/Field';
import { FilterBar } from '../../components/FilterBar';
import { PageHeader } from '../../components/PageHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { formatDate, todayCairo } from '../../lib/dates';
import { unwrap } from '../../lib/rpc';
import { supabase } from '../../lib/supabase';
import { useQuery } from '../../lib/useQuery';
import { ExportButton } from '../exports/ExportButton';
import { fm } from '../money-out/labels';
import { ListTable } from '../money-out/ui';
import { LIFECYCLE_LABEL } from '../projects/labels';
import { normalizeArabic } from '../projects/normalize';
import { DIVISION_LABEL, DIVISION_OPTIONS } from '../quotations/labels';
import {
  KIND_LABEL,
  KIND_OPTIONS,
  STATE_LABEL,
  STATE_TONE,
} from '../work-items/labels';
import { useLookups } from '../work-items/lookups';

const PAGE = 25;
const MISSING = 'غير مسجلة';
const link = 'font-semibold text-brand';

/** Expected (contract, expected cost) against actual (ledger). */
export function ProfitabilityPage() {
  const [q, setQ] = useState('');
  const [lifecycle, setLifecycle] = useState('');
  const [division, setDivision] = useState('');
  const [page, setPage] = useState(0);
  const change = (set: (v: string) => void) => (v: string) => {
    set(v);
    setPage(0);
  };
  const build = () => {
    let b = supabase
      .from('project_profitability')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false });
    const t = normalizeArabic(q)
      .replace(/[%,()_\\]/g, ' ')
      .trim();
    if (t)
      b = b.or(
        `title_search.ilike.%${t}%,client_name_search.ilike.%${t}%,project_number.ilike.%${t}%`,
      );
    if (lifecycle) b = b.eq('lifecycle', lifecycle);
    if (division) b = b.eq('division', division);
    return b;
  };
  const res = useQuery(async () => {
    const { data, count, error } = await build().range(
      page * PAGE,
      page * PAGE + PAGE - 1,
    );
    if (error) throw error;
    return { rows: data ?? [], count: count ?? 0 };
  }, [q, lifecycle, division, page]);
  return (
    <>
      <PageHeader
        title="ربحية المشاريع"
        subtitle="المتوقع من العقد، والفعلي من الحسابات. مجمل الربح = إيراد اللي اتسلّم ناقص تكلفته، من غير المصاريف العامة."
        actions={
          <ExportButton
            title="ربحية المشاريع"
            build={build}
            columns={[
              { key: 'project_number', header: 'رقم المشروع' },
              { key: 'title', header: 'المشروع' },
              { key: 'client_name', header: 'العميل' },
              { key: 'division', header: 'القسم' },
              { key: 'lifecycle', header: 'الحالة' },
              { key: 'contract_value', header: 'قيمة العقد', type: 'money' },
              { key: 'expected_cost', header: 'تكلفة متوقعة', type: 'money' },
              { key: 'cost_note', header: 'ملاحظة على التكلفة' },
              { key: 'expected_profit', header: 'ربح متوقع', type: 'money' },
              { key: 'revenue', header: 'إيراد فعلي', type: 'money' },
              { key: 'actual_cost', header: 'تكلفة فعلية', type: 'money' },
              {
                key: 'cost_of_sales',
                header: 'تكلفة اللي اتسلّم',
                type: 'money',
              },
              { key: 'gross_profit', header: 'مجمل الربح', type: 'money' },
              { key: 'label', header: 'مؤقت أو نهائي' },
            ]}
            map={(r) => ({
              ...r,
              division: DIVISION_LABEL[String(r.division)] ?? r.division,
              lifecycle: LIFECYCLE_LABEL[String(r.lifecycle)] ?? r.lifecycle,
              cost_note: r.expected_cost_missing ? 'ناقصة أو غير مسجلة' : '',
              label: r.is_provisional ? 'مؤقت' : 'نهائي',
            })}
          />
        }
      />
      <FilterBar
        onReset={() => {
          setQ('');
          setLifecycle('');
          setDivision('');
          setPage(0);
        }}
      >
        <TextInput
          label="بحث"
          value={q}
          onChange={change(setQ)}
          placeholder="رقم أو اسم المشروع أو العميل"
        />
        <Select
          label="حالة المشروع"
          value={lifecycle}
          onChange={change(setLifecycle)}
          placeholder="الكل"
          options={Object.entries(LIFECYCLE_LABEL).map(([value, label]) => ({
            value,
            label,
          }))}
        />
        <Select
          label="القسم"
          value={division}
          onChange={change(setDivision)}
          placeholder="الكل"
          options={DIVISION_OPTIONS}
        />
      </FilterBar>
      <DataTable
        rows={res.data?.rows ?? []}
        rowKey={(r) => String(r.project_id)}
        loading={res.loading}
        error={res.error}
        onRetry={res.reload}
        emptyTitle="مفيش مشاريع بالفلاتر دي"
        emptyHint="المشروع بيظهر هنا أول ما يتعمل من عرض سعر مقبول."
        page={page}
        pageSize={PAGE}
        total={res.data?.count ?? 0}
        onPageChange={setPage}
        columns={[
          {
            key: 'p',
            header: 'المشروع',
            render: (r) => (
              <>
                <Link className={link} to={`/projects/${r.project_id}`}>
                  {r.project_number}
                </Link>{' '}
                {r.title}
                <span className="block text-xs text-muted">
                  {r.client_name}
                </span>
              </>
            ),
          },
          {
            key: 'cv',
            header: 'قيمة العقد',
            numeric: true,
            render: (r) => fm(r.contract_value),
          },
          {
            key: 'ec',
            header: 'تكلفة متوقعة',
            numeric: true,
            render: (r) =>
              !r.expected_cost ? (
                MISSING
              ) : (
                <>
                  {fm(r.expected_cost)}
                  {r.expected_cost_missing && (
                    <span className="block text-xs text-warn">
                      في بنود تكلفتها غير مسجلة
                    </span>
                  )}
                </>
              ),
          },
          {
            key: 'ep',
            header: 'ربح متوقع',
            numeric: true,
            render: (r) =>
              r.expected_profit === null ? '—' : fm(r.expected_profit),
          },
          {
            key: 'rv',
            header: 'إيراد فعلي',
            numeric: true,
            render: (r) => fm(r.revenue),
          },
          {
            key: 'ac',
            header: 'تكلفة فعلية',
            numeric: true,
            render: (r) => fm(r.actual_cost),
          },
          {
            key: 'gp',
            header: 'مجمل الربح',
            numeric: true,
            render: (r) => (
              <span className="inline-flex items-center gap-2">
                <span
                  className={(r.gross_profit ?? 0) < 0 ? 'text-danger' : ''}
                >
                  {fm(r.gross_profit)}
                </span>
                <StatusBadge tone={r.is_provisional ? 'warn' : 'ok'}>
                  {r.is_provisional ? 'مؤقت' : 'نهائي'}
                </StatusBadge>
              </span>
            ),
          },
        ]}
      />
    </>
  );
}

const BUCKETS = [
  ['d0_30', 'لحد 30 يوم'],
  ['d31_60', '31 - 60'],
  ['d61_90', '61 - 90'],
  ['d90_plus', 'أكتر من 90'],
] as const;
const PARTY_LABEL: Record<string, string> = {
  client: 'عميل',
  supplier: 'مورد',
  contractor: 'مقاول',
};

/** Client debts, or what we owe suppliers and contractors, by age. */
export function AgingPage({ clients }: { clients?: boolean }) {
  const [party, setParty] = useState('');
  const [older, setOlder] = useState('');
  const title = clients ? 'أعمار ديون العملاء' : 'مستحقات الموردين والمقاولين';
  const onAccount = clients ? 'عربون عندنا' : 'سلف مدفوعة';
  const cheques = clients ? 'شيكات لسه ما اتحصلتش' : 'شيكات لسه ما اتصرفتش';
  const build = () => {
    let b = supabase
      .from('party_aging')
      .select('*')
      .in(
        'party_type',
        clients ? ['client'] : party ? [party] : ['supplier', 'contractor'],
      )
      .order('total', { ascending: false })
      .order('party_id');
    if (older) b = b.gt('oldest_days', Number(older));
    return b;
  };
  const res = useQuery(async () => unwrap(build()), [clients, party, older]);
  const rows = res.data ?? [];
  const sum = (k: (typeof BUCKETS)[number][0] | 'total') =>
    fm(rows.reduce((a, r) => a + BigInt(r[k] ?? 0), 0n).toString());
  return (
    <>
      <PageHeader
        title={title}
        subtitle={
          clients
            ? 'العمر من تاريخ التسليم. اللي اتدفع بيتخصم من الأقدم في نفس المشروع.'
            : 'العمر من تاريخ الفاتورة أو قبول الشغل. اللي اتدفع بيتخصم من الأقدم.'
        }
        actions={
          <ExportButton
            title={title}
            build={build}
            columns={[
              { key: 'party_number', header: 'الرقم' },
              { key: 'party_name', header: 'الاسم' },
              ...(clients ? [] : [{ key: 'party_type', header: 'النوع' }]),
              ...BUCKETS.map(([key, header]) => ({
                key,
                header,
                type: 'money' as const,
              })),
              { key: 'total', header: 'الإجمالي', type: 'money' },
              { key: 'on_account', header: onAccount, type: 'money' },
              { key: 'cheques', header: cheques, type: 'money' },
              ...(clients
                ? []
                : [
                    {
                      key: 'retention',
                      header: 'ضمان محجوز',
                      type: 'money' as const,
                    },
                  ]),
            ]}
            map={(r) => ({
              ...r,
              party_type: PARTY_LABEL[String(r.party_type)] ?? r.party_type,
            })}
          />
        }
      />
      <FilterBar
        onReset={() => {
          setParty('');
          setOlder('');
        }}
      >
        {!clients && (
          <Select
            label="النوع"
            value={party}
            onChange={setParty}
            placeholder="الكل"
            options={[
              { value: 'supplier', label: 'موردين' },
              { value: 'contractor', label: 'مقاولين' },
            ]}
          />
        )}
        <Select
          label="أقدم مبلغ"
          value={older}
          onChange={setOlder}
          placeholder="كل الأعمار"
          options={['30', '60', '90'].map((d) => ({
            value: d,
            label: `أكتر من ${d} يوم`,
          }))}
        />
      </FilterBar>
      {rows.length > 0 && (
        <dl className="mb-4 grid grid-cols-2 gap-3 rounded-card border border-line bg-surface p-4 text-sm sm:grid-cols-5">
          {([...BUCKETS, ['total', 'الإجمالي']] as const).map(([k, label]) => (
            <div key={k}>
              <dt className="text-muted">{label}</dt>
              <dd className="font-bold">{sum(k)}</dd>
            </div>
          ))}
        </dl>
      )}
      <ListTable
        rows={rows}
        rowKey={(r) => `${r.party_type}-${r.party_id}`}
        loading={res.loading}
        error={res.error}
        onRetry={res.reload}
        empty="مفيش أرصدة مفتوحة"
        columns={[
          {
            key: 'n',
            header: clients ? 'العميل' : 'المورد أو المقاول',
            render: (r) => (
              <>
                <Link
                  className={link}
                  to={
                    clients
                      ? `/clients/${r.party_id}/statement`
                      : `/money/statement/${r.party_type}/${r.party_id}`
                  }
                >
                  {r.party_name}
                </Link>
                {!clients && (
                  <span className="block text-xs text-muted">
                    {PARTY_LABEL[r.party_type ?? '']}
                  </span>
                )}
              </>
            ),
          },
          ...BUCKETS.map(([k, header]) => ({
            key: k,
            header,
            numeric: true,
            render: (r: (typeof rows)[number]) => (r[k] ? fm(r[k]) : '—'),
          })),
          {
            key: 't',
            header: 'الإجمالي',
            numeric: true,
            render: (r) => <strong>{fm(r.total)}</strong>,
          },
          {
            key: 'a',
            header: onAccount,
            numeric: true,
            render: (r) => (r.on_account ? fm(r.on_account) : '—'),
          },
          {
            key: 'c',
            header: cheques,
            numeric: true,
            render: (r) => (r.cheques ? fm(r.cheques) : '—'),
          },
          ...(clients
            ? []
            : [
                {
                  key: 'r',
                  header: 'ضمان محجوز',
                  numeric: true,
                  render: (r: (typeof rows)[number]) =>
                    r.retention ? fm(r.retention) : '—',
                },
              ]),
        ]}
      />
    </>
  );
}

const daysLate = (due: string | null) =>
  due ? (Date.parse(todayCairo()) - Date.parse(due)) / 86400000 : 0;

export function OverduePage() {
  const { users } = useLookups();
  const [kind, setKind] = useState('');
  const [assignee, setAssignee] = useState('');
  const [page, setPage] = useState(0);
  const change = (set: (v: string) => void) => (v: string) => {
    set(v);
    setPage(0);
  };
  const build = () => {
    let b = supabase
      .from('work_items_list')
      .select('*', { count: 'exact' })
      .eq('is_overdue', true)
      .or('project_lifecycle.is.null,project_lifecycle.eq.active')
      .order('due_date', { ascending: true })
      .order('id');
    if (kind) b = b.eq('kind', kind);
    if (assignee) b = b.eq('assignee_id', assignee);
    return b;
  };
  const res = useQuery(async () => {
    const { data, count, error } = await build().range(
      page * PAGE,
      page * PAGE + PAGE - 1,
    );
    if (error) throw error;
    return { rows: data ?? [], count: count ?? 0 };
  }, [kind, assignee, page]);
  return (
    <>
      <PageHeader
        title="الشغل المتأخر"
        subtitle="أوامر شغل فات ميعادها ولسه ما خلصتش، الأقدم الأول."
        actions={
          <ExportButton
            title="الشغل المتأخر"
            build={build}
            columns={[
              { key: 'title', header: 'العنوان' },
              { key: 'kind', header: 'النوع' },
              { key: 'project_number', header: 'رقم المشروع' },
              { key: 'client_name', header: 'العميل' },
              { key: 'state', header: 'الحالة' },
              { key: 'assignee_name', header: 'المسؤول' },
              { key: 'due_date', header: 'الموعد', type: 'date' },
              { key: 'days', header: 'أيام التأخير', type: 'number' },
            ]}
            map={(r) => ({
              ...r,
              kind: KIND_LABEL[String(r.kind)] ?? r.kind,
              state: STATE_LABEL[String(r.state)] ?? r.state,
              days: daysLate(String(r.due_date)),
            })}
          />
        }
      />
      <FilterBar
        onReset={() => {
          setKind('');
          setAssignee('');
          setPage(0);
        }}
      >
        <Select
          label="النوع"
          value={kind}
          onChange={change(setKind)}
          placeholder="الكل"
          options={KIND_OPTIONS}
        />
        <Select
          label="المسؤول"
          value={assignee}
          onChange={change(setAssignee)}
          placeholder="الكل"
          options={users}
        />
      </FilterBar>
      <DataTable
        rows={res.data?.rows ?? []}
        rowKey={(r) => String(r.id)}
        loading={res.loading}
        error={res.error}
        onRetry={res.reload}
        emptyTitle="مفيش شغل متأخر"
        emptyHint="أي أمر شغل يفوت ميعاده هيظهر هنا."
        page={page}
        pageSize={PAGE}
        total={res.data?.count ?? 0}
        onPageChange={setPage}
        columns={[
          {
            key: 't',
            header: 'أمر الشغل',
            render: (r) => (
              <>
                <Link className={link} to={`/work-items/${r.id}`}>
                  {r.title}
                </Link>
                <span className="block text-xs text-muted">
                  {[KIND_LABEL[r.kind ?? ''], r.project_number, r.client_name]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </>
            ),
          },
          {
            key: 's',
            header: 'الحالة',
            render: (r) => (
              <StatusBadge tone={STATE_TONE[r.state ?? '']}>
                {STATE_LABEL[r.state ?? '']}
              </StatusBadge>
            ),
          },
          {
            key: 'a',
            header: 'المسؤول',
            render: (r) => r.assignee_name ?? 'مش محدد',
          },
          {
            key: 'd',
            header: 'الموعد',
            numeric: true,
            render: (r) => formatDate(r.due_date),
          },
          {
            key: 'l',
            header: 'أيام التأخير',
            numeric: true,
            render: (r) => daysLate(r.due_date),
          },
        ]}
      />
    </>
  );
}

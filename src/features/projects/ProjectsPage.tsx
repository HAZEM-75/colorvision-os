import { useState } from 'react';
import { useNavigate } from 'react-router';
import { supabase } from '../../lib/supabase';
import { formatDate } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { useQuery } from '../../lib/useQuery';
import { PageHeader } from '../../components/PageHeader';
import { DataTable } from '../../components/DataTable';
import { FilterBar } from '../../components/FilterBar';
import { TextInput, Select } from '../../components/Field';
import { StatusBadge } from '../../components/StatusBadge';
import { DIVISION_OPTIONS, DIVISION_LABEL } from '../quotations/labels';
import { LIFECYCLE_LABEL, LIFECYCLE_TONE, type ProjectListRow } from './labels';
import { normalizeArabic } from './normalize';
import { ExportButton } from '../exports/ExportButton';

const PAGE_SIZE = 25;

export function ProjectsPage() {
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [lifecycle, setLifecycle] = useState('active');
  const [division, setDivision] = useState('');
  const [overdue, setOverdue] = useState(false);
  const [page, setPage] = useState(0);
  const reset = (fn: () => void) => {
    fn();
    setPage(0);
  };

  const build = () => {
    let query = supabase
      .from('projects_list')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false });
    const t = normalizeArabic(q)
      .replace(/[%,()_\\]/g, ' ')
      .trim();
    if (t)
      query = query.or(
        `title_search.ilike.%${t}%,client_name_search.ilike.%${t}%,project_number.ilike.%${t}%,quotation_number.ilike.%${t}%`,
      );
    if (lifecycle) query = query.eq('lifecycle', lifecycle);
    if (division) query = query.eq('division', division);
    if (overdue) query = query.eq('is_overdue', true);
    return query;
  };
  const res = useQuery(async () => {
    const { data, count, error } = await build().range(
      page * PAGE_SIZE,
      page * PAGE_SIZE + PAGE_SIZE - 1,
    );
    if (error) throw error;
    return {
      rows: (data ?? []) as unknown as ProjectListRow[],
      count: count ?? 0,
    };
  }, [q, lifecycle, division, overdue, page]);

  const filtered = !!q || lifecycle !== 'active' || !!division || overdue;

  return (
    <>
      <PageHeader
        title="المشاريع"
        subtitle="المشروع بيتعمل من عرض سعر اتقبل."
        actions={
          <ExportButton
            title="المشاريع"
            build={build}
            columns={[
              { key: 'project_number', header: 'الرقم' },
              { key: 'title', header: 'العنوان' },
              { key: 'client_name', header: 'العميل' },
              { key: 'division', header: 'القسم' },
              { key: 'deadline', header: 'الموعد', type: 'date' },
              { key: 'lifecycle', header: 'الحالة' },
              { key: 'current_value', header: 'قيمة العقد', type: 'money' },
            ]}
            map={(r) => ({
              ...r,
              division: DIVISION_LABEL[String(r.division)] ?? r.division,
              lifecycle: LIFECYCLE_LABEL[String(r.lifecycle)] ?? r.lifecycle,
            })}
          />
        }
      />
      <FilterBar
        onReset={() => {
          setQ('');
          setLifecycle('active');
          setDivision('');
          setOverdue(false);
          setPage(0);
        }}
      >
        <TextInput
          label="بحث"
          type="search"
          value={q}
          placeholder="رقم المشروع، العنوان أو العميل"
          onChange={(v) => reset(() => setQ(v))}
        />
        <Select
          label="الحالة"
          value={lifecycle}
          placeholder="الكل"
          onChange={(v) => reset(() => setLifecycle(v))}
          options={Object.entries(LIFECYCLE_LABEL).map(([value, label]) => ({
            value,
            label,
          }))}
        />
        <Select
          label="القسم"
          value={division}
          placeholder="كل الأقسام"
          onChange={(v) => reset(() => setDivision(v))}
          options={DIVISION_OPTIONS}
        />
        <Select
          label="التأخير"
          value={overdue ? 'yes' : ''}
          onChange={(v) => reset(() => setOverdue(v === 'yes'))}
          options={[
            { value: '', label: 'الكل' },
            { value: 'yes', label: 'المتأخر بس' },
          ]}
        />
      </FilterBar>
      <DataTable
        columns={[
          {
            key: 'n',
            header: 'الرقم',
            render: (p) => (
              <span className="ltr font-semibold">{p.project_number}</span>
            ),
          },
          { key: 't', header: 'العنوان', render: (p) => p.title },
          { key: 'c', header: 'العميل', render: (p) => p.client_name },
          {
            key: 'd',
            header: 'القسم',
            render: (p) => DIVISION_LABEL[p.division] ?? p.division,
          },
          {
            key: 'dl',
            header: 'الموعد',
            render: (p) => (
              <span className="flex flex-wrap items-center gap-2">
                {p.deadline ? formatDate(p.deadline) : '—'}
                {p.is_overdue && <StatusBadge tone="danger">متأخر</StatusBadge>}
              </span>
            ),
          },
          {
            key: 'l',
            header: 'الحالة',
            render: (p) => (
              <StatusBadge tone={LIFECYCLE_TONE[p.lifecycle] ?? 'neutral'}>
                {LIFECYCLE_LABEL[p.lifecycle] ?? p.lifecycle}
              </StatusBadge>
            ),
          },
          {
            key: 'v',
            header: 'قيمة العقد',
            numeric: true,
            render: (p) => formatMoney(BigInt(p.current_value)),
          },
        ]}
        rows={res.data?.rows ?? []}
        rowKey={(p) => p.id}
        loading={res.loading}
        error={res.error}
        onRetry={res.reload}
        emptyTitle={filtered ? 'مفيش مشاريع مطابقة' : 'لسه مفيش مشاريع'}
        emptyHint={
          filtered
            ? 'غيّر البحث أو الفلتر.'
            : 'افتح عرض سعر مقبول واضغط «تحويل إلى مشروع».'
        }
        page={page}
        pageSize={PAGE_SIZE}
        total={res.data?.count ?? 0}
        onPageChange={setPage}
        onRowClick={(p) => nav(`/projects/${p.id}`)}
      />
    </>
  );
}

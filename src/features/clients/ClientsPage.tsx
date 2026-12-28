import { useState } from 'react';
import { useNavigate } from 'react-router';
import { supabase } from '../../lib/supabase';
import { formatDate } from '../../lib/dates';
import { useQuery } from '../../lib/useQuery';
import { PageHeader } from '../../components/PageHeader';
import { DataTable } from '../../components/DataTable';
import { FilterBar } from '../../components/FilterBar';
import { TextInput, Select } from '../../components/Field';
import { StatusBadge } from '../../components/StatusBadge';
import { Button } from '../../components/Button';
import type { ClientRow } from './labels';
import { ExportButton } from '../exports/ExportButton';

const PAGE_SIZE = 25;

export function ClientsPage() {
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('active');
  const [page, setPage] = useState(0);

  const build = () => {
    let query = supabase
      .rpc('search_clients', { p_query: q.trim() || null }, { count: 'exact' })
      .order('created_at', { ascending: false });
    if (status === 'active') query = query.is('archived_at', null);
    if (status === 'archived') query = query.not('archived_at', 'is', null);
    return query;
  };
  const res = useQuery(async () => {
    const { data, count, error } = await build().range(
      page * PAGE_SIZE,
      page * PAGE_SIZE + PAGE_SIZE - 1,
    );
    if (error) throw error;
    return { rows: (data ?? []) as unknown as ClientRow[], count: count ?? 0 };
  }, [q, status, page]);

  return (
    <>
      <PageHeader
        title="العملاء"
        subtitle="العملاء بيتأرشفوا بس، مبيتمسحوش."
        actions={
          <>
            <ExportButton
              title="العملاء"
              build={build}
              columns={[
                { key: 'name', header: 'العميل' },
                { key: 'client_number', header: 'الرقم' },
                { key: 'contact_name', header: 'المسؤول' },
                { key: 'phone', header: 'التليفون' },
                {
                  key: 'quotation_count',
                  header: 'عروض الأسعار',
                  type: 'number',
                },
                { key: 'last_activity_at', header: 'آخر نشاط', type: 'date' },
              ]}
            />
            <Button variant="secondary" onClick={() => nav('/clients/import')}>
              استيراد من Excel
            </Button>
            <Button onClick={() => nav('/clients/new')}>عميل جديد</Button>
          </>
        }
      />
      <FilterBar
        onReset={() => {
          setQ('');
          setStatus('active');
          setPage(0);
        }}
      >
        <TextInput
          label="بحث"
          type="search"
          value={q}
          placeholder="الاسم، المسؤول، التليفون أو رقم العميل"
          onChange={(v) => {
            setQ(v);
            setPage(0);
          }}
        />
        <Select
          label="الحالة"
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(0);
          }}
          options={[
            { value: 'active', label: 'نشط' },
            { value: 'archived', label: 'مؤرشف' },
            { value: 'all', label: 'الكل' },
          ]}
        />
      </FilterBar>
      <DataTable
        columns={[
          {
            key: 'n',
            header: 'العميل',
            render: (c) => (
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{c.name}</span>
                {c.archived_at && (
                  <StatusBadge tone="danger">مؤرشف</StatusBadge>
                )}
              </span>
            ),
          },
          {
            key: 'num',
            header: 'الرقم',
            render: (c) => <span className="ltr">{c.client_number}</span>,
          },
          { key: 'c', header: 'المسؤول', render: (c) => c.contact_name ?? '—' },
          {
            key: 'p',
            header: 'التليفون',
            render: (c) => <span className="ltr">{c.phone ?? '—'}</span>,
          },
          {
            key: 'q',
            header: 'عروض الأسعار',
            numeric: true,
            render: (c) => c.quotation_count,
          },
          {
            key: 'l',
            header: 'آخر نشاط',
            render: (c) =>
              c.last_activity_at ? formatDate(c.last_activity_at) : '—',
          },
        ]}
        rows={res.data?.rows ?? []}
        rowKey={(c) => c.id}
        loading={res.loading}
        error={res.error}
        onRetry={res.reload}
        emptyTitle={
          q || status !== 'active' ? 'مفيش عملاء مطابقين' : 'لسه مفيش عملاء'
        }
        emptyHint={
          q || status !== 'active'
            ? 'غيّر البحث أو الفلتر.'
            : 'ابدأ بإضافة أول عميل.'
        }
        page={page}
        pageSize={PAGE_SIZE}
        total={res.data?.count ?? 0}
        onPageChange={setPage}
        onRowClick={(c) => nav(`/clients/${c.id}`)}
      />
    </>
  );
}

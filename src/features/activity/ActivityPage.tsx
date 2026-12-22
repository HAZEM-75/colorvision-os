import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { unwrap } from '../../lib/rpc';
import { cairoDayStart, formatDateTime } from '../../lib/dates';
import { useQuery } from '../../lib/useQuery';
import { PageHeader } from '../../components/PageHeader';
import { ExportButton } from '../exports/ExportButton';
import { FilterBar } from '../../components/FilterBar';
import { DataTable } from '../../components/DataTable';
import { Dialog } from '../../components/Dialog';
import { Button } from '../../components/Button';
import { DateField, Select, TextInput } from '../../components/Field';
import { ChangesView } from './ChangesView';
import { ACTION_AR, entityLabel } from './labels';

type Log = {
  id: number;
  created_at: string;
  actor_id: string | null;
  actor_name: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  reason: string | null;
  changes: Record<string, { old?: unknown; new?: unknown }> | null;
};
const PAGE = 25;
const nextDay = (d: string) =>
  new Date(Date.parse(`${d}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);

export function ActivityPage() {
  const [actor, setActor] = useState('');
  const [entity, setEntity] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<Log | null>(null);
  const users = useQuery(
    () =>
      unwrap<{ id: string; display_name_ar: string }[]>(
        supabase
          .from('profiles')
          .select('id,display_name_ar')
          .order('display_name_ar'),
      ),
    [],
  );
  const build = () => {
    let r = supabase
      .from('activity_log')
      .select('*', { count: 'exact' })
      .order('id', { ascending: false });
    if (actor) r = r.eq('actor_id', actor);
    if (entity.trim())
      r = r.ilike('entity', `%${entity.trim().replace(/[%_]/g, '')}%`);
    if (from) r = r.gte('created_at', cairoDayStart(from));
    if (to) r = r.lt('created_at', cairoDayStart(nextDay(to)));
    return r;
  };
  const q = useQuery(async () => {
    const res = await build().range(page * PAGE, page * PAGE + PAGE - 1);
    if (res.error) throw res.error;
    return { rows: res.data as unknown as Log[], total: res.count ?? 0 };
  }, [actor, entity, from, to, page]);

  const reset = () => {
    setActor('');
    setEntity('');
    setFrom('');
    setTo('');
    setPage(0);
  };
  return (
    <>
      <PageHeader
        title="سجل النشاط"
        subtitle="مين عمل إيه ومتى. السجل للقراءة فقط."
        actions={
          <ExportButton
            title="سجل النشاط"
            build={build}
            columns={[
              { key: 'created_at', header: 'الوقت', type: 'datetime' },
              { key: 'actor_name', header: 'المستخدم' },
              { key: 'action', header: 'العملية' },
              { key: 'entity', header: 'النوع' },
              { key: 'reason', header: 'السبب' },
            ]}
          />
        }
      />
      <FilterBar onReset={reset}>
        <Select
          label="المستخدم"
          value={actor}
          onChange={(v) => {
            setActor(v);
            setPage(0);
          }}
          placeholder="الكل"
          options={(users.data ?? []).map((u) => ({
            value: u.id,
            label: u.display_name_ar,
          }))}
        />
        <TextInput
          label="النوع (اسم الجدول)"
          value={entity}
          onChange={(v) => {
            setEntity(v);
            setPage(0);
          }}
          ltr
        />
        <DateField
          label="من تاريخ"
          value={from}
          onChange={(v) => {
            setFrom(v);
            setPage(0);
          }}
        />
        <DateField
          label="إلى تاريخ"
          value={to}
          onChange={(v) => {
            setTo(v);
            setPage(0);
          }}
        />
      </FilterBar>
      <DataTable
        columns={[
          {
            key: 't',
            header: 'الوقت',
            render: (r) => (
              <span className="ltr">{formatDateTime(r.created_at)}</span>
            ),
          },
          {
            key: 'u',
            header: 'المستخدم',
            render: (r) => r.actor_name ?? 'النظام',
          },
          {
            key: 'a',
            header: 'العملية',
            render: (r) => ACTION_AR[r.action] ?? r.action,
          },
          { key: 'e', header: 'النوع', render: (r) => entityLabel(r.entity) },
          { key: 'r', header: 'السبب', render: (r) => r.reason ?? '' },
          {
            key: 'd',
            header: '',
            render: (r) => (
              <Button variant="secondary" onClick={() => setOpen(r)}>
                التفاصيل
              </Button>
            ),
          },
        ]}
        rows={q.data?.rows ?? []}
        rowKey={(r) => String(r.id)}
        loading={q.loading}
        error={q.error}
        onRetry={q.reload}
        emptyTitle="مفيش نشاط مطابق"
        emptyHint="جرّب تغيّر الفلاتر."
        page={page}
        pageSize={PAGE}
        total={q.data?.total ?? 0}
        onPageChange={setPage}
      />
      <Dialog
        open={open !== null}
        onClose={() => setOpen(null)}
        title="تفاصيل العملية"
        footer={<Button onClick={() => setOpen(null)}>إغلاق</Button>}
      >
        {open && (
          <>
            <p className="mb-1 text-sm">
              {ACTION_AR[open.action] ?? open.action} -{' '}
              {entityLabel(open.entity)} - {open.actor_name ?? 'النظام'}
            </p>
            <p className="mb-3 text-xs text-muted ltr">
              {formatDateTime(open.created_at)}
            </p>
            {open.reason && (
              <p className="mb-3 rounded-ctl bg-warn-soft p-2 text-sm">
                السبب: {open.reason}
              </p>
            )}
            <ChangesView changes={open.changes} />
          </>
        )}
      </Dialog>
    </>
  );
}

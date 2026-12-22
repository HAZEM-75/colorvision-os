import { useState } from 'react';
import { useNavigate } from 'react-router';
import { supabase } from '../../lib/supabase';
import { formatDate } from '../../lib/dates';
import { useQuery } from '../../lib/useQuery';
import { DataTable } from '../../components/DataTable';
import { FilterBar } from '../../components/FilterBar';
import { Select } from '../../components/Field';
import { StatusBadge } from '../../components/StatusBadge';
import { ExportButton } from '../exports/ExportButton';
import { useLookups } from './lookups';
import {
  KIND_LABEL,
  STATE_LABEL,
  STATE_OPTIONS,
  STATE_TONE,
  warningLabel,
  type WorkItemRow,
} from './labels';

const PAGE_SIZE = 25;

/** Filterable list over work_items_list. `kind` / `projectId` fix a filter and hide its control. */
export function WorkItemsList({
  kind,
  projectId,
}: {
  kind?: string;
  projectId?: string;
}) {
  const nav = useNavigate();
  const { users } = useLookups();
  const [project, setProject] = useState('');
  const [state, setState] = useState('');
  const [assignee, setAssignee] = useState('');
  const [overdue, setOverdue] = useState(false);
  const [page, setPage] = useState(0);
  const set = (fn: () => void) => {
    fn();
    setPage(0);
  };

  const projects = useQuery(async () => {
    if (projectId) return [];
    const { data } = await supabase
      .from('projects_list')
      .select('id,project_number,title')
      .eq('lifecycle', 'active')
      .order('created_at', { ascending: false });
    return data ?? [];
  }, [projectId]);

  const build = () => {
    let q = supabase
      .from('work_items_list')
      .select('*', { count: 'exact' })
      .order('is_overdue', { ascending: false })
      .order('due_date', { ascending: true });
    if (kind) q = q.eq('kind', kind);
    const p = projectId ?? project;
    if (p) q = q.eq('project_id', p);
    if (state) q = q.eq('state', state);
    if (assignee) q = q.eq('assignee_id', assignee);
    if (overdue) q = q.eq('is_overdue', true);
    return q;
  };
  const res = useQuery(async () => {
    const { data, count, error } = await build().range(
      page * PAGE_SIZE,
      page * PAGE_SIZE + PAGE_SIZE - 1,
    );
    if (error) throw error;
    return {
      rows: (data ?? []) as unknown as WorkItemRow[],
      count: count ?? 0,
    };
  }, [kind, projectId, project, state, assignee, overdue, page]);

  const filtered = !!(project || state || assignee || overdue);

  return (
    <>
      <FilterBar
        onReset={() => {
          setProject('');
          setState('');
          setAssignee('');
          setOverdue(false);
          setPage(0);
        }}
      >
        {!projectId && (
          <Select
            label="المشروع"
            value={project}
            placeholder="كل المشاريع"
            onChange={(v) => set(() => setProject(v))}
            options={(projects.data ?? []).map((p) => ({
              value: p.id as string,
              label: `${p.project_number} · ${p.title}`,
            }))}
          />
        )}
        <Select
          label="الحالة"
          value={state}
          placeholder="الكل"
          onChange={(v) => set(() => setState(v))}
          options={STATE_OPTIONS}
        />
        <Select
          label="المسؤول"
          value={assignee}
          placeholder="الكل"
          onChange={(v) => set(() => setAssignee(v))}
          options={users}
        />
        <Select
          label="التأخير"
          value={overdue ? 'yes' : ''}
          onChange={(v) => set(() => setOverdue(v === 'yes'))}
          options={[
            { value: '', label: 'الكل' },
            { value: 'yes', label: 'المتأخر بس' },
          ]}
        />
      </FilterBar>
      <div className="mb-2 flex justify-end">
        <ExportButton
          title="أوامر الشغل"
          build={build}
          columns={[
            { key: 'title', header: 'العنوان' },
            { key: 'kind', header: 'النوع' },
            { key: 'project_number', header: 'رقم المشروع' },
            { key: 'project_title', header: 'المشروع' },
            { key: 'client_name', header: 'العميل' },
            { key: 'state', header: 'الحالة' },
            { key: 'assignee_name', header: 'المسؤول' },
            { key: 'quantity', header: 'الكمية', type: 'number' },
            { key: 'due_date', header: 'الموعد', type: 'date' },
          ]}
          map={(r) => ({
            ...r,
            kind: KIND_LABEL[String(r.kind)] ?? r.kind,
            state: STATE_LABEL[String(r.state)] ?? r.state,
          })}
        />
      </div>
      <DataTable
        columns={[
          {
            key: 't',
            header: 'العنوان',
            render: (r) => (
              <span>
                <span className="font-semibold">{r.title}</span>
                {!kind && (
                  <span className="text-muted"> · {KIND_LABEL[r.kind]}</span>
                )}
              </span>
            ),
          },
          {
            key: 'p',
            header: 'المشروع',
            render: (r) =>
              r.project_number
                ? `${r.project_number} · ${r.client_name ?? ''}`
                : '—',
          },
          {
            key: 's',
            header: 'الحالة',
            render: (r) => (
              <span className="flex flex-wrap gap-1">
                <StatusBadge tone={STATE_TONE[r.state] ?? 'neutral'}>
                  {STATE_LABEL[r.state] ?? r.state}
                </StatusBadge>
                {(r.site_warnings?.length ?? 0) > 0 && (
                  <StatusBadge tone="warn">
                    {r.site_warnings!.map(warningLabel).join('، ')}
                  </StatusBadge>
                )}
              </span>
            ),
          },
          {
            key: 'a',
            header: 'المسؤول',
            render: (r) => r.assignee_name ?? '—',
          },
          {
            key: 'd',
            header: 'الموعد',
            render: (r) => (
              <span className="flex flex-wrap items-center gap-2">
                {r.due_date ? formatDate(r.due_date) : '—'}
                {r.is_overdue && <StatusBadge tone="danger">متأخر</StatusBadge>}
              </span>
            ),
          },
        ]}
        rows={res.data?.rows ?? []}
        rowKey={(r) => r.id}
        loading={res.loading}
        error={res.error}
        onRetry={res.reload}
        emptyTitle={filtered ? 'مفيش أوامر شغل مطابقة' : 'لسه مفيش أوامر شغل'}
        emptyHint={
          filtered
            ? 'غيّر الفلتر.'
            : 'اعمل أمر شغل من صفحة المشروع، أو من زرار «أمر شغل جديد».'
        }
        page={page}
        pageSize={PAGE_SIZE}
        total={res.data?.count ?? 0}
        onPageChange={setPage}
        onRowClick={(r) => nav(`/work-items/${r.id}`)}
      />
    </>
  );
}

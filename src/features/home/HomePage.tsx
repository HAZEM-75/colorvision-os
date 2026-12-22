import { Link } from 'react-router';
import { supabase } from '../../lib/supabase';
import { formatDate } from '../../lib/dates';
import { useAuth } from '../../lib/auth';
import { useQuery } from '../../lib/useQuery';
import { PageHeader } from '../../components/PageHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import {
  KIND_LABEL,
  STATE_LABEL,
  STATE_TONE,
  warningLabel,
  type WorkItemRow,
} from '../work-items/labels';

/** "شغلي النهارده": my work and what waits for my review, overdue first. */
export function HomePage() {
  const { me } = useAuth();
  const res = useQuery(async () => {
    const { data, error } = await supabase
      .from('my_work_today')
      .select('*')
      .order('is_overdue', { ascending: false })
      .order('due_date', { ascending: true });
    if (error) throw error;
    return (data ?? []) as unknown as WorkItemRow[];
  }, []);

  return (
    <>
      <PageHeader
        title="شغلي النهارده"
        subtitle={me ? `أهلاً ${me.display_name_ar}` : undefined}
      />
      {res.loading ? (
        <LoadingState />
      ) : res.error ? (
        <ErrorState message={res.error} onRetry={res.reload} />
      ) : !res.data?.length ? (
        <EmptyState
          title="مفيش شغل متسجل عليك النهارده"
          hint="لما أمر شغل يتحدد عليك أو يستنى مراجعتك هيظهر هنا. تقدر تعمل أمر شغل من صفحة المشروع."
        />
      ) : (
        <ul className="space-y-2">
          {res.data.map((r) => (
            <li key={`${r.id}-${r.my_task}`}>
              <Link
                to={`/work-items/${r.id}`}
                className="block rounded-card border border-line bg-surface p-4 hover:bg-bg"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{r.title}</span>
                  <StatusBadge
                    tone={r.my_task === 'review' ? 'info' : 'neutral'}
                  >
                    {r.my_task === 'review' ? 'مراجعة' : 'شغل'}
                  </StatusBadge>
                  <StatusBadge tone={STATE_TONE[r.state] ?? 'neutral'}>
                    {STATE_LABEL[r.state] ?? r.state}
                  </StatusBadge>
                  {r.is_overdue && (
                    <StatusBadge tone="danger">متأخر</StatusBadge>
                  )}
                  {(r.site_warnings ?? []).map((w) => (
                    <StatusBadge key={w} tone="warn">
                      {warningLabel(w)}
                    </StatusBadge>
                  ))}
                </div>
                <p className="mt-1 text-sm text-muted">
                  {KIND_LABEL[r.kind]}
                  {r.project_number
                    ? ` · ${r.project_number} · ${r.client_name ?? ''}`
                    : ''}
                  {r.due_date ? ` · الموعد ${formatDate(r.due_date)}` : ''}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

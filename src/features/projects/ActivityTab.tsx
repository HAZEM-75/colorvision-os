import { supabase } from '../../lib/supabase';
import { unwrap } from '../../lib/rpc';
import { formatDateTime } from '../../lib/dates';
import { useQuery } from '../../lib/useQuery';
import { LoadingState, ErrorState } from '../../components/States';
import { StatusBadge } from '../../components/StatusBadge';
import { EVENT_LABEL, LIFECYCLE_LABEL } from './labels';

type Ev = {
  id: number;
  event: string;
  from_state: string | null;
  to_state: string | null;
  note: string | null;
  actor_id: string | null;
  created_at: string;
};

export function ActivityTab({ projectId }: { projectId: string }) {
  const res = useQuery(async () => {
    const events = await unwrap<Ev[]>(
      supabase
        .from('project_activity')
        .select('*')
        .eq('project_id', projectId)
        .order('id', { ascending: false }),
    );
    const people = await unwrap<{ id: string; display_name_ar: string }[]>(
      supabase.from('profiles').select('id,display_name_ar'),
    );
    return {
      events,
      names: new Map(people.map((x) => [x.id, x.display_name_ar])),
    };
  }, [projectId]);
  if (res.loading) return <LoadingState />;
  if (res.error || !res.data)
    return <ErrorState message={res.error ?? ''} onRetry={res.reload} />;
  const { events, names } = res.data;
  if (!events.length)
    return <p className="text-sm text-muted">مفيش نشاط لسه.</p>;
  const st = (s: string | null) => (s ? (LIFECYCLE_LABEL[s] ?? s) : '');
  return (
    <ol className="space-y-2">
      {events.map((e) => (
        <li
          key={e.id}
          className="rounded-card border border-line bg-surface p-3 text-sm"
        >
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone="info">
              {EVENT_LABEL[e.event] ?? e.event}
            </StatusBadge>
            {e.event === 'lifecycle_changed' && (
              <span>
                {st(e.from_state)} ← {st(e.to_state)}
              </span>
            )}
            <span className="text-muted">
              {e.actor_id ? (names.get(e.actor_id) ?? '') : ''} ·{' '}
              {formatDateTime(e.created_at)}
            </span>
          </div>
          {e.note && <p className="mt-1 break-words">{e.note}</p>}
        </li>
      ))}
    </ol>
  );
}

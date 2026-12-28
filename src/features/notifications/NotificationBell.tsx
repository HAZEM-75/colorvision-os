/** Bell in the top bar: refreshes my notifications when the app opens and each time the list is opened. */
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import { useToast } from '../../components/Toast';
import { formatDate, todayCairo } from '../../lib/dates';
import { errorMessage } from '../../lib/errors';
import { rpc, unwrap } from '../../lib/rpc';
import { supabase } from '../../lib/supabase';
import { useQuery } from '../../lib/useQuery';

type Note = {
  id: string;
  entity_type: string;
  entity_id: string;
  title: string;
  body: string | null;
  day: string;
  read_at: string | null;
};

function pathOf(n: Note): string {
  if (n.entity_type === 'work_item') return `/work-items/${n.entity_id}`;
  if (n.entity_type === 'project') return `/projects/${n.entity_id}`;
  return n.entity_type === 'cheque_in' ? '/collections' : '/cheques-out';
}

export function NotificationBell() {
  const nav = useNavigate();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const res = useQuery(async () => {
    await rpc('refresh_my_notifications');
    const [rows, unread] = await Promise.all([
      unwrap(
        supabase
          .from('notifications')
          .select('id,entity_type,entity_id,title,body,day,read_at')
          .order('day', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(100),
      ),
      supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .is('read_at', null),
    ]);
    if (unread.error) throw unread.error;
    return { rows: rows as Note[], unread: unread.count ?? 0 };
  }, []);
  const unread = res.data?.unread ?? 0;
  const rows = res.data?.rows ?? [];
  const days = [...new Set(rows.map((n) => n.day))];

  const mark = async (name: string, args?: Record<string, unknown>) => {
    try {
      await rpc(name, args);
      res.reload();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <>
      <Button
        variant="secondary"
        className="relative px-3"
        aria-label={unread ? `التنبيهات، ${unread} جديد` : 'التنبيهات'}
        onClick={() => {
          setOpen(true);
          res.reload();
        }}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7" />
          <path d="M10 20a2 2 0 0 0 4 0" />
        </svg>
        {unread > 0 && (
          <span className="rounded-full bg-danger px-1.5 text-xs font-bold text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="التنبيهات"
        footer={
          <>
            {unread > 0 && (
              <Button
                variant="secondary"
                onClick={() => void mark('mark_all_read')}
              >
                علّم الكل كمقروء
              </Button>
            )}
            <Button variant="secondary" onClick={() => setOpen(false)}>
              إغلاق
            </Button>
          </>
        }
      >
        {res.error ? (
          <ErrorState message={res.error} onRetry={res.reload} />
        ) : !res.data ? (
          <LoadingState />
        ) : rows.length === 0 ? (
          <EmptyState
            title="مفيش تنبيهات"
            hint="لما حاجة تستنى منك خطوة هتظهر هنا."
          />
        ) : (
          days.map((d) => (
            <section key={d} className="mb-4">
              <h3 className="mb-1 text-sm font-bold text-muted">
                {d === todayCairo() ? 'النهارده' : formatDate(d)}
              </h3>
              <ul className="divide-y divide-line rounded-card border border-line">
                {rows
                  .filter((n) => n.day === d)
                  .map((n) => (
                    <li key={n.id} className="flex items-start gap-2 p-2">
                      <button
                        type="button"
                        className="min-w-0 flex-1 rounded-ctl p-1 text-start hover:bg-bg"
                        onClick={() => {
                          if (!n.read_at)
                            void mark('mark_notification_read', { p_id: n.id });
                          setOpen(false);
                          nav(pathOf(n));
                        }}
                      >
                        <span
                          className={`block text-sm ${n.read_at ? 'text-muted' : 'font-bold'}`}
                        >
                          {n.title}
                        </span>
                        {n.body && (
                          <span className="block text-xs text-muted">
                            {n.body}
                          </span>
                        )}
                      </button>
                      {!n.read_at && (
                        <Button
                          variant="ghost"
                          className="px-2"
                          aria-label={`علّم كمقروء: ${n.title}`}
                          onClick={() =>
                            void mark('mark_notification_read', { p_id: n.id })
                          }
                        >
                          قريته
                        </Button>
                      )}
                    </li>
                  ))}
              </ul>
            </section>
          ))
        )}
      </Dialog>
    </>
  );
}

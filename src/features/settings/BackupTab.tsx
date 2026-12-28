/** Last backup, read only. The backup itself runs outside the app: docs/DEPLOY.md */
import { rpc } from '../../lib/rpc';
import { formatDateTime } from '../../lib/dates';
import { useQuery } from '../../lib/useQuery';
import { ErrorState, LoadingState } from '../../components/States';

type LastBackup = {
  finished_at: string | null;
  size_bytes: number | null;
  is_stale: boolean;
  last_run_ok: boolean | null;
  last_run_at: string | null;
};

export function BackupTab() {
  const q = useQuery(() => rpc<LastBackup[]>('last_backup'), []);
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;
  const last = q.data?.[0];
  if (!last) return <LoadingState />;
  return (
    <section className="max-w-lg rounded-card border border-line bg-surface p-4">
      <h2 className="mb-2 font-bold">آخر نسخة احتياطية</h2>
      {last.finished_at ? (
        <p>
          {formatDateTime(last.finished_at)}{' '}
          <span className="text-sm text-muted">
            ({(last.size_bytes! / 1048576).toFixed(1)} ميجا)
          </span>
        </p>
      ) : (
        <p>مفيش نسخة احتياطية ناجحة لسه</p>
      )}
      {last.is_stale && (
        <p
          role="alert"
          className="mt-3 rounded-ctl border border-danger/30 bg-danger-soft p-3 text-sm font-semibold text-danger"
        >
          {last.finished_at
            ? 'آخر نسخة احتياطية عدّى عليها أكتر من يومين. اعمل نسخة جديدة دلوقتي.'
            : 'بياناتك مالهاش نسخة احتياطية. اعمل أول نسخة دلوقتي.'}
        </p>
      )}
      {last.last_run_ok === false && (
        <p className="mt-3 text-sm font-semibold text-danger">
          آخر محاولة ({formatDateTime(last.last_run_at)}) ما نجحتش.
        </p>
      )}
    </section>
  );
}

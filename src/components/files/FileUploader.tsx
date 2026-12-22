import { useEffect, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { unwrap } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { useQuery } from '../../lib/useQuery';
import { uploadFile, uploadQueue } from './uploadQueue';

type Usage = {
  used_percent: number | string;
  level: 'ok' | 'warning' | 'stopped';
};

/** Warns from 70% of the storage limit; from 90% uploads are stopped. */
export function UsageBanner({ usage }: { usage: Usage | null }) {
  if (!usage || usage.level === 'ok') return null;
  const stopped = usage.level === 'stopped';
  return (
    <p
      role={stopped ? 'alert' : 'status'}
      className={`mb-2 rounded-ctl p-2 text-sm font-semibold ${stopped ? 'bg-danger-soft text-danger' : 'bg-warn-soft text-warn'}`}
    >
      {stopped
        ? `مساحة الملفات امتلت (${usage.used_percent}%). رفع الملفات اتوقف لحد ما تتفضى مساحة.`
        : `مساحة الملفات وصلت ${usage.used_percent}%. قرّب تمتلي.`}
    </p>
  );
}

const STATUS_AR = {
  pending: 'في الانتظار',
  uploading: 'جاري الرفع',
  confirmed: 'تم الرفع',
  failed: 'فشل الرفع',
} as const;

type Local = { queueId: string; name: string };

/**
 * Camera/gallery (photos) or any file picker. Each file is compressed, hashed, queued and shown with its status.
 * `onFile` gets the new file id as soon as the ticket exists (the upload may still be running).
 */
export function FileUploader({
  kind,
  accept = 'image/*',
  capture = false,
  multiple = false,
  label = 'إضافة صورة',
  disabled,
  onFile,
}: {
  kind: 'photo' | 'proof' | 'preview' | 'logo' | 'document';
  accept?: string;
  capture?: boolean;
  multiple?: boolean;
  label?: string;
  disabled?: boolean;
  onFile?: (fileId: string) => void | Promise<void>;
}) {
  const usage = useQuery(
    () => unwrap<Usage>(supabase.from('files_usage').select('*').single()),
    [],
  );
  const input = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Local[]>([]);
  const [status, setStatus] = useState<Record<string, keyof typeof STATUS_AR>>(
    {},
  );
  const [err, setErr] = useState('');
  const pending = items.some((i) => status[i.queueId] !== 'confirmed');

  useEffect(() => {
    if (!pending) return;
    const t = setInterval(async () => {
      const all = await uploadQueue.list();
      setStatus(Object.fromEntries(all.map((q) => [q.id, q.status])));
    }, 2000);
    return () => clearInterval(t);
  }, [pending]);

  const stopped = usage.data?.level === 'stopped';
  const pick = async (files: FileList | null) => {
    setErr('');
    for (const f of Array.from(files ?? [])) {
      try {
        const r = await uploadFile(f, kind);
        setItems((o) => [...o, { queueId: r.queueId, name: r.name }]);
        setStatus((o) => ({ ...o, [r.queueId]: 'pending' }));
        await onFile?.(r.fileId);
      } catch (e) {
        setErr(errorMessage(e));
      }
    }
    if (input.current) input.current.value = '';
    usage.reload();
  };

  return (
    <div className="mb-3">
      <UsageBanner usage={usage.data ?? null} />
      <input
        ref={input}
        type="file"
        accept={accept}
        capture={capture ? 'environment' : undefined}
        multiple={multiple}
        hidden
        onChange={(e) => void pick(e.target.files)}
      />
      <button
        type="button"
        disabled={disabled || stopped}
        onClick={() => input.current?.click()}
        className="min-h-11 rounded-ctl border border-line bg-surface px-4 text-sm font-semibold disabled:opacity-50"
      >
        {label}
      </button>
      {err && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {err}
        </p>
      )}
      <ul className="mt-2 space-y-1 text-sm">
        {items.map((i) => {
          const s = status[i.queueId] ?? 'pending';
          return (
            <li key={i.queueId} className="flex items-center gap-2">
              <span className="truncate" dir="ltr">
                {i.name}
              </span>
              <span className={s === 'failed' ? 'text-danger' : 'text-muted'}>
                {STATUS_AR[s]}
              </span>
              {s === 'failed' && (
                <button
                  type="button"
                  className="font-semibold text-brand"
                  onClick={() =>
                    void uploadQueue
                      .retry(i.queueId)
                      .then(() => uploadQueue.run())
                  }
                >
                  إعادة المحاولة
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Camera or gallery on a phone. */
export const PhotoPicker = (
  p: Omit<Parameters<typeof FileUploader>[0], 'kind'>,
) => <FileUploader kind="photo" capture {...p} />;

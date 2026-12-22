/** Quality control of one work item. Contract: docs/contracts/work-qc.md. Every rule is enforced by the database. */
import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { unwrap } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { useQuery } from '../../lib/useQuery';
import { useAuth } from '../../lib/auth';
import { formatDateTime } from '../../lib/dates';
import { Button } from '../../components/Button';
import { StatusBadge } from '../../components/StatusBadge';
import { Select, TextArea } from '../../components/Field';
import { ErrorState, LoadingState } from '../../components/States';
import { FileImage } from '../../components/files/FileImage';
import { PhotoPicker } from '../../components/files/FileUploader';

type Item = {
  id: string;
  kind: string;
  state: string;
  requires_qc: boolean;
  required_photos: number | null;
  reviewer_id: string | null;
  photo_labels: string[];
};
type Cycle = {
  id: string;
  cycle_no: number;
  state: 'open' | 'approved' | 'rejected' | 'voided';
  submitted_at: string | null;
  reviewer_id: string | null;
  decided_at: string | null;
  reason: string | null;
  void_reason: string | null;
};
type Photo = {
  id: string;
  cycle_id: string;
  file_id: string;
  file_state: string;
  thumbnail_file_id: string | null;
  label: string | null;
  is_reused_from_other_item: boolean;
  reused_from_title: string | null;
};
type Person = { id: string; display_name_ar: string };

const CYCLE_AR = {
  open: 'مفتوحة',
  approved: 'معتمدة',
  rejected: 'مرفوضة',
  voided: 'ملغاة',
} as const;
const TONE = {
  open: 'info',
  approved: 'ok',
  rejected: 'danger',
  voided: 'warn',
} as const;
const VOID_AR: Record<string, string> = {
  spec_changed: 'اتغيرت المواصفات',
  quantity_changed: 'اتغيرت الكمية',
  artwork_changed: 'اتغير التصميم',
  photos_changed: 'اتغيرت الصور',
  cancelled: 'الشغل اتلغى',
};
/** Hints of the database message (the raw text is never shown). */
const HINTS: [RegExp, string][] = [
  [/not_enough_photos/, 'عدد الصور ناقص'],
  [/photos_not_confirmed/, 'في صور لسه مارفعتش، استنى لحد ما تخلص'],
  [/duplicate_photo/, 'الصورة دي اتضافت قبل كده'],
  [/photo_already_rejected/, 'الصورة دي اترفضت قبل كده، صوّر صورة جديدة'],
  [/reviewer_required/, 'اختار المراجع الأول'],
  [/reviewer_conflict/, 'المراجع مينفعش يكون هو اللي نفّذ الشغل'],
  [
    /reviewer_not_allowed/,
    'المراجع ده مينفعش: لازم يكون مفعّل وعنده صلاحية المراجعة',
  ],
  [/not_assigned_reviewer/, 'المراجعة للمراجع المعيّن بس'],
  [/under_review/, 'الشغل تحت المراجعة دلوقتي'],
  [/photos_locked|qc_cycle_locked/, 'الصور مقفولة في الحالة دي'],
  [/storage_full/, 'مساحة الملفات امتلت'],
  [/file_not_ready/, 'الملف لسه ما خلصش رفع'],
  [/reason_required/, 'اكتب سبب الرفض'],
  [/illegal_transition/, 'الحركة دي مش مسموحة في الحالة الحالية'],
];
function qcError(e: unknown): string {
  const raw = (e as { message?: string })?.message ?? '';
  const n = raw.match(/not_enough_photos\D*(\d+)\s*of\s*(\d+)/);
  if (n) return `عدد الصور ناقص (${n[1]} من ${n[2]})`;
  return HINTS.find(([re]) => re.test(raw))?.[1] ?? errorMessage(e);
}
async function call(name: string, args: Record<string, unknown>) {
  const { error } = await supabase.rpc(name as never, args as never);
  if (error) throw error;
}

function Grid({
  photos,
  onRemove,
}: {
  photos: Photo[];
  onRemove?: (id: string) => void;
}) {
  if (!photos.length) return <p className="text-sm text-muted">مفيش صور</p>;
  return (
    <ul className="grid grid-cols-3 gap-2">
      {photos.map((p) => (
        <li key={p.id} className="text-xs">
          <FileImage
            fileId={p.file_id}
            thumbId={p.thumbnail_file_id}
            alt={p.label ?? 'صورة'}
          />
          <p className="mt-1">{p.label ?? ''}</p>
          {p.file_state !== 'confirmed' && (
            <p className="text-warn">جاري الرفع</p>
          )}
          {p.is_reused_from_other_item && (
            <p role="alert" className="font-semibold text-warn">
              صورة مستخدمة قبل كده في: {p.reused_from_title}
            </p>
          )}
          {onRemove && (
            <button
              type="button"
              className="text-danger"
              onClick={() => onRemove(p.id)}
            >
              حذف
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

export function QcPanel({
  workItemId,
  onChanged,
}: {
  workItemId: string;
  /** The work item state moved (submitted, reviewed, approval voided). */
  onChanged: () => void;
}) {
  const { me, can } = useAuth();
  const q = useQuery(async () => {
    const [item, cycles, photos, people] = await Promise.all([
      unwrap<Item>(
        supabase
          .from('work_items_list')
          .select('id,kind,state,requires_qc,required_photos,reviewer_id')
          .eq('id', workItemId)
          .single(),
      ),
      unwrap<Cycle[]>(
        supabase
          .from('qc_cycles')
          .select(
            'id,cycle_no,state,submitted_at,reviewer_id,decided_at,reason,void_reason',
          )
          .eq('work_item_id', workItemId)
          .order('cycle_no', { ascending: false }),
      ),
      unwrap<Photo[]>(
        supabase
          .from('qc_photos_list')
          .select(
            'id,cycle_id,file_id,file_state,thumbnail_file_id,label,is_reused_from_other_item,reused_from_title',
          )
          .eq('work_item_id', workItemId)
          .order('created_at'),
      ),
      unwrap<Person[]>(
        supabase
          .from('profiles')
          .select('id,display_name_ar')
          .eq('is_active', true),
      ),
    ]);
    const labels = await unwrap<{ photo_labels: string[] }>(
      supabase
        .from('work_items')
        .select('photo_labels')
        .eq('id', workItemId)
        .single(),
    );
    return {
      item: { ...item, photo_labels: labels.photo_labels ?? [] },
      cycles,
      photos,
      people,
    };
  }, [workItemId]);

  const [label, setLabel] = useState('');
  const [reviewer, setReviewer] = useState('');
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  // Uploads finish in the background: refresh until every photo of the open round is confirmed.
  const openCycle = q.data?.cycles.find((c) => c.state === 'open');
  const uploading = !!q.data?.photos.some(
    (p) => p.cycle_id === openCycle?.id && p.file_state !== 'confirmed',
  );
  const reload = q.reload;
  useEffect(() => {
    if (!uploading) return;
    const t = setInterval(reload, 3000);
    return () => clearInterval(t);
  }, [uploading, reload]);

  // Keep the panel mounted while refreshing, so the photo picker keeps its list and status.
  if (q.loading && !q.data) return <LoadingState />;
  if (q.error || !q.data)
    return (
      <ErrorState message={q.error ?? 'تعذر التحميل'} onRetry={q.reload} />
    );
  const { item, cycles, photos, people } = q.data;
  if (!item.requires_qc)
    return <p className="text-sm text-muted">الشغل ده مفيهوش مراجعة جودة.</p>;

  const required = item.required_photos ?? 0;
  const latest = cycles[0];
  const current = latest && latest.state === 'open' ? latest : null;
  const past = cycles.filter((c) => c.id !== current?.id);
  const curPhotos = photos.filter((p) => p.cycle_id === current?.id);
  const waiting = !!current?.submitted_at;
  const allConfirmed = curPhotos.every((p) => p.file_state === 'confirmed');
  const canSubmit =
    !waiting &&
    curPhotos.length >= required &&
    allConfirmed &&
    ['in_progress', 'rework'].includes(item.state);
  const chosen = reviewer || item.reviewer_id || '';
  const voided = latest?.state === 'voided' ? latest : null;

  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr('');
    try {
      await fn();
      q.reload();
      onChanged();
    } catch (e) {
      setErr(qcError(e));
    } finally {
      setBusy(false);
    }
  };
  const addPhoto = async (fileId: string) => {
    if (
      item.state === 'approved' &&
      !window.confirm('إضافة صورة هتلغي الاعتماد الحالي. تكمّل؟')
    )
      return;
    await call('add_qc_photo', {
      p_work_item_id: workItemId,
      p_file_id: fileId,
      p_label: label || null,
    });
    q.reload();
    if (item.state === 'approved') onChanged();
  };
  const review = (decision: 'approve' | 'reject') =>
    act(async () => {
      await call('review_qc', {
        p_cycle_id: current!.id,
        p_decision: decision,
        p_reason: reason || null,
      });
      setReason('');
    });

  return (
    <section aria-label="مراجعة الجودة" className="space-y-3">
      <p className="text-sm">
        الصور المطلوبة: <b>{required}</b>
        {current && !waiting && <> — الحالي: {curPhotos.length}</>}
      </p>
      {voided && (
        <p
          role="status"
          className="rounded-ctl bg-warn-soft p-2 text-sm font-semibold text-warn"
        >
          الاعتماد اتلغى: {VOID_AR[voided.void_reason ?? ''] ?? ''}. محتاج
          مراجعة جديدة.
        </p>
      )}
      {err && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {err}
        </p>
      )}

      <h3 className="font-bold">
        الجولة الحالية{' '}
        {current && (
          <StatusBadge tone="info">
            {waiting ? 'مستنية المراجعة' : 'بتجميع الصور'}
          </StatusBadge>
        )}
      </h3>
      <Grid
        photos={curPhotos}
        onRemove={
          waiting
            ? undefined
            : (id) =>
                void act(() => call('remove_qc_photo', { p_photo_id: id }))
        }
      />
      {!waiting &&
        ['in_progress', 'rework', 'approved'].includes(item.state) && (
          <>
            {item.photo_labels.length > 0 && (
              <Select
                label="تسمية الصورة"
                value={label}
                onChange={setLabel}
                placeholder="بدون تسمية"
                options={item.photo_labels.map((l) => ({ value: l, label: l }))}
              />
            )}
            <PhotoPicker
              label="تصوير / اختيار صورة"
              multiple
              disabled={busy}
              onFile={addPhoto}
            />
          </>
        )}

      <Select
        label="المراجع"
        value={chosen}
        onChange={setReviewer}
        placeholder="اختار المراجع"
        options={people.map((p) => ({ value: p.id, label: p.display_name_ar }))}
      />
      {chosen && chosen !== item.reviewer_id && (
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() =>
            void act(() =>
              call('assign_reviewer', {
                p_work_item_id: workItemId,
                p_reviewer_id: chosen,
              }),
            )
          }
        >
          تعيين المراجع
        </Button>
      )}
      {!waiting && (
        <Button
          disabled={busy || !canSubmit}
          onClick={() =>
            void act(() =>
              call('submit_for_review', {
                p_work_item_id: workItemId,
                p_reviewer_id: chosen || null,
              }),
            )
          }
        >
          ابعت للمراجعة
        </Button>
      )}
      {!waiting && !canSubmit && (
        <p className="text-sm text-muted">
          لازم كل الصور تخلص رفع والعدد يكمل ({curPhotos.length} من {required}).
        </p>
      )}

      {waiting &&
        current &&
        (can('qc.review') || me?.id === current.reviewer_id) && (
          <div className="space-y-2 rounded-ctl border border-line p-3">
            <TextArea
              label="سبب الرفض (لازم لو هترفض)"
              value={reason}
              onChange={setReason}
            />
            <div className="flex gap-2">
              <Button disabled={busy} onClick={() => void review('approve')}>
                اعتماد
              </Button>
              <Button
                variant="danger"
                disabled={busy}
                onClick={() => void review('reject')}
              >
                رفض
              </Button>
            </div>
          </div>
        )}

      {past.length > 0 && <h3 className="font-bold">الجولات السابقة</h3>}
      {past.map((c) => (
        <details key={c.id} className="rounded-ctl border border-line p-2">
          <summary className="cursor-pointer text-sm font-semibold">
            جولة {c.cycle_no}{' '}
            <StatusBadge tone={TONE[c.state]}>{CYCLE_AR[c.state]}</StatusBadge>{' '}
            {c.decided_at && formatDateTime(c.decided_at)}
          </summary>
          {c.reason && <p className="my-1 text-sm">السبب: {c.reason}</p>}
          {c.void_reason && (
            <p className="my-1 text-sm">
              سبب الإلغاء: {VOID_AR[c.void_reason]}
            </p>
          )}
          <Grid photos={photos.filter((p) => p.cycle_id === c.id)} />
        </details>
      ))}
    </section>
  );
}

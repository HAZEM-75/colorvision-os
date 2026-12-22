import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { rpc } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { formatDateTime } from '../../lib/dates';
import { useQuery } from '../../lib/useQuery';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { Select, TextArea, TextInput } from '../../components/Field';
import { StatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../components/Toast';
import type { WorkItem } from './WorkItemPage';
import type { WorkItemRow } from './labels';

const FIELDS: [string, string][] = [
  ['dimensions', 'المقاسات'],
  ['material', 'الخامة'],
  ['finishing', 'التشطيب'],
  ['sides', 'الوجوه'],
  ['colours', 'الألوان'],
];
type DV = {
  id: string;
  version_no: number;
  work_items: { title: string };
};

/** Pre-flight: specification, quantity and approved artwork (or a reason for none), then confirmation. */
export function PreflightPanel({
  row,
  item,
  onChanged,
}: {
  row: WorkItemRow;
  item: WorkItem;
  onChanged: () => void;
}) {
  const toast = useToast();
  const spec = (item.spec ?? {}) as Record<string, string>;
  const [f, setF] = useState<Record<string, string>>(
    Object.fromEntries(FIELDS.map(([k]) => [k, spec[k] ?? ''])),
  );
  const [qty, setQty] = useState(
    item.quantity != null ? String(item.quantity) : '',
  );
  const [art, setArt] = useState(item.artwork_version_id ?? '');
  const [noArt, setNoArt] = useState(
    !item.artwork_version_id && !!item.no_artwork_reason,
  );
  const [why, setWhy] = useState(item.no_artwork_reason ?? '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(false);

  const versions = useQuery(async () => {
    if (!row.project_id) return [];
    const { data, error } = await supabase
      .from('design_versions')
      // Two foreign keys link these tables, so the join must name one.
      .select(
        'id,version_no,work_items!design_versions_work_item_id_fkey!inner(title,project_id)',
      )
      .eq('work_items.project_id', row.project_id)
      .eq('client_answer', 'approved');
    if (error) throw error;
    return (data ?? []) as unknown as DV[];
  }, [row.project_id]);

  const confirmed = !!row.is_preflight_confirmed;
  const run = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true);
    setErr('');
    try {
      await fn();
      toast(ok, 'ok');
      onChanged();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
      setAsk(false);
    }
  };
  const save = () => {
    const q = Number(qty);
    if (!(q > 0)) return setErr('الكمية غير صحيحة');
    if (noArt ? !why.trim() : !art)
      return setErr('اختار نسخة تصميم معتمدة، أو اكتب سبب إن مفيش تصميم مطلوب');
    return run(
      () =>
        rpc('set_work_item_spec', {
          p_work_item_id: item.id,
          p_spec: Object.fromEntries(FIELDS.map(([k]) => [k, f[k]!.trim()])),
          p_quantity: q,
          p_artwork_version_id: noArt ? null : art,
          p_no_artwork_reason: noArt ? why.trim() : null,
        }),
      'اتحفظت المواصفات',
    );
  };
  // A real change clears the confirmation and voids an approval: ask first.
  const onSave = () =>
    confirmed || row.state === 'approved' ? setAsk(true) : save();

  return (
    <section className="mb-6 rounded-card border border-line bg-surface p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="font-bold">التأكيد قبل الشغل</h2>
        {confirmed ? (
          <StatusBadge tone="ok">
            اتأكد {formatDateTime(item.spec_confirmed_at)}
          </StatusBadge>
        ) : (
          <StatusBadge tone="warn">لسه متأكدش، مينفعش يبدأ الشغل</StatusBadge>
        )}
      </div>
      {FIELDS.map(([k, label]) => (
        <TextInput
          key={k}
          label={label}
          value={f[k]!}
          onChange={(v) => setF((o) => ({ ...o, [k]: v }))}
          hint={k === 'dimensions' ? 'اكتب «لا يوجد» لو مفيش' : undefined}
        />
      ))}
      <TextInput
        label="الكمية"
        value={qty}
        onChange={setQty}
        inputMode="decimal"
        ltr
      />
      <Select
        label="التصميم المعتمد"
        value={noArt ? 'none' : art}
        placeholder="اختار نسخة معتمدة"
        onChange={(v) => {
          setNoArt(v === 'none');
          setArt(v === 'none' ? '' : v);
        }}
        options={[
          ...(versions.data ?? []).map((v) => ({
            value: v.id,
            label: `${v.work_items.title} · نسخة ${v.version_no}`,
          })),
          { value: 'none', label: 'مفيش تصميم مطلوب' },
        ]}
      />
      {noArt && (
        <TextArea label="سبب عدم الحاجة لتصميم" value={why} onChange={setWhy} />
      )}
      {(err || versions.error) && (
        <p role="alert" className="mb-3 text-sm text-danger">
          {err || versions.error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" disabled={busy} onClick={onSave}>
          حفظ المواصفات
        </Button>
        {!confirmed && (
          <Button
            disabled={busy}
            onClick={() =>
              run(
                () =>
                  rpc('confirm_preflight', {
                    p_work_item_id: item.id,
                    p_expected_updated_at: item.updated_at,
                  }),
                'اتأكدت المواصفات',
              )
            }
          >
            تأكيد المواصفات
          </Button>
        )}
      </div>
      <Dialog
        open={ask}
        onClose={() => setAsk(false)}
        title="تغيير المواصفات"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAsk(false)}>
              رجوع
            </Button>
            <Button variant="danger" disabled={busy} onClick={save}>
              احفظ وألغي التأكيد
            </Button>
          </>
        }
      >
        <p className="text-sm">
          لو المواصفات اتغيرت فعلاً، التأكيد هيتلغي واعتماد الجودة (لو موجود)
          هيتبطل وهتحتاج دورة مراجعة جديدة.
        </p>
      </Dialog>
    </section>
  );
}

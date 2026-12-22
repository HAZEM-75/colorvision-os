import { useState } from 'react';
import { rpc } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { Button } from '../../components/Button';
import { DateField, TextInput } from '../../components/Field';
import { StatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../components/Toast';
import { SITE_ITEMS, warningLabel, type WorkItemRow } from './labels';
import type { WorkItem } from './WorkItemPage';

type Entry = { value?: string; expires_on?: string; not_needed?: boolean };

/** Optional site checklist. Missing or expired items warn; they never block. */
export function SitePanel({
  row,
  item,
  onChanged,
}: {
  row: WorkItemRow;
  item: WorkItem;
  onChanged: () => void;
}) {
  const toast = useToast();
  const cur = (item.site_checklist ?? {}) as Record<string, Entry>;
  const [f, setF] = useState<Record<string, Entry>>(cur);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const upd = (k: string, p: Entry) =>
    setF((o) => ({ ...o, [k]: { ...o[k], ...p } }));

  const save = async () => {
    const out: Record<string, Entry> = {};
    for (const [k] of SITE_ITEMS) {
      const e = f[k] ?? {};
      if (e.not_needed) out[k] = { not_needed: true };
      else if (e.value?.trim() || e.expires_on)
        out[k] = {
          ...(e.value?.trim() ? { value: e.value.trim() } : {}),
          ...(e.expires_on ? { expires_on: e.expires_on } : {}),
        };
    }
    setBusy(true);
    setErr('');
    try {
      await rpc('set_site_checklist', {
        p_work_item_id: item.id,
        p_checklist: out,
      });
      toast('اتحفظت قائمة الموقع', 'ok');
      onChanged();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mb-6 rounded-card border border-line bg-surface p-4">
      <h2 className="mb-1 font-bold">قائمة الموقع</h2>
      <p className="mb-3 text-xs text-muted">
        اختيارية. الناقص أو المنتهي بيظهر تحذير في «شغلي النهارده» ومش بيمنع
        الشغل.
      </p>
      {(row.site_warnings?.length ?? 0) > 0 && (
        <p className="mb-3 flex flex-wrap gap-1">
          {row.site_warnings!.map((w) => (
            <StatusBadge key={w} tone="warn">
              {warningLabel(w)}
            </StatusBadge>
          ))}
        </p>
      )}
      {SITE_ITEMS.map(([k, label]) => {
        const e = f[k] ?? {};
        return (
          <fieldset key={k} className="mb-3 rounded-ctl border border-line p-3">
            <legend className="px-1 text-sm font-semibold">{label}</legend>
            <label className="mb-2 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={!!e.not_needed}
                onChange={(ev) => upd(k, { not_needed: ev.target.checked })}
              />
              مش مطلوب
            </label>
            {!e.not_needed && (
              <>
                <TextInput
                  label="التفاصيل"
                  value={e.value ?? ''}
                  onChange={(v) => upd(k, { value: v })}
                />
                <DateField
                  label="تاريخ الانتهاء"
                  value={e.expires_on ?? ''}
                  onChange={(v) => upd(k, { expires_on: v })}
                />
              </>
            )}
          </fieldset>
        );
      })}
      {err && (
        <p role="alert" className="mb-3 text-sm text-danger">
          {err}
        </p>
      )}
      <Button disabled={busy} onClick={save}>
        حفظ القائمة
      </Button>
    </section>
  );
}

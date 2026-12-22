/** Photo counts, retention percent and tax switches. All writes go through set_setting. */
import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { rpc, unwrap } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { useQuery } from '../../lib/useQuery';
import { useToast } from '../../components/Toast';
import { Button } from '../../components/Button';
import { ErrorState, LoadingState } from '../../components/States';
import { TextInput } from '../../components/Field';

type KV = { key: string; value: unknown };

function NumberSetting({
  k,
  label,
  hint,
  initial,
  max,
  onSaved,
}: {
  k: string;
  label: string;
  hint?: string;
  initial: unknown;
  max?: number;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [v, setV] = useState(String(initial ?? ''));
  const [err, setErr] = useState('');
  const save = async () => {
    const n = Number(v);
    if (!/^\d+$/.test(v.trim()) || (max !== undefined && n > max))
      return setErr(max ? `اكتب رقم صحيح من 0 إلى ${max}` : 'اكتب رقم صحيح');
    try {
      await rpc('set_setting', { p_key: k, p_value: n });
      setErr('');
      toast('تم الحفظ');
      onSaved();
    } catch (e) {
      setErr(errorMessage(e));
    }
  };
  return (
    <div className="flex items-end gap-2">
      <div className="flex-1">
        <TextInput
          label={label}
          hint={hint}
          value={v}
          onChange={setV}
          ltr
          inputMode="numeric"
          error={err}
        />
      </div>
      <div className="mb-3">
        <Button onClick={save}>حفظ</Button>
      </div>
    </div>
  );
}

function Switch({
  k,
  label,
  value,
  onSaved,
}: {
  k: string;
  label: string;
  value: boolean;
  onSaved: () => void;
}) {
  const toast = useToast();
  const toggle = async (next: boolean) => {
    try {
      await rpc('set_setting', { p_key: k, p_value: next });
      toast('تم الحفظ');
      onSaved();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };
  return (
    <label className="flex min-h-11 items-center gap-3 opacity-60">
      <input
        type="checkbox"
        className="size-5"
        checked={value}
        onChange={(e) => void toggle(e.target.checked)}
      />
      <span className="text-sm font-semibold">{label}</span>
      <span className="text-xs text-muted">(لسه مش شغال في الحسابات)</span>
    </label>
  );
}

export function ValuesTab() {
  const q = useQuery(
    () => unwrap<KV[]>(supabase.from('app_settings').select('key,value')),
    [],
  );
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;
  if (!q.data) return <LoadingState />;
  const get = (k: string) => q.data!.find((r) => r.key === k)?.value;
  return (
    <div className="max-w-lg space-y-6">
      <section className="rounded-card border border-line bg-surface p-4">
        <h2 className="mb-2 font-bold">عدد صور فحص الجودة المطلوبة</h2>
        <NumberSetting
          k="qc.photos.execution"
          label="شغل التنفيذ"
          initial={get('qc.photos.execution')}
          onSaved={q.reload}
        />
        <NumberSetting
          k="qc.photos.printing"
          label="شغل الطباعة"
          initial={get('qc.photos.printing')}
          onSaved={q.reload}
        />
      </section>
      <section className="rounded-card border border-line bg-surface p-4">
        <h2 className="mb-2 font-bold">نسبة المحتجز</h2>
        <NumberSetting
          k="company.retention_percent"
          label="نسبة الاحتجاز %"
          max={100}
          initial={get('company.retention_percent')}
          onSaved={q.reload}
        />
      </section>
      <section className="rounded-card border border-line bg-surface p-4">
        <h2 className="mb-2 font-bold">الضرائب</h2>
        <Switch
          k="tax.vat_enabled"
          label="ضريبة القيمة المضافة"
          value={get('tax.vat_enabled') === true}
          onSaved={q.reload}
        />
        <Switch
          k="tax.withholding_enabled"
          label="الخصم من المنبع"
          value={get('tax.withholding_enabled') === true}
          onSaved={q.reload}
        />
      </section>
    </div>
  );
}

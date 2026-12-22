/** Company profile printed on quotations. set_company_profile replaces everything, so all values are sent. */
import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { rpc, unwrap } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { useQuery } from '../../lib/useQuery';
import { useToast } from '../../components/Toast';
import { Button } from '../../components/Button';
import { ErrorState, LoadingState } from '../../components/States';
import { TextArea, TextInput } from '../../components/Field';

const KEYS = [
  'name',
  'phone',
  'email',
  'address',
  'registration_no',
  'tax_no',
  'bank_details',
  'terms',
] as const;
type Profile = Record<(typeof KEYS)[number], string | null>;

function Form({ initial, onSaved }: { initial: Profile; onSaved: () => void }) {
  const toast = useToast();
  const [v, setV] = useState(
    Object.fromEntries(KEYS.map((k) => [k, initial[k] ?? ''])) as Record<
      (typeof KEYS)[number],
      string
    >,
  );
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: (typeof KEYS)[number]) => (x: string) =>
    setV((o) => ({ ...o, [k]: x }));
  const save = async () => {
    setBusy(true);
    try {
      const args: Record<string, string> = {};
      for (const k of KEYS) if (v[k].trim()) args[`p_${k}`] = v[k].trim();
      await rpc('set_company_profile', args);
      setErr('');
      toast('تم الحفظ');
      onSaved();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="max-w-xl">
      {err && (
        <p role="alert" className="mb-3 text-sm font-semibold text-danger">
          {err}
        </p>
      )}
      <TextInput label="اسم الشركة" value={v.name} onChange={set('name')} />
      <TextInput label="الهاتف" value={v.phone} onChange={set('phone')} ltr />
      <TextInput
        label="البريد الإلكتروني"
        value={v.email}
        onChange={set('email')}
        ltr
      />
      <TextArea label="العنوان" value={v.address} onChange={set('address')} />
      <TextInput
        label="رقم السجل التجاري"
        value={v.registration_no}
        onChange={set('registration_no')}
        ltr
      />
      <TextInput
        label="الرقم الضريبي"
        value={v.tax_no}
        onChange={set('tax_no')}
        ltr
      />
      <TextArea
        label="بيانات الحساب البنكي"
        value={v.bank_details}
        onChange={set('bank_details')}
      />
      <TextArea
        label="الشروط والأحكام"
        value={v.terms}
        onChange={set('terms')}
      />
      {/* Logo upload comes later (needs the files storage screen). */}
      <p className="mb-3 text-sm text-muted">
        رفع الشعار هيتضاف في مرحلة لاحقة.
      </p>
      <Button onClick={save} disabled={busy}>
        {busy ? 'جاري الحفظ...' : 'حفظ'}
      </Button>
    </div>
  );
}

export function CompanyTab() {
  const q = useQuery(
    () =>
      unwrap<Profile>(
        supabase
          .from('company_profile')
          .select(KEYS.join(','))
          .single() as never,
      ),
    [],
  );
  if (q.loading) return <LoadingState />;
  if (q.error || !q.data)
    return (
      <ErrorState message={q.error ?? 'تعذر التحميل'} onRetry={q.reload} />
    );
  return <Form initial={q.data} onSaved={q.reload} />;
}

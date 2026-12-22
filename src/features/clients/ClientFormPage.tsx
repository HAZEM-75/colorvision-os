import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { supabase } from '../../lib/supabase';
import { rpc, unwrap } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { useQuery } from '../../lib/useQuery';
import { useToast } from '../../components/Toast';
import { PageHeader } from '../../components/PageHeader';
import { TextInput, TextArea, DateField } from '../../components/Field';
import { Button } from '../../components/Button';
import { LoadingState, ErrorState } from '../../components/States';
import type { ClientRow } from './labels';

const EMPTY = {
  name: '',
  contact_name: '',
  phone: '',
  phone_alt: '',
  email: '',
  address: '',
  category: '',
  notes: '',
  first_interaction_on: '',
};
type Form = typeof EMPTY;
// light check: digits (Arabic or Latin), spaces, +, -, parentheses; at least 7 digits
const phoneOk = (s: string) =>
  !s.trim() ||
  (/^[\d\u0660-\u0669+\-()\s]+$/.test(s) &&
    (s.match(/[\d\u0660-\u0669]/g) ?? []).length >= 7);

export function ClientFormPage() {
  const { id } = useParams();
  const existing = useQuery(
    () =>
      id
        ? unwrap<ClientRow>(
            supabase.from('clients').select('*').eq('id', id).single(),
          )
        : Promise.resolve(null),
    [id],
  );
  if (id && existing.loading) return <LoadingState />;
  if (existing.error)
    return <ErrorState message={existing.error} onRetry={existing.reload} />;
  if (existing.data?.archived_at)
    return (
      <ErrorState message="العميل ده مؤرشف. رجّعه من صفحته الأول لو عايز تعدّله." />
    );
  const c = existing.data;
  return (
    <ClientForm
      id={id}
      initial={
        c
          ? {
              name: c.name,
              contact_name: c.contact_name ?? '',
              phone: c.phone ?? '',
              phone_alt: c.phone_alt ?? '',
              email: c.email ?? '',
              address: c.address ?? '',
              category: c.category ?? '',
              notes: c.notes ?? '',
              first_interaction_on: c.first_interaction_on ?? '',
            }
          : EMPTY
      }
    />
  );
}

function ClientForm({ id, initial }: { id?: string; initial: Form }) {
  const nav = useNavigate();
  const toast = useToast();
  const [f, setF] = useState<Form>(initial);
  const [errs, setErrs] = useState<Partial<Record<keyof Form, string>>>({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (k: keyof Form) => (v: string) => setF((p) => ({ ...p, [k]: v }));
  const submit = async () => {
    const e: typeof errs = {};
    if (!f.name.trim()) e.name = 'اسم العميل مطلوب';
    if (!phoneOk(f.phone)) e.phone = 'رقم التليفون غير صحيح';
    if (!phoneOk(f.phone_alt)) e.phone_alt = 'رقم التليفون غير صحيح';
    if (f.email.trim() && !/^\S+@\S+\.\S+$/.test(f.email.trim()))
      e.email = 'الإيميل غير صحيح';
    setErrs(e);
    setErr('');
    if (Object.keys(e).length) return;
    const p = {
      p_name: f.name,
      p_contact_name: f.contact_name || null,
      p_phone: f.phone || null,
      p_phone_alt: f.phone_alt || null,
      p_email: f.email || null,
      p_address: f.address || null,
      p_category: f.category || null,
      p_notes: f.notes || null,
      p_first_interaction_on: f.first_interaction_on || null,
    };
    setBusy(true);
    try {
      let cid = id;
      if (id) await rpc('update_client', { p_client_id: id, ...p });
      else cid = await rpc<string>('create_client', p);
      toast('تم الحفظ');
      nav(`/clients/${cid}`);
    } catch (x) {
      setErr(errorMessage(x));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title={id ? 'تعديل العميل' : 'عميل جديد'} />
      <form
        className="max-w-2xl rounded-card border border-line bg-surface p-4"
        onSubmit={(ev) => {
          ev.preventDefault();
          void submit();
        }}
      >
        <TextInput
          label="اسم العميل / الشركة"
          required
          value={f.name}
          onChange={set('name')}
          error={errs.name}
        />
        <TextInput
          label="اسم المسؤول"
          value={f.contact_name}
          onChange={set('contact_name')}
        />
        <div className="grid gap-x-3 sm:grid-cols-2">
          <TextInput
            label="التليفون"
            type="tel"
            ltr
            value={f.phone}
            onChange={set('phone')}
            error={errs.phone}
          />
          <TextInput
            label="تليفون إضافي"
            type="tel"
            ltr
            value={f.phone_alt}
            onChange={set('phone_alt')}
            error={errs.phone_alt}
          />
          <TextInput
            label="الإيميل"
            type="email"
            ltr
            value={f.email}
            onChange={set('email')}
            error={errs.email}
          />
          <TextInput
            label="نوع النشاط"
            value={f.category}
            onChange={set('category')}
          />
        </div>
        <TextInput
          label="العنوان"
          value={f.address}
          onChange={set('address')}
        />
        <DateField
          label="تاريخ أول تعامل"
          value={f.first_interaction_on}
          onChange={set('first_interaction_on')}
        />
        <TextArea label="ملاحظات" value={f.notes} onChange={set('notes')} />
        {err && (
          <p role="alert" className="mb-3 text-sm text-danger">
            {err}
          </p>
        )}
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            حفظ
          </Button>
          <Button
            variant="secondary"
            onClick={() => nav(id ? `/clients/${id}` : '/clients')}
          >
            إلغاء
          </Button>
        </div>
      </form>
    </>
  );
}

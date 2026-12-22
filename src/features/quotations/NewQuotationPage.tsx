import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { supabase } from '../../lib/supabase';
import { rpc, unwrap } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { todayCairo } from '../../lib/dates';
import { useQuery } from '../../lib/useQuery';
import { PageHeader } from '../../components/PageHeader';
import { Button } from '../../components/Button';
import { DateField, Select, TextInput } from '../../components/Field';
import { LoadingState } from '../../components/States';
import { DIVISION_OPTIONS } from './labels';

type ClientRow = {
  id: string;
  client_number: string;
  name: string;
  phone: string | null;
  archived_at: string | null;
};

export function NewQuotationPage() {
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const clientId = sp.get('client') ?? '';
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [division, setDivision] = useState('');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(todayCairo());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(t);
  }, [text]);

  const chosen = useQuery(
    () =>
      clientId
        ? unwrap<ClientRow[]>(
            supabase.from('clients_list').select('*').eq('id', clientId),
          ).then((r) => r[0] ?? null)
        : Promise.resolve(null),
    [clientId],
  );
  const found = useQuery(async () => {
    if (clientId) return [] as ClientRow[];
    return unwrap<ClientRow[]>(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- rpc names are checked by the contract
      (supabase.rpc as any)('search_clients', { p_query: q || null })
        .is('archived_at', null)
        .limit(8),
    );
  }, [q, clientId]);

  const client = chosen.data;
  const submit = async () => {
    setErr('');
    if (!client) return setErr('اختار العميل الأول');
    if (!division) return setErr('اختار القسم');
    if (!title.trim()) return setErr('اكتب عنوان العرض');
    if (!date) return setErr('اكتب تاريخ الطلب');
    setBusy(true);
    try {
      const id = await rpc<string>('create_quotation', {
        p_client_id: client.id,
        p_division: division,
        p_title: title.trim(),
      });
      const row = await unwrap<{ updated_at: string }>(
        supabase.from('quotations').select('updated_at').eq('id', id).single(),
      );
      await rpc('save_quotation_draft', {
        p_expected_updated_at: row.updated_at,
        p_quotation_id: id,
        p_client_id: client.id,
        p_division: division,
        p_title: title.trim(),
        p_request_date: date,
        p_lines: [],
      });
      nav(`/quotations/${id}`);
    } catch (e) {
      setErr(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="عرض سعر جديد" />
      <div className="max-w-xl rounded-card border border-line bg-surface p-4">
        {client ? (
          <div className="mb-3 flex items-center justify-between gap-2 rounded-ctl bg-bg p-3">
            <div>
              <div className="text-xs text-muted">العميل</div>
              <div className="font-semibold">
                {client.name}{' '}
                <span className="ltr text-xs text-muted">
                  {client.client_number}
                </span>
              </div>
              {client.archived_at && (
                <div className="text-sm text-danger">
                  العميل ده مؤرشف، مينفعش ليه عرض جديد
                </div>
              )}
            </div>
            <Button variant="secondary" onClick={() => setSp({})}>
              تغيير
            </Button>
          </div>
        ) : (
          <div className="mb-3">
            <TextInput
              label="ابحث عن العميل"
              value={text}
              onChange={setText}
              hint="الاسم أو رقم التليفون أو رقم العميل"
              required
            />
            {found.loading ? (
              <LoadingState />
            ) : found.error ? (
              <p role="alert" className="text-sm text-danger">
                {found.error}
              </p>
            ) : (found.data ?? []).length === 0 ? (
              <p className="text-sm text-muted">مفيش عملاء مطابقين</p>
            ) : (
              <ul className="divide-y divide-line rounded-ctl border border-line">
                {(found.data ?? []).map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      className="flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2 text-start hover:bg-bg"
                      onClick={() => setSp({ client: c.id })}
                    >
                      <span>{c.name}</span>
                      <span className="ltr text-xs text-muted">
                        {c.client_number}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <Select
          label="القسم"
          value={division}
          placeholder="اختار القسم"
          options={DIVISION_OPTIONS}
          onChange={setDivision}
          required
        />
        <TextInput
          label="عنوان العرض"
          value={title}
          onChange={setTitle}
          required
        />
        <DateField label="تاريخ الطلب" value={date} onChange={setDate} />
        {err && (
          <p role="alert" className="mb-3 text-sm text-danger">
            {err}
          </p>
        )}
        <Button
          onClick={submit}
          disabled={busy || !client || !!client.archived_at}
        >
          إنشاء العرض
        </Button>
      </div>
    </>
  );
}

import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { supabase } from '../../lib/supabase';
import { rpc, unwrap } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { formatDate, formatDateTime } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { useQuery } from '../../lib/useQuery';
import { useToast } from '../../components/Toast';
import { PageHeader } from '../../components/PageHeader';
import { DataTable } from '../../components/DataTable';
import { StatusBadge } from '../../components/StatusBadge';
import { Button } from '../../components/Button';
import { ConfirmWithReason } from '../../components/ConfirmWithReason';
import { LoadingState, ErrorState } from '../../components/States';
import { ReceiptDialog } from '../money-in/ReceiptDialog';
import { useAuth } from '../../lib/auth';
import { STATE_LABEL, STATE_TONE, type ClientRow } from './labels';

type Q = {
  id: string;
  quotation_number: string;
  title: string;
  state: string;
  total: number;
  created_at: string;
};
type H = {
  id: number;
  quotation_id: string;
  version_no: number;
  from_state: string | null;
  to_state: string;
  note: string | null;
  created_at: string;
};

export function ClientProfilePage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const [archiving, setArchiving] = useState(false);
  const [receipt, setReceipt] = useState(false);
  const { can } = useAuth();

  const client = useQuery(
    () =>
      unwrap<ClientRow>(
        supabase.from('clients_list').select('*').eq('id', id).single(),
      ),
    [id],
  );
  const data = useQuery(async () => {
    const quotes = await unwrap<Q[]>(
      supabase
        .from('quotations_list')
        .select('id,quotation_number,title,state,total,created_at')
        .eq('client_id', id)
        .order('created_at', { ascending: false }),
    );
    const ids = quotes.map((x) => x.id);
    const hist = ids.length
      ? await unwrap<H[]>(
          supabase
            .from('quotation_status_history')
            .select('*')
            .in('quotation_id', ids)
            .order('id', { ascending: false }),
        )
      : [];
    return { quotes, hist };
  }, [id]);

  if (client.loading) return <LoadingState />;
  if (client.error || !client.data)
    return (
      <ErrorState
        message={client.error ?? 'العميل غير موجود'}
        onRetry={client.reload}
      />
    );
  const c = client.data;
  const archived = !!c.archived_at;
  const numOf = (qid: string) =>
    data.data?.quotes.find((x) => x.id === qid)?.quotation_number ?? '';

  const row = (label: string, v: string | null) => (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="break-words text-sm font-semibold">{v || '—'}</dd>
    </div>
  );

  return (
    <>
      <PageHeader
        title={c.name}
        subtitle={`رقم العميل ${c.client_number}`}
        actions={
          archived ? (
            <Button
              variant="secondary"
              onClick={async () => {
                try {
                  await rpc('unarchive_client', { p_client_id: id });
                  toast('تم إرجاع العميل');
                  client.reload();
                } catch (e) {
                  toast(errorMessage(e), 'error');
                }
              }}
            >
              إرجاع من الأرشيف
            </Button>
          ) : (
            <>
              <Button onClick={() => nav(`/quotations/new?client=${id}`)}>
                عرض سعر جديد
              </Button>
              {can('finance.post') && (
                <Button variant="secondary" onClick={() => setReceipt(true)}>
                  تسجيل إيصال
                </Button>
              )}
              {can('finance.view') && (
                <Button
                  variant="secondary"
                  onClick={() => nav(`/clients/${id}/statement`)}
                >
                  كشف الحساب
                </Button>
              )}
              <Button
                variant="secondary"
                onClick={() => nav(`/clients/${id}/edit`)}
              >
                تعديل
              </Button>
              <Button variant="danger" onClick={() => setArchiving(true)}>
                أرشفة
              </Button>
            </>
          )
        }
      />
      {receipt && (
        <ReceiptDialog
          clientId={id}
          onClose={() => setReceipt(false)}
          onDone={() => {}}
        />
      )}
      {archived && (
        <div
          role="status"
          className="mb-4 rounded-card border border-line bg-danger-soft p-3 text-sm"
        >
          <StatusBadge tone="danger">مؤرشف</StatusBadge> السبب:{' '}
          {c.archive_reason ?? '—'}. مينفعش تتعمل عروض أسعار جديدة لعميل مؤرشف،
          ارجّعه الأول.
        </div>
      )}

      <section className="mb-6 rounded-card border border-line bg-surface p-4">
        <h2 className="mb-3 font-bold">البيانات</h2>
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {row('المسؤول', c.contact_name)}
          {row('التليفون', c.phone)}
          {row('تليفون إضافي', c.phone_alt)}
          {row('الإيميل', c.email)}
          {row('العنوان', c.address)}
          {row('نوع النشاط', c.category)}
          {row(
            'أول تعامل',
            c.first_interaction_on ? formatDate(c.first_interaction_on) : null,
          )}
          {row(
            'آخر نشاط',
            c.last_activity_at ? formatDate(c.last_activity_at) : null,
          )}
          {row(
            'عروض الأسعار',
            `${c.quotation_count} (مقبول ${c.accepted_quotation_count}، مرفوض ${c.rejected_quotation_count}، مفتوح ${c.open_quotation_count})`,
          )}
          {row('ملاحظات', c.notes)}
        </dl>
      </section>

      <section className="mb-6">
        <h2 className="mb-2 font-bold">عروض الأسعار</h2>
        <DataTable
          columns={[
            {
              key: 'n',
              header: 'الرقم',
              render: (q) => (
                <Link
                  className="ltr font-semibold text-brand underline"
                  to={`/quotations/${q.id}`}
                >
                  {q.quotation_number}
                </Link>
              ),
            },
            { key: 't', header: 'العنوان', render: (q) => q.title },
            {
              key: 's',
              header: 'الحالة',
              render: (q) => (
                <StatusBadge tone={STATE_TONE[q.state] ?? 'neutral'}>
                  {STATE_LABEL[q.state] ?? q.state}
                </StatusBadge>
              ),
            },
            {
              key: 'a',
              header: 'الإجمالي',
              numeric: true,
              render: (q) => formatMoney(BigInt(q.total)),
            },
            {
              key: 'd',
              header: 'التاريخ',
              render: (q) => formatDate(q.created_at),
            },
          ]}
          rows={data.data?.quotes ?? []}
          rowKey={(q) => q.id}
          loading={data.loading}
          error={data.error}
          onRetry={data.reload}
          emptyTitle="مفيش عروض أسعار للعميل ده"
          emptyHint={
            archived ? 'العميل مؤرشف.' : 'اضغط «عرض سعر جديد» للبداية.'
          }
          page={0}
          pageSize={1000}
          total={data.data?.quotes.length ?? 0}
          onPageChange={() => undefined}
        />
      </section>

      <section>
        <h2 className="mb-2 font-bold">السجل</h2>
        {(data.data?.hist ?? []).length === 0 ? (
          <p className="text-sm text-muted">مفيش نشاط لسه.</p>
        ) : (
          <ol className="space-y-2">
            {data.data!.hist.map((h) => (
              <li
                key={h.id}
                className="rounded-card border border-line bg-surface p-3 text-sm"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="ltr font-semibold">
                    {numOf(h.quotation_id)}
                  </span>
                  <span className="text-muted">إصدار {h.version_no}</span>
                  <StatusBadge tone={STATE_TONE[h.to_state] ?? 'neutral'}>
                    {STATE_LABEL[h.to_state] ?? h.to_state}
                  </StatusBadge>
                  <span className="text-muted">
                    {formatDateTime(h.created_at)}
                  </span>
                </div>
                {h.note && <p className="mt-1 break-words">{h.note}</p>}
              </li>
            ))}
          </ol>
        )}
      </section>

      <ConfirmWithReason
        open={archiving}
        title="أرشفة العميل"
        description="العميل هيفضل محفوظ بكل تاريخه، بس مش هتقدر تعمل له عروض جديدة."
        confirmLabel="أرشفة"
        danger
        onClose={() => setArchiving(false)}
        onConfirm={async (reason) => {
          await rpc('archive_client', { p_client_id: id, p_reason: reason });
          setArchiving(false);
          toast('تمت الأرشفة');
          client.reload();
        }}
      />
    </>
  );
}

import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { rpc, unwrap } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { formatDateTime, todayCairo } from '../../lib/dates';
import { useQuery } from '../../lib/useQuery';
import { useToast } from '../../components/Toast';
import { PageHeader } from '../../components/PageHeader';
import { DataTable } from '../../components/DataTable';
import { StatusBadge } from '../../components/StatusBadge';
import { Button } from '../../components/Button';
import { ConfirmWithReason } from '../../components/ConfirmWithReason';
import { Dialog } from '../../components/Dialog';
import { TextInput } from '../../components/Field';

type Period = {
  id: string;
  period_month: string;
  state: 'open' | 'closed';
  closed_at: string | null;
  distribution_finalised: boolean;
};
const monthLabel = (d: string) => `${d.slice(5, 7)}/${d.slice(0, 4)}`;

export function PeriodsPage() {
  const toast = useToast();
  const q = useQuery(
    () =>
      unwrap<Period[]>(
        supabase
          .from('accounting_periods')
          .select('*')
          .order('period_month', { ascending: false }),
      ),
    [],
  );
  const [reopen, setReopen] = useState<Period | null>(null);
  const [closing, setClosing] = useState(false);
  const [month, setMonth] = useState(todayCairo().slice(0, 7));
  const [err, setErr] = useState('');
  const rows = q.data ?? [];

  const close = async () => {
    try {
      await rpc('close_period', { p_month: `${month}-01` });
      setClosing(false);
      setErr('');
      toast('تم قفل الشهر');
      q.reload();
    } catch (e) {
      setErr(errorMessage(e)); // the database's reason, mapped to Arabic
    }
  };

  return (
    <>
      <PageHeader
        title="الشهور المحاسبية"
        subtitle="الشهر ينفع يتقفل بعد ما يخلص بس، وبشرط ميكونش في شهر أقدم لسه مفتوح."
        actions={
          <Button
            onClick={() => {
              setErr('');
              setClosing(true);
            }}
          >
            قفل شهر
          </Button>
        }
      />
      <DataTable
        columns={[
          {
            key: 'm',
            header: 'الشهر',
            render: (p) => (
              <span className="ltr">{monthLabel(p.period_month)}</span>
            ),
          },
          {
            key: 's',
            header: 'الحالة',
            render: (p) => (
              <StatusBadge tone={p.state === 'closed' ? 'ok' : 'info'}>
                {p.state === 'closed' ? 'مقفول' : 'مفتوح'}
              </StatusBadge>
            ),
          },
          {
            key: 'c',
            header: 'وقت القفل',
            render: (p) => (
              <span className="ltr">{formatDateTime(p.closed_at)}</span>
            ),
          },
          {
            key: 'a',
            header: '',
            render: (p) =>
              p.state === 'closed' && (
                <Button variant="secondary" onClick={() => setReopen(p)}>
                  إعادة فتح
                </Button>
              ),
          },
        ]}
        rows={rows}
        rowKey={(p) => p.id}
        loading={q.loading}
        error={q.error}
        onRetry={q.reload}
        emptyTitle="مفيش شهور مقفولة لسه"
        emptyHint="كل الشهور مفتوحة. اقفل الشهر بعد ما يخلص."
        page={0}
        pageSize={1000}
        total={rows.length}
        onPageChange={() => undefined}
      />
      <Dialog
        open={closing}
        onClose={() => setClosing(false)}
        title="قفل شهر"
        footer={
          <>
            <Button variant="secondary" onClick={() => setClosing(false)}>
              إلغاء
            </Button>
            <Button onClick={close}>قفل الشهر</Button>
          </>
        }
      >
        {err && (
          <p
            role="alert"
            className="mb-3 rounded-ctl bg-danger-soft p-2 text-sm font-semibold text-danger"
          >
            {err}
          </p>
        )}
        <TextInput
          label="الشهر"
          type="month"
          value={month}
          onChange={setMonth}
          ltr
          required
          hint="بعد القفل مفيش تسجيل ولا تعديل في الشهر ده."
        />
      </Dialog>
      <ConfirmWithReason
        open={reopen !== null}
        title={reopen ? `إعادة فتح شهر ${monthLabel(reopen.period_month)}` : ''}
        description="إعادة الفتح بتتسجل في سجل النشاط مع السبب."
        confirmLabel="إعادة فتح"
        danger
        onClose={() => setReopen(null)}
        onConfirm={async (reason) => {
          await rpc('reopen_period', {
            p_month: reopen!.period_month,
            p_reason: reason,
          });
          toast('تم فتح الشهر');
          q.reload();
        }}
      />
    </>
  );
}

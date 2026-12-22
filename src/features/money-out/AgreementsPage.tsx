import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/Button';
import { ConfirmWithReason } from '../../components/ConfirmWithReason';
import { PageHeader } from '../../components/PageHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../lib/auth';
import { rpc, unwrap } from '../../lib/rpc';
import { supabase } from '../../lib/supabase';
import { useQuery } from '../../lib/useQuery';
import {
  AcceptForm,
  ApplyAdvanceForm,
  NewAgreementForm,
  PaymentForm,
} from './forms';
import { AGREEMENT_STATE_AR, fm } from './labels';
import { ListTable, WithLookups } from './ui';

type Act = { kind: string; id: string } | null;

export function AgreementsPage() {
  const { can } = useAuth();
  const toast = useToast();
  const [act, setAct] = useState<Act>(null);
  const res = useQuery(
    async () =>
      unwrap(
        supabase
          .from('contractor_agreement_balances')
          .select('*')
          .order('agreement_number', { ascending: false }),
      ),
    [],
  );
  const done = () => {
    setAct(null);
    res.reload();
  };
  const post = can('finance.post');
  return (
    <WithLookups>
      {(lk) => {
        const p = { lk, onClose: () => setAct(null), onDone: done };
        const id = act?.id ?? '';
        return (
          <>
            <PageHeader
              title="اتفاقات المقاولين"
              subtitle="الاتفاق مبيتعدلش. شغل زيادة يبقى اتفاق جديد، وشغل أقل يتسجل كخصم."
              actions={
                post && (
                  <Button onClick={() => setAct({ kind: 'new', id: '' })}>
                    اتفاق جديد
                  </Button>
                )
              }
            />
            <ListTable
              rows={res.data ?? []}
              rowKey={(r) => r.agreement_id}
              loading={res.loading}
              error={res.error}
              onRetry={res.reload}
              empty="مفيش اتفاقات"
              columns={[
                {
                  key: 'n',
                  header: 'الاتفاق',
                  render: (r) => (
                    <span>
                      <span className="ltr font-semibold">
                        {r.agreement_number}
                      </span>{' '}
                      {r.contractor_name} · {r.project_number}
                      <span className="block text-xs text-muted">
                        {r.scope}
                      </span>
                    </span>
                  ),
                },
                {
                  key: 'p',
                  header: 'السعر',
                  numeric: true,
                  render: (r) => fm(r.agreed_price),
                },
                {
                  key: 'a',
                  header: 'مقبول',
                  numeric: true,
                  render: (r) => fm(r.accepted),
                },
                {
                  key: 'd',
                  header: 'خصومات',
                  numeric: true,
                  render: (r) => fm(r.deductions),
                },
                {
                  key: 'pd',
                  header: 'مدفوع',
                  numeric: true,
                  render: (r) => fm(r.paid),
                },
                {
                  key: 'py',
                  header: 'مستحق',
                  numeric: true,
                  render: (r) => fm(r.payable),
                },
                {
                  key: 'ad',
                  header: 'سلف',
                  numeric: true,
                  render: (r) => fm(r.advances),
                },
                {
                  key: 'r',
                  header: 'ضمان محجوز',
                  numeric: true,
                  render: (r) => `${fm(r.retention)} (${r.retention_percent}%)`,
                },
                {
                  key: 's',
                  header: 'الحالة',
                  render: (r) => (
                    <StatusBadge tone={r.state === 'active' ? 'ok' : 'danger'}>
                      {AGREEMENT_STATE_AR[r.state] ?? r.state}
                    </StatusBadge>
                  ),
                },
                {
                  key: 'x',
                  header: '',
                  render: (r) =>
                    post &&
                    r.state === 'active' && (
                      <span className="flex flex-wrap gap-1">
                        {(
                          [
                            ['accept', 'قبول شغل'],
                            ['release', 'صرف ضمان'],
                            ['pay', 'دفعة'],
                            ['advance', 'سلفة'],
                            ['apply', 'خصم سلفة'],
                            ['cancel', 'إلغاء'],
                          ] as const
                        ).map(([k, l]) => (
                          <Button
                            key={k}
                            variant="ghost"
                            onClick={() =>
                              setAct({ kind: k, id: r.agreement_id })
                            }
                          >
                            {l}
                          </Button>
                        ))}
                      </span>
                    ),
                },
              ]}
            />
            {act?.kind === 'new' && <NewAgreementForm {...p} />}
            {act?.kind === 'accept' && <AcceptForm {...p} agreementId={id} />}
            {act?.kind === 'release' && (
              <AcceptForm {...p} agreementId={id} release />
            )}
            {act?.kind === 'pay' && <PaymentForm {...p} agreementId={id} />}
            {act?.kind === 'advance' && (
              <PaymentForm {...p} agreementId={id} advance />
            )}
            {act?.kind === 'apply' && (
              <ApplyAdvanceForm {...p} agreementId={id} />
            )}
            <ConfirmWithReason
              open={act?.kind === 'cancel'}
              danger
              title="إلغاء الاتفاق"
              description="ينفع بس لو مفيش عليه مستندات شغالة."
              confirmLabel="الغي الاتفاق"
              onClose={() => setAct(null)}
              onConfirm={async (reason) => {
                await rpc('cancel_contractor_agreement', {
                  p_agreement_id: id,
                  p_reason: reason,
                });
                toast('اتلغى', 'ok');
                done();
              }}
            />
            <p className="mt-4 text-sm text-muted">
              كشف حساب المقاول من{' '}
              <Link className="text-brand" to="/contractors">
                صفحة المقاولين
              </Link>
              .
            </p>
          </>
        );
      }}
    </WithLookups>
  );
}

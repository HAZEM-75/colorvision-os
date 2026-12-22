import { useState } from 'react';
import { Button } from '../../components/Button';
import { ConfirmWithReason } from '../../components/ConfirmWithReason';
import { Select } from '../../components/Field';
import { FilterBar } from '../../components/FilterBar';
import { PageHeader } from '../../components/PageHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../lib/auth';
import { formatDate } from '../../lib/dates';
import { rpc, unwrap } from '../../lib/rpc';
import { supabase } from '../../lib/supabase';
import { useQuery } from '../../lib/useQuery';
import { DateField } from '../../components/Field';
import { PostDialog } from './PostDialog';
import { today } from './fields';
import { CHEQUE_STATE_AR, fm, opts } from './labels';
import { activeOf, type Lookups } from './lookups';
import { ListTable, ReverseDialog, WithLookups } from './ui';

/** Cheques we issued: clear (pay from an account), undo the clearance, or reverse the document. */
export function ChequesPage() {
  const { can } = useAuth();
  const toast = useToast();
  const [state, setState] = useState('issued');
  const [act, setAct] = useState<{
    kind: string;
    id: string;
    label: string;
  } | null>(null);
  const res = useQuery(async () => {
    let q = supabase
      .from('cheques')
      .select('*')
      .eq('direction', 'out')
      .order('due_date', { ascending: true });
    if (state) q = q.eq('cheque_state', state);
    return unwrap(q);
  }, [state]);
  const done = () => {
    setAct(null);
    res.reload();
  };
  return (
    <WithLookups>
      {(lk) => (
        <>
          <PageHeader title="الشيكات الصادرة" />
          <FilterBar onReset={() => setState('issued')}>
            <Select
              label="الحالة"
              value={state}
              onChange={setState}
              placeholder="الكل"
              options={[
                { value: 'issued', label: 'مصدر' },
                { value: 'cleared', label: 'اتصرف' },
                { value: 'cancelled', label: 'ملغي' },
              ]}
            />
          </FilterBar>
          <ListTable
            rows={res.data ?? []}
            rowKey={(r) => r.document_id}
            loading={res.loading}
            error={res.error}
            onRetry={res.reload}
            empty="مفيش شيكات"
            columns={[
              {
                key: 'n',
                header: 'رقم الشيك',
                render: (r) => <span className="ltr">{r.cheque_number}</span>,
              },
              {
                key: 'p',
                header: 'المستفيد',
                render: (r) => r.party_name ?? '—',
              },
              {
                key: 'b',
                header: 'البنك',
                render: (r) => r.cheque_bank ?? '—',
              },
              {
                key: 'a',
                header: 'المبلغ',
                numeric: true,
                render: (r) => fm(r.amount),
              },
              {
                key: 'd',
                header: 'الاستحقاق',
                render: (r) => (r.due_date ? formatDate(r.due_date) : '—'),
              },
              {
                key: 's',
                header: 'الحالة',
                render: (r) => (
                  <StatusBadge
                    tone={
                      r.cheque_state === 'issued'
                        ? 'warn'
                        : r.cheque_state === 'cleared'
                          ? 'ok'
                          : 'danger'
                    }
                  >
                    {CHEQUE_STATE_AR[r.cheque_state ?? ''] ?? r.cheque_state}
                    {r.cheque_cleared_on
                      ? ` ${formatDate(r.cheque_cleared_on)}`
                      : ''}
                  </StatusBadge>
                ),
              },
              {
                key: 'x',
                header: '',
                render: (r) => {
                  const a = {
                    id: r.document_id,
                    label: `شيك ${r.cheque_number ?? ''}`,
                  };
                  return (
                    <span className="flex flex-wrap gap-1">
                      {can('finance.post') && r.cheque_state === 'issued' && (
                        <Button
                          variant="ghost"
                          onClick={() => setAct({ kind: 'clear', ...a })}
                        >
                          صرف
                        </Button>
                      )}
                      {can('finance.reverse') &&
                        r.cheque_state === 'cleared' && (
                          <Button
                            variant="ghost"
                            onClick={() => setAct({ kind: 'undo', ...a })}
                          >
                            تراجع عن الصرف
                          </Button>
                        )}
                      {can('finance.reverse') &&
                        r.cheque_state !== 'cancelled' && (
                          <Button
                            variant="ghost"
                            onClick={() => setAct({ kind: 'reverse', ...a })}
                          >
                            اعكس المستند
                          </Button>
                        )}
                    </span>
                  );
                },
              },
            ]}
          />
          {act?.kind === 'clear' && (
            <ClearDialog
              id={act.id}
              lk={lk}
              onClose={() => setAct(null)}
              onDone={done}
            />
          )}
          {act?.kind === 'reverse' && (
            <ReverseDialog
              doc={act}
              onClose={() => setAct(null)}
              onDone={done}
            />
          )}
          <UndoDialog
            open={act?.kind === 'undo'}
            onClose={() => setAct(null)}
            onConfirm={async (reason) => {
              await rpc('undo_cheque_clearance', {
                p_document_id: act?.id,
                p_reason: reason,
                p_request_id: crypto.randomUUID(),
              });
              toast('اتراجع عن الصرف', 'ok');
              done();
            }}
          />
        </>
      )}
    </WithLookups>
  );
}

function UndoDialog(p: {
  open: boolean;
  onClose: () => void;
  onConfirm: (r: string) => Promise<void>;
}) {
  return (
    <ConfirmWithReason
      {...p}
      danger
      title="التراجع عن صرف الشيك"
      confirmLabel="تراجع"
    />
  );
}

function ClearDialog({
  id,
  lk,
  onClose,
  onDone,
}: {
  id: string;
  lk: Lookups;
  onClose: () => void;
  onDone: () => void;
}) {
  const [cash, setCash] = useState('');
  const [on, setOn] = useState(today());
  return (
    <PostDialog
      title="صرف شيك"
      rpcName="clear_cheque"
      onClose={onClose}
      onDone={onDone}
      build={() =>
        cash
          ? {
              args: {
                p_document_id: id,
                p_cash_account_id: cash,
                p_cleared_on: on || undefined,
              },
            }
          : { error: 'اختار الحساب اللي الشيك اتصرف منه' }
      }
    >
      <Select
        label="الحساب"
        required
        value={cash}
        onChange={setCash}
        placeholder="اختار"
        options={opts(activeOf(lk.cashAccounts))}
      />
      <DateField label="تاريخ الصرف" value={on} onChange={setOn} />
    </PostDialog>
  );
}

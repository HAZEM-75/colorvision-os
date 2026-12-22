import { useState, type ReactNode } from 'react';
import { Button } from '../../components/Button';
import { ConfirmWithReason } from '../../components/ConfirmWithReason';
import { DataTable, type Column } from '../../components/DataTable';
import { ErrorState, LoadingState } from '../../components/States';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../lib/auth';
import { rpc } from '../../lib/rpc';
import { FORM_LABEL, renderForm, type FormKey } from './forms';
import { useLookups, type Lookups } from './lookups';

/** Loads the picker lists once, then renders the page. */
export function WithLookups({
  children,
}: {
  children: (lk: Lookups) => ReactNode;
}) {
  const q = useLookups();
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;
  if (!q.data) return <LoadingState />;
  return <>{children(q.data)}</>;
}

/** A whole list on one page (no server paging). */
export function ListTable<T>({
  columns,
  rows,
  rowKey,
  loading,
  error,
  onRetry,
  empty,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (r: T) => string;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  empty: string;
}) {
  return (
    <DataTable
      columns={columns}
      rows={rows}
      rowKey={rowKey}
      loading={loading}
      error={error}
      onRetry={onRetry}
      emptyTitle={empty}
      page={0}
      pageSize={Math.max(rows.length, 1)}
      total={rows.length}
      onPageChange={() => {}}
    />
  );
}

const NEEDS: Partial<Record<FormKey, string>> = {
  capital: 'finance.post',
  withdrawal: 'partners.withdraw',
};

/** Buttons that open posting forms. Hidden without the capability (the database enforces it anyway). */
export function NewDocButtons({
  keys,
  lk,
  onDone,
  supplierId,
  agreementId,
}: {
  keys: FormKey[];
  lk: Lookups;
  onDone: () => void;
  supplierId?: string;
  agreementId?: string;
}) {
  const { can } = useAuth();
  const [open, setOpen] = useState<FormKey | null>(null);
  const shown = keys.filter((k) => can(NEEDS[k] ?? 'finance.post'));
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {shown.map((k, i) => (
          <Button
            key={k}
            variant={i === 0 ? 'primary' : 'secondary'}
            onClick={() => setOpen(k)}
          >
            {FORM_LABEL[k]}
          </Button>
        ))}
      </div>
      {open &&
        renderForm(open, {
          lk,
          supplierId,
          agreementId,
          onClose: () => setOpen(null),
          onDone: () => {
            setOpen(null);
            onDone();
          },
        })}
    </>
  );
}

/** Reverse any posted document. The reason is mandatory; the request id lives as long as the dialog. */
export function ReverseDialog({
  doc,
  onClose,
  onDone,
}: {
  doc: { id: string; label: string };
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [reqId] = useState(() => crypto.randomUUID());
  return (
    <ConfirmWithReason
      open
      danger
      title={`عكس ${doc.label}`}
      description="العملية بتتسجل بقيد عكسي بتاريخ النهارده، والمستند الأصلي بيفضل ظاهر."
      confirmLabel="اعكس"
      onClose={onClose}
      onConfirm={async (reason) => {
        await rpc('reverse_money_document', {
          p_document_id: doc.id,
          p_reason: reason,
          p_request_id: reqId,
        });
        toast('اتعكس', 'ok');
        onDone();
      }}
    />
  );
}

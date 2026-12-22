import { useRef } from 'react';
import { supabase } from '../../lib/supabase';
import { rpc, unwrap } from '../../lib/rpc';
import { useQuery } from '../../lib/useQuery';
import { useToast } from '../../components/Toast';
import { ConfirmWithReason } from '../../components/ConfirmWithReason';

export const METHOD_LABEL: Record<string, string> = {
  cash: 'كاش',
  bank_transfer: 'تحويل بنكي',
  instapay: 'إنستاباي',
  wallet: 'محفظة',
  cheque: 'شيك',
};
export const METHOD_OPTIONS = Object.entries(METHOD_LABEL).map(
  ([value, label]) => ({ value, label }),
);
export const DOC_LABEL: Record<string, string> = {
  client_receipt: 'إيصال',
  client_refund: 'رد مبلغ',
};
export const CHEQUE_LABEL: Record<string, string> = {
  pending: 'لسه ما اتحصّلش',
  cleared: 'اتحصّل',
  bounced: 'مرتد',
  cancelled: 'ملغي',
};
export const CHEQUE_TONE: Record<string, 'warn' | 'ok' | 'danger' | 'neutral'> =
  {
    pending: 'warn',
    cleared: 'ok',
    bounced: 'danger',
    cancelled: 'neutral',
  };

/** Money from the database arrives as a JS number of piasters (safe below 2^53); convert at the edge. */
export const big = (n: number | null | undefined): bigint => BigInt(n ?? 0);

export function useCashAccounts() {
  return useQuery(
    () =>
      unwrap<{ id: string; name: string; is_active: boolean }[]>(
        supabase
          .from('cash_accounts')
          .select('id,name,is_active')
          .eq('is_active', true)
          .order('name'),
      ),
    [],
  );
}

/** Reason dialog for one RPC. Mount it only while open: the request id lives as long as the dialog, so a retry reuses it. */
export function ReasonRpc({
  title,
  confirmLabel,
  fn,
  args,
  danger,
  onClose,
  onDone,
}: {
  title: string;
  confirmLabel: string;
  fn: string;
  args: Record<string, unknown>;
  danger?: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const rid = useRef(crypto.randomUUID());
  const toast = useToast();
  return (
    <ConfirmWithReason
      open
      title={title}
      confirmLabel={confirmLabel}
      danger={danger}
      onClose={onClose}
      onConfirm={async (reason) => {
        await rpc(fn, { ...args, p_reason: reason, p_request_id: rid.current });
        toast('تم');
        onDone();
        onClose();
      }}
    />
  );
}

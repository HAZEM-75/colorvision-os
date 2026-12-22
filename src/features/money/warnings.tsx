import { useState } from 'react';
import { toAppError } from '../../lib/errors';
import { ConfirmWithReason } from '../../components/ConfirmWithReason';

const WARNING_AR: Record<string, string> = {
  duplicate_amount_day: 'في مستند بنفس العميل والمبلغ واليوم',
  duplicate_bill_reference: 'المورد عنده فاتورة بنفس الرقم',
  cash_below_zero: 'الحساب النقدي هيبقى رصيده أقل من صفر',
  custody_overspend: 'التسوية أكبر من رصيد العهدة، والشركة هتبقى مدينة للموظف',
};

/** Warning codes of a `warning_reason_required` error, or null for any other error. */
export function warningCodes(e: unknown): string[] | null {
  const raw = toAppError(e).raw ?? '';
  const m = /warning_reason_required:\s*([a-z_,\s]+)/i.exec(raw);
  return m
    ? m[1]!
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean)
    : null;
}

export function warningText(codes: string[]): string {
  return codes.map((c) => WARNING_AR[c] ?? c).join('، ');
}

/**
 * Wraps a posting call that may need `p_warning_reason`. `run(reason)` is called first with undefined; when the
 * database answers with warnings, the dialog asks for a reason and calls `run(reason)` again with the SAME request id.
 */
export function useWarningFlow(
  run: (reason?: string) => Promise<void>,
  onError: (e: unknown) => void,
) {
  const [codes, setCodes] = useState<string[] | null>(null);
  const start = async () => {
    try {
      await run();
    } catch (e) {
      const c = warningCodes(e);
      if (c) setCodes(c);
      else onError(e);
    }
  };
  const dialog = (
    <ConfirmWithReason
      open={codes !== null}
      title="تحذير: محتاج سبب مكتوب"
      description={codes ? warningText(codes) : undefined}
      confirmLabel="سجّل بالسبب"
      onClose={() => setCodes(null)}
      onConfirm={async (reason) => {
        try {
          await run(reason);
          setCodes(null);
        } catch (e) {
          setCodes(null);
          onError(e);
        }
      }}
    />
  );
  return { start, dialog };
}

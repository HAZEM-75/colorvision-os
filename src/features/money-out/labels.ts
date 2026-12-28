import { formatMoney } from '../../lib/money';

export const DOC_TYPE_AR: Record<string, string> = {
  client_receipt: 'إيصال عميل',
  client_refund: 'رد لعميل',
  supplier_bill: 'فاتورة مورد',
  payment: 'دفعة',
  advance: 'سلفة',
  advance_application: 'خصم سلفة',
  contractor_acceptance: 'قبول شغل مقاول',
  retention_release: 'صرف ضمان',
  custody_give: 'تسليم عهدة',
  custody_settlement: 'تسوية عهدة',
  expense: 'مصروف',
  other_income: 'إيراد آخر',
  partner_capital: 'رأس مال شريك',
  partner_withdrawal: 'سحب شريك',
  cash_transfer: 'تحويل بين حسابات',
  deposit_kept: 'عربون محجوز',
};
export const METHOD_AR: Record<string, string> = {
  cash: 'كاش',
  bank_transfer: 'تحويل بنكي',
  instapay: 'إنستاباي',
  wallet: 'محفظة',
  cheque: 'شيك',
};
export const LINE_KIND_AR: Record<string, string> = {
  project_cost: 'تكلفة مشروع',
  operating_expense: 'مصروف تشغيل',
  equipment: 'معدات',
  stock: 'مخزون خامة',
  cash_returned: 'نقدية مرتجعة',
};
export const AGREEMENT_STATE_AR: Record<string, string> = {
  active: 'ساري',
  cancelled: 'ملغي',
};
export const CHEQUE_STATE_AR: Record<string, string> = {
  issued: 'مصدر',
  cleared: 'اتصرف',
  cancelled: 'ملغي',
};

/** bigint columns arrive as numbers or null. */
export const fm = (v: number | string | null | undefined) =>
  formatMoney(BigInt(v ?? 0));
export const opts = (l: { id: string; label: string }[]) =>
  l.map((x) => ({ value: x.id, label: x.label }));

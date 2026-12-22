/** Arabic display labels. State, division and channel codes stay English in the database and in code. */
export type Tone = 'ok' | 'warn' | 'danger' | 'info' | 'neutral';

export const STATE_LABEL: Record<string, string> = {
  draft: 'مسودة',
  preparing: 'قيد الإعداد',
  internal_review: 'مراجعة داخلية',
  sent: 'مُرسل',
  revision_requested: 'مطلوب تعديل',
  accepted: 'مقبول',
  rejected: 'مرفوض',
  expired: 'منتهي',
  converted: 'اتحوّل لمشروع',
  withdrawn: 'العميل سحب العرض',
};
export const STATE_TONE: Record<string, Tone> = {
  draft: 'neutral',
  preparing: 'neutral',
  internal_review: 'info',
  sent: 'info',
  revision_requested: 'warn',
  accepted: 'ok',
  rejected: 'danger',
  expired: 'danger',
  converted: 'ok',
  withdrawn: 'danger',
};
export const EDITABLE_STATES = ['draft', 'preparing', 'internal_review'];

export const DIVISION_LABEL: Record<string, string> = {
  execution: 'التنفيذ',
  printing: 'الطباعة',
  design: 'التصميم',
};
export const DIVISION_OPTIONS = Object.entries(DIVISION_LABEL).map(
  ([value, label]) => ({ value, label }),
);
export const STATE_OPTIONS = Object.entries(STATE_LABEL).map(
  ([value, label]) => ({ value, label }),
);

export const CHANNEL_OPTIONS = [
  { value: 'whatsapp', label: 'واتساب' },
  { value: 'phone', label: 'تليفون' },
  { value: 'email', label: 'إيميل' },
  { value: 'in_person', label: 'مقابلة شخصية' },
  { value: 'other', label: 'أخرى' },
];
export const CHANNEL_LABEL: Record<string, string> = Object.fromEntries(
  CHANNEL_OPTIONS.map((o) => [o.value, o.label]),
);

export const WARNING_LABEL: Record<string, string> = {
  total_below_minimum: 'الإجمالي بعد الخصم أقل من الحد الأدنى للقسم',
  margin_below_minimum: 'هامش الربح أقل من الحد الأدنى للقسم',
  setup_charge_below_minimum: 'رسوم التجهيز أقل من الحد الأدنى للقسم',
  expected_cost_missing: 'التكلفة غير مسجلة',
};

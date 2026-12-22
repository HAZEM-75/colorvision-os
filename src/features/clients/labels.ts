export const STATE_LABEL: Record<string, string> = {
  draft: 'مسودة',
  preparing: 'قيد التجهيز',
  internal_review: 'مراجعة داخلية',
  sent: 'اتبعت للعميل',
  revision_requested: 'العميل طلب تعديل',
  accepted: 'اتقبل',
  rejected: 'اترفض',
  expired: 'انتهى',
  converted: 'اتحوّل لمشروع',
};
export const STATE_TONE: Record<
  string,
  'ok' | 'warn' | 'danger' | 'info' | 'neutral'
> = {
  draft: 'neutral',
  preparing: 'neutral',
  internal_review: 'info',
  sent: 'info',
  revision_requested: 'warn',
  accepted: 'ok',
  converted: 'ok',
  rejected: 'danger',
  expired: 'danger',
};
export type ClientRow = {
  id: string;
  client_number: string;
  name: string;
  contact_name: string | null;
  phone: string | null;
  phone_alt: string | null;
  email: string | null;
  address: string | null;
  category: string | null;
  notes: string | null;
  first_interaction_on: string | null;
  archived_at: string | null;
  archive_reason: string | null;
  quotation_count: number;
  open_quotation_count: number;
  accepted_quotation_count: number;
  rejected_quotation_count: number;
  last_activity_at: string | null;
};

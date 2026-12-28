export type Tone = 'ok' | 'warn' | 'danger' | 'info' | 'neutral';

export const LIFECYCLE_LABEL: Record<string, string> = {
  active: 'شغال',
  completed: 'اتقفل (خلص)',
  closed_with_exception: 'اتقفل باستثناء',
  cancelled: 'ملغي',
};
export const LIFECYCLE_TONE: Record<string, Tone> = {
  active: 'info',
  completed: 'ok',
  closed_with_exception: 'warn',
  cancelled: 'danger',
};
export const PRIORITY_OPTIONS = [
  { value: 'low', label: 'منخفضة' },
  { value: 'normal', label: 'عادية' },
  { value: 'high', label: 'عالية' },
  { value: 'urgent', label: 'عاجلة' },
];
export const PRIORITY_LABEL: Record<string, string> = Object.fromEntries(
  PRIORITY_OPTIONS.map((o) => [o.value, o.label]),
);
export const CO_STATE_LABEL: Record<string, string> = {
  pending: 'منتظر موافقة',
  approved: 'موافق عليه',
  rejected: 'مرفوض',
};
export const CO_STATE_TONE: Record<string, Tone> = {
  pending: 'warn',
  approved: 'ok',
  rejected: 'danger',
};
export const EVENT_LABEL: Record<string, string> = {
  project_created: 'اتعمل المشروع',
  lifecycle_changed: 'تغيّرت حالة المشروع',
  change_order_created: 'أمر تغيير جديد',
  change_order_approved: 'أمر تغيير اتوافق عليه',
  change_order_rejected: 'أمر تغيير اترفض',
};

export type ProjectListRow = {
  id: string;
  project_number: string;
  title: string;
  client_id: string;
  client_name: string;
  division: string;
  deadline: string | null;
  is_overdue: boolean;
  lifecycle: string;
  current_value: number;
};
export type Project = {
  id: string;
  project_number: string;
  client_id: string;
  /** Null for a project that started with the system (opening balances). */
  quotation_id: string | null;
  opening_kind: 'client_balance' | 'open_project' | null;
  division: string;
  title: string;
  description: string | null;
  deadline: string | null;
  priority: string;
  coordinator_id: string | null;
  designer_id: string | null;
  execution_employee_id: string | null;
  client_requirements: string | null;
  technical_specs: string | null;
  notes: string | null;
  lifecycle: string;
  lifecycle_reason: string | null;
  lifecycle_changed_at: string | null;
  created_at: string;
};

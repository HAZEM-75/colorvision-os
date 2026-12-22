import type { Tone } from '../projects/labels';

export type Kind = 'design' | 'printing' | 'execution' | 'general';
export const KIND_LABEL: Record<string, string> = {
  design: 'تصميم',
  printing: 'طباعة',
  execution: 'تنفيذ',
  general: 'مهمة',
};
export const KIND_OPTIONS = Object.entries(KIND_LABEL).map(
  ([value, label]) => ({
    value,
    label,
  }),
);

export const STATE_LABEL: Record<string, string> = {
  draft: 'مسودة',
  ready: 'جاهز',
  in_progress: 'شغال',
  on_hold: 'موقوف',
  pending_review: 'منتظر المراجعة',
  rework: 'محتاج تعديل',
  approved: 'معتمد',
  delivered: 'اتسلّم',
  done: 'خلص',
  cancelled: 'ملغي',
};
export const STATE_TONE: Record<string, Tone> = {
  draft: 'neutral',
  ready: 'info',
  in_progress: 'info',
  on_hold: 'warn',
  pending_review: 'warn',
  rework: 'danger',
  approved: 'ok',
  delivered: 'ok',
  done: 'ok',
  cancelled: 'danger',
};
export const STATE_OPTIONS = Object.entries(STATE_LABEL).map(
  ([value, label]) => ({ value, label }),
);

export const HOLD_OPTIONS = [
  { value: 'materials', label: 'خامات' },
  { value: 'client', label: 'العميل' },
  { value: 'design', label: 'التصميم' },
  { value: 'site', label: 'الموقع' },
  { value: 'other', label: 'أخرى' },
];
export const HOLD_LABEL: Record<string, string> = Object.fromEntries(
  HOLD_OPTIONS.map((o) => [o.value, o.label]),
);

export const ANSWER_LABEL: Record<string, string> = {
  approved: 'العميل وافق',
  changes_requested: 'العميل طلب تعديل',
};

export const SITE_ITEMS: [string, string][] = [
  ['permits', 'التصاريح'],
  ['allowed_hours', 'ساعات العمل المسموحة'],
  ['access_contact', 'جهة الاتصال للدخول'],
  ['equipment', 'المعدات'],
];

/** `permits_missing` -> "التصاريح: ناقص" */
export function warningLabel(w: string): string {
  const [key, kind] = [
    w.replace(/_(missing|expired)$/, ''),
    w.split('_').pop(),
  ];
  const name = SITE_ITEMS.find(([k]) => k === key)?.[1] ?? key;
  return `${name}: ${kind === 'expired' ? 'منتهي' : 'ناقص'}`;
}

/** Manual moves from the contract; `done` from approved only for design or no deliverable (checked by caller). */
export function nextStates(
  state: string,
  kind: string,
  hasDeliverable: boolean,
): string[] {
  const m: Record<string, string[]> = {
    draft: ['ready'],
    ready: ['draft', 'in_progress', 'on_hold'],
    in_progress: ['ready', 'on_hold'],
    on_hold: ['ready', 'in_progress'],
    rework: ['in_progress', 'on_hold'],
    approved: kind === 'design' || !hasDeliverable ? ['done'] : [],
    delivered: ['done'],
    done: kind === 'general' ? ['in_progress'] : [],
    pending_review: [],
    cancelled: [],
  };
  const out = (m[state] ?? []).filter(
    (s) => kind !== 'general' || s !== 'draft',
  );
  if (!['delivered', 'done', 'cancelled'].includes(state))
    out.push('cancelled');
  return out;
}

export type WorkItemRow = {
  id: string;
  kind: string;
  title: string;
  state: string;
  hold_reason: string | null;
  priority: string;
  due_date: string | null;
  is_overdue: boolean;
  project_id: string | null;
  project_number: string | null;
  project_title: string | null;
  client_name: string | null;
  deliverable_id: string | null;
  deliverable_no: number | null;
  deliverable_description: string | null;
  assignee_id: string | null;
  assignee_name: string | null;
  supervisor_id: string | null;
  supervisor_name: string | null;
  contractor_id: string | null;
  reviewer_id: string | null;
  reviewer_name: string | null;
  quantity: number | null;
  is_preflight_confirmed: boolean | null;
  artwork_version_id: string | null;
  requires_qc: boolean;
  site_warnings: string[] | null;
  design_version_no: number | null;
  design_sent_at: string | null;
  design_answer: string | null;
  updated_at: string;
  my_task?: string | null;
};

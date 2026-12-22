/** Maps database / edge-function error codes to clear Arabic messages. Raw messages are never shown. */

export class AppError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

const BY_CODE: Record<string, string> = {
  '42501': 'مفيش عندك صلاحية للعملية دي',
  '23514': 'العملية دي مخالفة لقواعد النظام',
  '23505': 'القيمة دي موجودة قبل كده أو مستخدمة بالفعل',
  '55006': 'العملية دي مش متاحة في الحالة الحالية',
  '22023': 'في بيانات ناقصة أو غير صحيحة',
  P0002: 'العنصر المطلوب غير موجود',
  '23502': 'في حقل مطلوب ناقص',
  '23503': 'البيانات مرتبطة بعنصر غير موجود',
  unauthorized: 'لازم تسجل الدخول الأول',
  forbidden: 'مفيش عندك صلاحية للعملية دي',
  must_change_password: 'لازم تغيّر كلمة المرور الأول',
  last_manager:
    'لازم يفضل مستخدم واحد على الأقل نشط وعنده صلاحية إدارة المستخدمين',
  current_password_wrong: 'كلمة المرور الحالية غلط',
  validation: 'في بيانات ناقصة أو غير صحيحة',
  network: 'مفيش اتصال بالخادم. اتأكد من النت وجرّب تاني',
};

/** More specific wording where the database message carries a recognisable reason (accounting periods etc). */
const BY_HINT: [RegExp, string][] = [
  // clients, quotations, projects (batch A)
  [/client_archived/i, 'العميل ده مؤرشف'],
  [/client_not_archived/i, 'العميل ده مش مؤرشف'],
  [/version_frozen/i, 'النسخة دي اتبعتت واتجمّدت، اعمل نسخة جديدة للتعديل'],
  [/quotation_locked/i, 'مينفعش تغيّر العميل أو القسم بعد أول إرسال'],
  [/illegal_transition/i, 'الحركة دي مش مسموحة في الحالة الحالية'],
  [
    /warning_reason_required/i,
    'في تحذير على السعر، اكتب سبب مكتوب قبل الإرسال',
  ],
  [/no_lines/i, 'مينفعش تحفظ من غير بنود'],
  [/discount_exceeds_subtotal/i, 'الخصم أكبر من إجمالي البنود'],
  [/approved_at_future/i, 'وقت الموافقة مينفعش يكون في المستقبل'],
  [/stale_draft/i, 'حد تاني عدّل المسودة دي. حدّث الصفحة وارجع عدّل'],
  [
    /note_required_after_validity/i,
    'العرض انتهت صلاحيته، لازم تكتب ملاحظة قبل تسجيل الموافقة',
  ],
  [/period_closed/i, 'الشهر مقفول، مينفعش تسجيل بتاريخ فيه'],
  [/lines_invalid/i, 'في بند غير صحيح، راجع البنود'],
  [
    /deliverable_below_delivered/i,
    'الكمية الجديدة أقل من المسلَّم فعلاً أو أقل من صفر',
  ],
  [/deliverable_value_negative/i, 'قيمة البند هتبقى بالسالب'],
  [/contract_value_negative/i, 'قيمة العقد هتبقى بالسالب'],
  [/client_project_mismatch/i, 'العميل مش متطابق مع المشروع'],
  [/change_order_lines_one_per_deliverable/i, 'نفس البند مكرر في أمر التغيير'],
  // work-items (batch B)
  [/work_item_locked/i, 'أمر الشغل مقفول ومينفعش يتعدل'],
  [/preflight_required/i, 'لازم تأكد المواصفات قبل ما الشغل يبدأ'],
  [/preflight_not_applicable/i, 'التأكيد ده للطباعة والتنفيذ بس'],
  [/stale_work_item/i, 'أمر الشغل اتغيّر. حدّث الصفحة وجرّب تاني'],
  [/under_review/i, 'أمر الشغل تحت المراجعة دلوقتي'],
  [/photos_locked|qc_cycle_locked/i, 'الصور أو دورة المراجعة مقفولة'],
  [/design_not_sent/i, 'النسخة لسه ما اتبعتتش للعميل'],
  [/design_version_locked/i, 'النسخة دي اتقفلت ومينفعش تتعدل'],
  [/template_archived/i, 'القالب ده مؤرشف'],
  [/project_not_active/i, 'المشروع مش شغال'],
  [/spec_incomplete/i, 'المواصفات ناقصة: كمّل كل الحقول'],
  [/artwork_not_approved/i, 'نسخة التصميم لسه العميل ما وافقش عليها'],
  [/reviewer_required/i, 'لازم تحدد مراجع'],
  [
    /reviewer_conflict|reviewer_not_allowed/i,
    'المراجع ده مينفعش يراجع الشغل ده',
  ],
  [/supervisor_required/i, 'لازم تحدد مشرف لما يكون في مقاول'],
  [/sent_at_future/i, 'وقت الإرسال مينفعش يكون في المستقبل'],
  [
    /(quantity|spec|checklist|answer)_invalid/i,
    'في بيانات غير صحيحة، راجع الحقول',
  ],
  [/already_converted/i, 'عرض السعر ده اتحوّل لمشروع قبل كده'],
  [
    /entry_has_source_document/i,
    'القيد ده ليه مستند أصلي، بيتعكس من المستند نفسه',
  ],
  [/future_date_not_allowed/i, 'مينفعش تسجيل بتاريخ في المستقبل'],
  [/already closed/i, 'الشهر ده مقفول بالفعل'],
  [/is closed/i, 'الشهر مقفول، مينفعش تسجيل أو تعديل فيه'],
  [
    /not ended|has not ended|before the month ends|month_not_ended/i,
    'الشهر لسه مخلصش، مينفعش يتقفل قبل نهايته',
  ],
  [
    /earlier month|earlier_month|previous month|earlier period/i,
    'في شهر أقدم لسه مفتوح، اقفله الأول',
  ],
  [/only the latest closed period/i, 'ينفع تعيد فتح آخر شهر مقفول بس'],
  [
    /distribution is finalised/i,
    'توزيع الأرباح للشهر ده اتأكد، مينفعش يتفتح تاني',
  ],
  [/period is not closed/i, 'الشهر ده مش مقفول أصلاً'],
  [/reason is required|reason_required/i, 'لازم تكتب السبب'],
  [
    /last active holder|last_manager/i,
    'لازم يفضل مستخدم واحد على الأقل نشط وعنده صلاحية إدارة المستخدمين',
  ],
  [/future/i, 'مينفعش التاريخ يكون في المستقبل'],
  [
    /invalid setting|unknown setting|unknown key/i,
    'الإعداد ده غير معروف أو قيمته غير صحيحة',
  ],
];

const GENERIC = 'حصلت مشكلة غير متوقعة. جرّب تاني، ولو استمرت كلم المسؤول';

export function arabicForCode(
  code: string | undefined,
  message?: string,
): string {
  if (message) {
    const hit = BY_HINT.find(([re]) => re.test(message));
    if (hit) return hit[1];
  }
  return (code && BY_CODE[code]) || GENERIC;
}

/** Normalises anything thrown (PostgrestError, fetch failure, AppError) into an AppError with Arabic text. */
export function toAppError(e: unknown): AppError {
  if (e instanceof AppError) return e;
  if (e instanceof TypeError) return new AppError('network', BY_CODE.network!);
  if (e && typeof e === 'object') {
    const o = e as { code?: unknown; message?: unknown; status?: unknown };
    const code =
      typeof o.code === 'string' && o.code
        ? o.code
        : o.status === 401
          ? 'unauthorized'
          : 'unknown';
    const msg = typeof o.message === 'string' ? o.message : undefined;
    return new AppError(code, arabicForCode(code, msg));
  }
  return new AppError('unknown', GENERIC);
}

export function errorMessage(e: unknown): string {
  return toAppError(e).message;
}

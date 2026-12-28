/** Maps database / edge-function error codes to clear Arabic messages. Raw messages are never shown. */

export class AppError extends Error {
  code: string;
  /** Raw database message, never shown to the user. Used to read warning codes. */
  raw?: string;
  constructor(code: string, message: string, raw?: string) {
    super(message);
    this.code = code;
    this.raw = raw;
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
type Hint = string | ((m: RegExpExecArray) => string);
const BY_HINT: [RegExp, Hint][] = [
  // clients, quotations, projects (batch A)
  [/client_archived/i, 'العميل ده مؤرشف'],
  [/client_not_archived/i, 'العميل ده مش مؤرشف'],
  [/version_frozen/i, 'النسخة دي اتبعتت واتجمّدت، اعمل نسخة جديدة للتعديل'],
  [/quotation_locked/i, 'مينفعش تغيّر العميل أو القسم بعد أول إرسال'],
  [/illegal_transition/i, 'الحركة دي مش مسموحة في الحالة الحالية'],
  [
    /warning_reason_required/i,
    'في تحذير على العملية دي. راجعها، ولو صح اكتب السبب وكمّل',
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
  [/range_invalid/i, 'تاريخ البداية لازم يكون قبل تاريخ النهاية'],
  [/lines_invalid/i, 'في بند غير صحيح، راجع البنود'],
  [
    /deliverable_below_delivered/i,
    'الكمية الجديدة أقل من المسلَّم فعلاً أو أقل من صفر',
  ],
  [/deliverable_value_negative/i, 'قيمة البند هتبقى بالسالب'],
  [/contract_value_negative/i, 'قيمة العقد هتبقى بالسالب'],
  [/client_project_mismatch/i, 'العميل مش متطابق مع المشروع'],
  [/change_order_lines_one_per_deliverable/i, 'نفس البند مكرر في أمر التغيير'],
  // money documents (batch B)
  [/duplicate_reference/i, 'رقم المرجع ده متسجل قبل كده على مستند شغال'],
  [
    /request_id_reused/i,
    'العملية دي اتسجلت قبل كده ببيانات مختلفة. حدّث الصفحة وابدأ من جديد',
  ],
  [/mixed_clients/i, 'كل المشاريع في الإيصال الواحد لازم تكون لنفس العميل'],
  [
    /refund_exceeds_received/i,
    'المبلغ أكبر من اللي العميل دفعه فعلاً في المشروع ده',
  ],
  [/payment_exceeds_payable/i, 'المبلغ أكبر من المستحق. سجّل الزيادة كسلفة'],
  [/advance_exceeded/i, 'المبلغ أكبر من السلفة المتاحة'],
  [/acceptance_exceeds_agreement/i, 'إجمالي الشغل المقبول هيعدّي سعر الاتفاق'],
  [/retention_exceeded/i, 'المبلغ أكبر من الضمان المحجوز'],
  [
    /deduction_too_large|money_documents_deduction/i,
    'الخصم أكبر من المسموح أو سببه مش مكتوب',
  ],
  [
    /equipment_category_required/i,
    'المعدة دي هتتسجل مصروف، اختار تصنيف المصروف',
  ],
  [
    /qc_override_required/i,
    'الجودة لسه ما اعتمدتش الشغل. الدفعة الأخيرة محتاجة سبب مكتوب وصلاحية',
  ],
  [/cash_account_inactive/i, 'الخزنة أو الحساب ده موقوف'],
  [/expense_category_inactive/i, 'تصنيف المصروف ده موقوف'],
  [/transfer_same_account/i, 'مينفعش التحويل لنفس الحساب'],
  [/deliverable_zero_quantity_value/i, 'بند كميته صفر لازم قيمته تبقى صفر'],
  [/money_document(s|_lines)_amount/i, 'المبلغ لازم يكون أكبر من صفر'],
  [/money_documents_method/i, 'طريقة الدفع مش مناسبة للعملية دي'],
  [/money_documents_cheque_number_required/i, 'اكتب رقم الشيك'],
  [/money_documents_cash_account_required/i, 'اختار الخزنة أو الحساب'],
  [/money_documents_cheque/i, 'بيانات الشيك مش صحيحة'],
  [/money_documents_party/i, 'اختار الطرف الصحيح للعملية دي'],
  [/already_reversed/i, 'العملية دي معكوسة بالفعل'],
  [
    /reversal_has_dependents/i,
    'في مستند بعده معتمد عليه، اعكس اللي بعده الأول',
  ],
  [/agreement_cancelled/i, 'اتفاق المقاول ده ملغي'],
  [/agreement_has_documents/i, 'الاتفاق عليه مستندات شغالة، اعكسها الأول'],
  [/document_locked/i, 'المستند بعد التسجيل مبيتعدلش. اعكسه وسجّل واحد جديد'],
  [/description_required/i, 'لازم تكتب وصف'],
  [/cleared_before_document/i, 'تاريخ تحصيل الشيك قبل تاريخ استلامه'],
  // deliveries (batch B)
  [/delivery_exceeds_quantity/i, 'الكمية أكبر من المتبقي للتسليم'],
  [/qc_not_approved/i, 'في بند لسه مستني اعتماد الجودة، مينفعش يتسلم'],
  [
    /qc_in_progress/i,
    'في شغل على البند ده لسه مستني اعتماد الجودة، مينفعش تعفيه من المراجعة',
  ],
  [
    /document_already_paid(?:: reverse (\S+) first)?/i,
    (m) =>
      `المستند ده اتدفع منه. اعكس الدفعة${m[1] ? ` ${m[1]}` : ''} الأول وبعدين اعكسه`,
  ],
  [
    /deposit_was_kept(?:: reverse (\S+) first)?/i,
    (m) =>
      `العربون اتحوّل لإيراد. اعكس${m[1] ? ` ${m[1]}` : ' المستند ده'} الأول وبعدين اعكس التحصيل`,
  ],
  [
    /opening_already_posted/i,
    'في أرصدة افتتاحية مسجّلة بالفعل. اعكسها الأول لو عايز تصحّحها',
  ],
  [
    /open_project_left_out(?:: (.+))?/i,
    (m) =>
      `في شغل جاري من المستند القديم ما اتذكرش${m[1] ? ` (${m[1].trim()})` : ''}. ضيفه في المستند المصحّح`,
  ],
  [/negative_stock/i, 'الكمية المطلوبة أكبر من الموجود في المخزون'],
  [
    /stock_already_used/i,
    'جزء من المخزون ده اتصرف على مشاريع. اعكس الصرف الأول وبعدين المستند',
  ],
  [/return_exceeds_issue/i, 'المرتجع أكبر من الكمية المصروفة'],
  [/unit_cost_required/i, 'مفيش رصيد نسعّر بيه. اكتب قيمة الكمية اللي لقيتها'],
  [/unit_in_use/i, 'مستند بيستخدم الوحدة دي. ضيف وحدة جديدة بدل ما تغيّرها'],
  [/base_unit_locked/i, 'الوحدة الأساسية ما بتتغيرش بعد أول حركة على الخامة'],
  [/project_not_active/i, 'الصرف بيكون على مشروع شغّال بس'],
  [/period_not_closed/i, 'الشهر لازم يكون مقفول الأول'],
  [/distribution_exists/i, 'الشهر ده اتوزّع بالفعل'],
  [
    /earlier_not_distributed(?:: (\d{4}-\d{2}))?/i,
    (m) => `وزّع شهر ${m[1] ?? 'أقدم'} الأول (بالترتيب)`,
  ],
  [/not_latest_distribution/i, 'آخر توزيع بس هو اللي ينفع يتعكس'],
  [/no_partners/i, 'مفيش شريك ليه نسبة في آخر الشهر'],
  [
    /share_in_use/i,
    'توزيع ساري اتحسب بالنسبة دي. اعكس التوزيع الأول أو ضيف نسبة جديدة',
  ],
  [/depreciation_exists/i, 'إهلاك الشهر ده اتحسب بالفعل'],
  [/depreciation_started/i, 'الإهلاك بدأ، مينفعش العمر يتغيّر'],
  [/depreciation_gap/i, 'في شهر قبله ما اتحسبش إهلاكه'],
  [/depreciation_order/i, 'في شهر أحدث اتحسب إهلاكه بالفعل'],
  [/not_latest_run/i, 'آخر تشغيل إهلاك بس هو اللي ينفع يتعكس'],
  [
    /opening_locked/i,
    'شهر بداية التشغيل اتقفل، مينفعش تعكس الأرصدة الافتتاحية',
  ],
  [
    /not_fully_delivered/i,
    'المشروع لسه ما اتسلمش كله. سلّم الباقي أو اقفله باستثناء',
  ],
  [
    /not_settled/i,
    'في رصيد مفتوح لعميل أو مورد أو مقاول. سوّيه أو اقفل المشروع باستثناء',
  ],
  [/project_not_cancelled/i, 'العربون بيتحجز بس لو المشروع ملغي'],
  [/deposit_exceeded/i, 'المبلغ أكبر من العربون المحصّل فعلاً'],
  [/project_deliveries_recipient_required/i, 'اكتب اسم المستلم'],
  // files (batch B)
  [/file_in_use/i, 'الملف مستخدم في مكان تاني، مينفعش يتأرشف'],
  [/file_locked|file_archived/i, 'الملف ده مقفول أو مؤرشف'],
  [/storage_full/i, 'مساحة التخزين خلصت، كلم المسؤول'],
  [
    /file_not_ready|photos_not_confirmed|upload_missing/i,
    'في ملف لسه ما اترفعش بالكامل. استنى أو ارفعه تاني',
  ],
  [/file_type_not_allowed|file_type_mismatch/i, 'نوع الملف ده مش مسموح'],
  [/file_too_large/i, 'الملف أكبر من الحد المسموح'],
  [/size_mismatch|hash_mismatch/i, 'الملف وصل ناقص، ارفعه تاني'],
  [/not_enough_photos/i, 'عدد الصور أقل من المطلوب'],
  [/photo_already_rejected/i, 'الصورة دي اترفضت قبل كده، ارفع صورة جديدة'],
  [/duplicate_photo/i, 'الصورة دي موجودة بالفعل'],
  // work-items (batch B)
  [/not_assigned_reviewer/i, 'المراجعة دي متحددة لمراجع تاني'],
  [/decision_invalid/i, 'اختار قبول أو رفض'],
  [/approval_required/i, 'لازم موافقة العميل الأول'],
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
    for (const [re, text] of BY_HINT) {
      const m = re.exec(message);
      if (m) return typeof text === 'function' ? text(m) : text;
    }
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
    return new AppError(code, arabicForCode(code, msg), msg);
  }
  return new AppError('unknown', GENERIC);
}

export function errorMessage(e: unknown): string {
  return toAppError(e).message;
}

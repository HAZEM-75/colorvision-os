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
  validation: 'في بيانات ناقصة أو غير صحيحة',
  network: 'مفيش اتصال بالخادم. اتأكد من النت وجرّب تاني',
};

/** More specific wording where the database message carries a recognisable reason (accounting periods etc). */
const BY_HINT: [RegExp, string][] = [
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

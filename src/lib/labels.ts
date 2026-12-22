/** Arabic display labels for fixed English codes. Codes stay English in the database. */
export const CAPABILITY_LABELS: Record<string, string> = {
  'users.manage': 'إدارة المستخدمين',
  'settings.manage': 'إدارة الإعدادات',
  'finance.view': 'عرض الحسابات',
  'finance.post': 'تسجيل القيود المالية',
  'finance.reverse': 'عكس القيود',
  'periods.close': 'قفل وفتح الشهور',
  'partners.view': 'عرض بيانات الشركاء',
  'partners.withdraw': 'سحوبات الشركاء',
  'inventory.adjust': 'تسوية المخزون',
  'qc.review': 'مراجعة الجودة',
  'delivery.confirm': 'تأكيد التسليم',
  'project.close_exception': 'إغلاق مشروع باستثناء',
  'contractor.pay_override': 'تجاوز حد دفع المقاول',
};

export const capabilityLabel = (c: string) => CAPABILITY_LABELS[c] ?? c;

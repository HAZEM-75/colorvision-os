export const ACTION_AR: Record<string, string> = {
  insert: 'إضافة',
  update: 'تعديل',
  delete: 'حذف',
};

const ENTITY_AR: Record<string, string> = {
  profiles: 'المستخدمين',
  user_capabilities: 'صلاحيات المستخدمين',
  cash_accounts: 'الخزن والحسابات',
  expense_categories: 'بنود المصروفات',
  partners: 'الشركاء',
  partner_share_versions: 'حصص الشركاء',
  accounting_periods: 'الشهور المحاسبية',
  app_settings: 'الإعدادات',
  journal_entries: 'القيود',
  accounts: 'دليل الحسابات',
  clients: 'العملاء',
  quotations: 'عروض الأسعار',
  projects: 'المشاريع',
};
export const entityLabel = (e: string) => ENTITY_AR[e] ?? e;

export const FIELD_AR: Record<string, string> = {
  id: 'المعرّف',
  name: 'الاسم',
  username: 'اسم المستخدم',
  display_name_ar: 'الاسم بالعربي',
  phone: 'التليفون',
  is_active: 'مفعّل',
  must_change_password: 'لازم يغيّر كلمة المرور',
  created_at: 'تاريخ الإنشاء',
  capability: 'الصلاحية',
  user_id: 'المستخدم',
  sort_order: 'الترتيب',
  notes: 'ملاحظات',
  shares: 'الحصص',
  effective_from: 'يسري من',
  partner_id: 'الشريك',
  period_month: 'الشهر',
  state: 'الحالة',
  closed_at: 'وقت القفل',
  closed_by: 'قفله',
  distribution_finalised: 'التوزيع اتأكد',
  key: 'المفتاح',
  value: 'القيمة',
  updated_at: 'آخر تعديل',
  updated_by: 'عدّله',
};

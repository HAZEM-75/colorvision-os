import { useState } from 'react';
import { PageHeader } from '../../components/PageHeader';
import { NamedList } from './NamedList';
import { CompanyTab } from './CompanyTab';
import { PartnersTab } from './PartnersTab';
import { ValuesTab } from './ValuesTab';
import { BackupTab } from './BackupTab';

const TABS = [
  { id: 'cash', label: 'الخزن والحسابات' },
  { id: 'cat', label: 'بنود المصروفات' },
  { id: 'partners', label: 'الشركاء والحصص' },
  { id: 'company', label: 'بيانات الشركة' },
  { id: 'values', label: 'الجودة والضرائب' },
  { id: 'backup', label: 'النسخ الاحتياطي' },
];

export function SettingsPage() {
  const [tab, setTab] = useState('cash');
  return (
    <>
      <PageHeader title="الإعدادات" />
      <div
        role="tablist"
        aria-label="أقسام الإعدادات"
        className="mb-4 flex gap-1 overflow-x-auto border-b border-line"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls="tabpanel"
            onClick={() => setTab(t.id)}
            className={`min-h-11 whitespace-nowrap border-b-2 px-4 text-sm font-semibold ${tab === t.id ? 'border-brand text-brand' : 'border-transparent text-muted'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'cash' && (
          <NamedList
            table="cash_accounts"
            rpcName="upsert_cash_account"
            noun="حساب"
            empty="مفيش خزن أو حسابات لسه"
          />
        )}
        {tab === 'cat' && (
          <NamedList
            table="expense_categories"
            rpcName="upsert_expense_category"
            noun="بند"
            empty="مفيش بنود مصروفات لسه"
          />
        )}
        {tab === 'partners' && <PartnersTab />}
        {tab === 'company' && <CompanyTab />}
        {tab === 'values' && <ValuesTab />}
        {tab === 'backup' && <BackupTab />}
      </div>
    </>
  );
}

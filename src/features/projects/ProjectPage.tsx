import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { supabase } from '../../lib/supabase';
import { unwrap } from '../../lib/rpc';
import { useQuery } from '../../lib/useQuery';
import { PageHeader } from '../../components/PageHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { LoadingState, ErrorState } from '../../components/States';
import { DIVISION_LABEL } from '../quotations/labels';
import { LIFECYCLE_LABEL, LIFECYCLE_TONE, type Project } from './labels';
import { OverviewTab } from './OverviewTab';
import { ContractTab } from './ContractTab';
import { ChangeOrdersTab } from './ChangeOrdersTab';
import { ActivityTab } from './ActivityTab';
import { WorkItemsTab } from '../work-items/WorkItemsTab';
import { DeliveryTab } from '../money-in/DeliveryTab';
import { AccountingTab } from '../money-in/AccountingTab';
import { StateBadges } from '../money-in/StateBadges';

const TABS = [
  { id: 'overview', label: 'نظرة عامة' },
  { id: 'contract', label: 'العقد' },
  { id: 'changes', label: 'أوامر التغيير' },
  { id: 'work', label: 'أوامر الشغل' },
  { id: 'delivery', label: 'التسليم' },
  { id: 'accounts', label: 'الحسابات' },
  { id: 'activity', label: 'النشاط' },
];

export function ProjectPage() {
  const { id = '' } = useParams();
  const [tab, setTab] = useState('overview');
  const res = useQuery(async () => {
    const project = await unwrap<Project>(
      supabase.from('projects').select('*').eq('id', id).single(),
    );
    const client = await unwrap<{ name: string; client_number: string }>(
      supabase
        .from('clients')
        .select('name,client_number')
        .eq('id', project.client_id)
        .single(),
    );
    // A project that started with the system (opening balances) has no quotation.
    const quotation = project.quotation_id
      ? await unwrap<{ quotation_number: string }>(
          supabase
            .from('quotations')
            .select('quotation_number')
            .eq('id', project.quotation_id)
            .single(),
        )
      : null;
    return { project, client, quotation };
  }, [id]);

  if (res.loading) return <LoadingState />;
  if (res.error || !res.data)
    return (
      <ErrorState
        message={res.error ?? 'المشروع غير موجود'}
        onRetry={res.reload}
      />
    );
  const { project: p, client, quotation } = res.data;

  return (
    <>
      <PageHeader
        title={p.title}
        subtitle={`${p.project_number} · ${DIVISION_LABEL[p.division] ?? p.division}`}
        actions={
          <>
            <StatusBadge tone={LIFECYCLE_TONE[p.lifecycle] ?? 'neutral'}>
              {LIFECYCLE_LABEL[p.lifecycle] ?? p.lifecycle}
            </StatusBadge>
            <StateBadges projectId={p.id} />
            <Link
              className="text-sm font-semibold text-brand underline"
              to={`/exports?project=${p.id}`}
            >
              تقرير Excel
            </Link>
          </>
        }
      />
      <p className="mb-4 text-sm text-muted">
        العميل:{' '}
        <Link
          className="font-semibold text-brand underline"
          to={`/clients/${p.client_id}`}
        >
          {client.name}
        </Link>{' '}
        ·{' '}
        {quotation && p.quotation_id ? (
          <>
            عرض السعر:{' '}
            <Link
              className="ltr font-semibold text-brand underline"
              to={`/quotations/${p.quotation_id}`}
            >
              {quotation.quotation_number}
            </Link>
          </>
        ) : (
          <span className="font-semibold">
            {p.opening_kind === 'client_balance'
              ? 'رصيد افتتاحي: مديونية سابقة من قبل بدء النظام'
              : 'شغل كان شغّال قبل بدء النظام (من غير عرض سعر)'}
          </span>
        )}
      </p>
      <div
        role="tablist"
        aria-label="أقسام المشروع"
        className="mb-4 flex gap-1 overflow-x-auto border-b border-line"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls="tabpanel"
            onClick={() => setTab(t.id)}
            className={`min-h-10 whitespace-nowrap px-4 py-2 text-sm font-semibold ${
              tab === t.id
                ? 'border-b-2 border-brand text-brand'
                : 'text-muted hover:text-ink'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'overview' && (
          <OverviewTab project={p} onChanged={res.reload} />
        )}
        {tab === 'contract' && <ContractTab project={p} />}
        {tab === 'changes' && (
          <ChangeOrdersTab project={p} onChanged={res.reload} />
        )}
        {tab === 'work' && <WorkItemsTab project={p} />}
        {tab === 'delivery' && (
          <DeliveryTab project={p} onChanged={res.reload} />
        )}
        {tab === 'accounts' && (
          <AccountingTab project={p} onChanged={res.reload} />
        )}
        {tab === 'activity' && <ActivityTab projectId={p.id} />}
      </div>
    </>
  );
}

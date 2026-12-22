import { useState } from 'react';
import { useNavigate } from 'react-router';
import { supabase } from '../../lib/supabase';
import { rpc, unwrap } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { useQuery } from '../../lib/useQuery';
import { useToast } from '../../components/Toast';
import { PageHeader } from '../../components/PageHeader';
import { DataTable } from '../../components/DataTable';
import { FilterBar } from '../../components/FilterBar';
import { Select } from '../../components/Field';
import { StatusBadge } from '../../components/StatusBadge';
import { Button } from '../../components/Button';
import { DIVISION_LABEL, DIVISION_OPTIONS } from '../quotations/labels';

type T = {
  id: string;
  name: string;
  division: string | null;
  description: string | null;
  archived_at: string | null;
};

export function JobTemplatesPage() {
  const nav = useNavigate();
  const toast = useToast();
  const [status, setStatus] = useState('active');
  const [division, setDivision] = useState('');
  const res = useQuery(async () => {
    let q = supabase.from('job_templates').select('*').order('name');
    if (status === 'active') q = q.is('archived_at', null);
    if (status === 'archived') q = q.not('archived_at', 'is', null);
    if (division) q = q.eq('division', division);
    return unwrap<T[]>(q);
  }, [status, division]);

  const toggle = async (t: T) => {
    try {
      await rpc('archive_job_template', {
        p_template_id: t.id,
        p_archived: !t.archived_at,
      });
      toast(t.archived_at ? 'تم إرجاع القالب' : 'تمت الأرشفة');
      res.reload();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <>
      <PageHeader
        title="قوالب الشغل"
        subtitle="قوالب جاهزة بالبنود والتكلفة المتوقعة. استخدامها في المشاريع جاي في مرحلة لاحقة."
        actions={
          <Button onClick={() => nav('/settings/job-templates/new')}>
            قالب جديد
          </Button>
        }
      />
      <FilterBar>
        <Select
          label="الحالة"
          value={status}
          onChange={setStatus}
          options={[
            { value: 'active', label: 'شغال' },
            { value: 'archived', label: 'مؤرشف' },
            { value: 'all', label: 'الكل' },
          ]}
        />
        <Select
          label="القسم"
          value={division}
          placeholder="كل الأقسام"
          onChange={setDivision}
          options={DIVISION_OPTIONS}
        />
      </FilterBar>
      <DataTable
        columns={[
          {
            key: 'n',
            header: 'القالب',
            render: (t) => (
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{t.name}</span>
                {t.archived_at && (
                  <StatusBadge tone="danger">مؤرشف</StatusBadge>
                )}
              </span>
            ),
          },
          {
            key: 'd',
            header: 'القسم',
            render: (t) =>
              t.division ? (DIVISION_LABEL[t.division] ?? t.division) : '—',
          },
          { key: 'x', header: 'الوصف', render: (t) => t.description ?? '—' },
          {
            key: 'a',
            header: '',
            render: (t) => (
              <span className="flex gap-2" onClick={(e) => e.stopPropagation()}>
                {!t.archived_at && (
                  <Button
                    variant="secondary"
                    onClick={() => nav(`/settings/job-templates/${t.id}`)}
                  >
                    تعديل
                  </Button>
                )}
                <Button variant="ghost" onClick={() => toggle(t)}>
                  {t.archived_at ? 'إرجاع' : 'أرشفة'}
                </Button>
              </span>
            ),
          },
        ]}
        rows={res.data ?? []}
        rowKey={(t) => t.id}
        loading={res.loading}
        error={res.error}
        onRetry={res.reload}
        emptyTitle="مفيش قوالب"
        emptyHint="اضغط «قالب جديد» للبداية."
        page={0}
        pageSize={1000}
        total={res.data?.length ?? 0}
        onPageChange={() => undefined}
      />
    </>
  );
}

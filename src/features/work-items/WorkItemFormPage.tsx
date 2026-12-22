import { useNavigate, useSearchParams } from 'react-router';
import { PageHeader } from '../../components/PageHeader';
import { EMPTY_FORM, WorkItemForm } from './WorkItemForm';

export function WorkItemFormPage() {
  const nav = useNavigate();
  const [sp] = useSearchParams();
  return (
    <>
      <PageHeader title="أمر شغل جديد" />
      <WorkItemForm
        init={{
          ...EMPTY_FORM,
          kind: sp.get('kind') ?? 'general',
          project_id: sp.get('project') ?? '',
        }}
        onSaved={(id) => nav(`/work-items/${id}`)}
        onCancel={() => nav(-1)}
      />
    </>
  );
}

import { useState } from 'react';
import { Link } from 'react-router';
import { supabase } from '../../lib/supabase';
import { rpc } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { useQuery } from '../../lib/useQuery';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { Select } from '../../components/Field';
import { useToast } from '../../components/Toast';
import type { Project } from '../projects/labels';
import { WorkItemsList } from './WorkItemsList';

/** Project tab: its work items, create, and apply a job template. */
export function WorkItemsTab({ project }: { project: Project }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [tpl, setTpl] = useState('');
  const [del, setDel] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);
  const active = project.lifecycle === 'active';

  const opts = useQuery(async () => {
    const [t, d] = await Promise.all([
      supabase
        .from('job_templates')
        .select('id,name')
        .is('archived_at', null)
        .order('name'),
      supabase
        .from('project_deliverables')
        .select('id,deliverable_no,description')
        .eq('project_id', project.id)
        .order('deliverable_no'),
    ]);
    return { t: t.data ?? [], d: d.data ?? [] };
  }, [project.id]);

  const apply = async () => {
    setBusy(true);
    setErr('');
    try {
      const ids = await rpc<string[]>('apply_job_template', {
        p_project_id: project.id,
        p_template_id: tpl,
        p_deliverable_id: del || null,
      });
      toast(`اتعمل ${ids.length} أمر شغل`, 'ok');
      setOpen(false);
      setTick((t) => t + 1);
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {active && (
        <div className="mb-3 flex flex-wrap gap-2">
          <Link to={`/work-items/new?project=${project.id}`}>
            <Button>أمر شغل جديد</Button>
          </Link>
          <Button variant="secondary" onClick={() => setOpen(true)}>
            تطبيق قالب شغل
          </Button>
        </div>
      )}
      <WorkItemsList key={tick} projectId={project.id} />
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="تطبيق قالب شغل"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              إلغاء
            </Button>
            <Button disabled={busy || !tpl} onClick={apply}>
              تطبيق
            </Button>
          </>
        }
      >
        <p className="mb-3 text-sm text-muted">
          تطبيق نفس القالب مرتين بيعمل الأوامر مرتين.
        </p>
        <Select
          label="القالب"
          value={tpl}
          placeholder="اختار"
          onChange={setTpl}
          options={(opts.data?.t ?? []).map((t) => ({
            value: t.id,
            label: t.name,
          }))}
          required
        />
        <Select
          label="بند العقد"
          value={del}
          placeholder="من غير ربط ببند"
          onChange={setDel}
          options={(opts.data?.d ?? []).map((d) => ({
            value: d.id,
            label: `${d.deliverable_no}. ${d.description}`,
          }))}
        />
        {err && (
          <p role="alert" className="text-sm text-danger">
            {err}
          </p>
        )}
      </Dialog>
    </>
  );
}

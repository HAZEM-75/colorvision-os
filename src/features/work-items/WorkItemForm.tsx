import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { rpc } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { useQuery } from '../../lib/useQuery';
import { Button } from '../../components/Button';
import { DateField, Select, TextArea, TextInput } from '../../components/Field';
import { PRIORITY_OPTIONS } from '../projects/labels';
import { KIND_OPTIONS } from './labels';
import { useLookups } from './lookups';

export type FormInit = {
  kind: string;
  title: string;
  project_id: string;
  deliverable_id: string;
  description: string;
  notes: string;
  location: string;
  priority: string;
  due_date: string;
  assignee_id: string;
  supervisor_id: string;
  contractor_id: string;
  reviewer_id: string;
};
export const EMPTY_FORM: FormInit = {
  kind: 'general',
  title: '',
  project_id: '',
  deliverable_id: '',
  description: '',
  notes: '',
  location: '',
  priority: 'normal',
  due_date: '',
  assignee_id: '',
  supervisor_id: '',
  contractor_id: '',
  reviewer_id: '',
};
const n = (s: string) => s.trim() || null;

/** Create (workItemId absent) or edit (update_work_item replaces all: every field is sent). */
export function WorkItemForm({
  init,
  workItemId,
  onSaved,
  onCancel,
}: {
  init: FormInit;
  workItemId?: string;
  onSaved: (id: string) => void;
  onCancel?: () => void;
}) {
  const [f, setF] = useState(init);
  const [qty, setQty] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const { users, contractors } = useLookups();
  const set = (k: keyof FormInit) => (v: string) =>
    setF((o) => ({ ...o, [k]: v }));
  const editing = !!workItemId;

  const projects = useQuery(async () => {
    const { data } = await supabase
      .from('projects_list')
      .select('id,project_number,title')
      .eq('lifecycle', 'active')
      .order('created_at', { ascending: false });
    return data ?? [];
  }, []);
  const dels = useQuery(async () => {
    if (!f.project_id) return [];
    const { data } = await supabase
      .from('project_deliverables')
      .select('id,deliverable_no,description,quantity')
      .eq('project_id', f.project_id)
      .order('deliverable_no');
    return data ?? [];
  }, [f.project_id]);

  const needsQty = f.kind === 'printing' || f.kind === 'execution';
  const submit = async () => {
    if (!f.title.trim()) return setErr('اكتب عنوان أمر الشغل');
    if (f.kind !== 'general' && !f.project_id) return setErr('اختار المشروع');
    if (f.contractor_id && !f.supervisor_id)
      return setErr('لازم تحدد مشرف لما يكون في مقاول');
    setBusy(true);
    setErr('');
    try {
      const base = {
        p_title: f.title.trim(),
        p_deliverable_id: n(f.deliverable_id),
        p_description: n(f.description),
        p_notes: n(f.notes),
        p_location: n(f.location),
        p_priority: f.priority,
        p_due_date: n(f.due_date),
        p_assignee_id: n(f.assignee_id),
        p_supervisor_id: n(f.supervisor_id),
        p_contractor_id: n(f.contractor_id),
      };
      if (editing) {
        await rpc('update_work_item', { p_work_item_id: workItemId, ...base });
        onSaved(workItemId);
      } else {
        const q = qty.trim() ? Number(qty) : null;
        if (q !== null && !(q > 0)) return setErr('الكمية غير صحيحة');
        const id = await rpc<string>('create_work_item', {
          p_kind: f.kind,
          p_project_id: n(f.project_id),
          p_reviewer_id: n(f.reviewer_id),
          p_quantity: needsQty ? q : null,
          ...base,
        });
        onSaved(id);
      }
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl">
      {!editing && (
        <>
          <Select
            label="النوع"
            value={f.kind}
            onChange={set('kind')}
            options={KIND_OPTIONS}
          />
          <Select
            label="المشروع"
            value={f.project_id}
            placeholder={
              f.kind === 'general' ? 'من غير مشروع' : 'اختار المشروع'
            }
            onChange={(v) =>
              setF((o) => ({ ...o, project_id: v, deliverable_id: '' }))
            }
            options={(projects.data ?? []).map((p) => ({
              value: p.id as string,
              label: `${p.project_number} · ${p.title}`,
            }))}
          />
        </>
      )}
      <TextInput
        label="العنوان"
        value={f.title}
        onChange={set('title')}
        required
      />
      {f.project_id && (
        <Select
          label="بند العقد"
          value={f.deliverable_id}
          placeholder="من غير ربط ببند"
          onChange={set('deliverable_id')}
          options={(dels.data ?? []).map((d) => ({
            value: d.id as string,
            label: `${d.deliverable_no}. ${d.description} (${d.quantity})`,
          }))}
        />
      )}
      {!editing && needsQty && (
        <TextInput
          label="الكمية"
          value={qty}
          onChange={setQty}
          inputMode="decimal"
          ltr
          hint="لو سيبتها فاضية بتاخد كمية بند العقد"
        />
      )}
      <TextArea
        label="الوصف"
        value={f.description}
        onChange={set('description')}
      />
      <TextInput label="الموقع" value={f.location} onChange={set('location')} />
      <Select
        label="الأولوية"
        value={f.priority}
        onChange={set('priority')}
        options={PRIORITY_OPTIONS}
      />
      <DateField label="الموعد" value={f.due_date} onChange={set('due_date')} />
      <Select
        label="المسؤول"
        value={f.assignee_id}
        placeholder="غير محدد"
        onChange={set('assignee_id')}
        options={users}
      />
      <Select
        label="المشرف"
        value={f.supervisor_id}
        placeholder="غير محدد"
        onChange={set('supervisor_id')}
        options={users}
      />
      <Select
        label="المقاول"
        value={f.contractor_id}
        placeholder="مفيش"
        onChange={set('contractor_id')}
        options={contractors}
      />
      {!editing && (
        <Select
          label="المراجع"
          value={f.reviewer_id}
          placeholder="غير محدد"
          onChange={set('reviewer_id')}
          options={users}
        />
      )}
      <TextArea label="ملاحظات" value={f.notes} onChange={set('notes')} />
      {err && (
        <p role="alert" className="mb-3 text-sm text-danger">
          {err}
        </p>
      )}
      <div className="flex gap-2">
        <Button disabled={busy} onClick={submit}>
          {editing ? 'حفظ' : 'إنشاء أمر الشغل'}
        </Button>
        {onCancel && (
          <Button variant="secondary" onClick={onCancel}>
            إلغاء
          </Button>
        )}
      </div>
    </div>
  );
}

import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { rpc, unwrap } from '../../lib/rpc';
import { errorMessage, toAppError } from '../../lib/errors';
import { formatDate, formatDateTime } from '../../lib/dates';
import { useAuth } from '../../lib/auth';
import { useQuery } from '../../lib/useQuery';
import { useToast } from '../../components/Toast';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { ConfirmWithReason } from '../../components/ConfirmWithReason';
import { DateField, Select, TextArea, TextInput } from '../../components/Field';
import { PRIORITY_LABEL, PRIORITY_OPTIONS, type Project } from './labels';

type Person = { id: string; display_name_ar: string; is_active: boolean };
type Move = {
  to: string;
  label: string;
  reason: 'none' | 'required';
  danger?: boolean;
  cap?: boolean;
};

const MOVES: Record<string, Move[]> = {
  active: [
    { to: 'completed', label: 'إنهاء المشروع', reason: 'none' },
    {
      to: 'closed_with_exception',
      label: 'قفل باستثناء',
      reason: 'required',
      cap: true,
    },
    {
      to: 'cancelled',
      label: 'إلغاء المشروع',
      reason: 'required',
      danger: true,
    },
  ],
  completed: [{ to: 'active', label: 'إعادة فتح', reason: 'required' }],
  closed_with_exception: [
    { to: 'active', label: 'إعادة فتح', reason: 'required', cap: true },
  ],
  cancelled: [],
};

export function OverviewTab({
  project: p,
  onChanged,
}: {
  project: Project;
  onChanged: () => void;
}) {
  const { can } = useAuth();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [move, setMove] = useState<Move | null>(null);
  const people = useQuery(
    () =>
      unwrap<Person[]>(
        supabase.from('profiles').select('id,display_name_ar,is_active'),
      ),
    [],
  );
  const name = (id: string | null) =>
    id ? (people.data?.find((x) => x.id === id)?.display_name_ar ?? '…') : null;
  const active = p.lifecycle === 'active';
  const moves = (MOVES[p.lifecycle] ?? []).filter(
    (m) => !m.cap || can('project.close_exception'),
  );

  const row = (label: string, v: string | null) => (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="whitespace-pre-line break-words text-sm font-semibold">
        {v || '—'}
      </dd>
    </div>
  );

  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2">
        {active && (
          <Button onClick={() => setEditing(true)}>تعديل البيانات</Button>
        )}
        {moves.map((m) => (
          <Button
            key={m.to + m.label}
            variant={m.danger ? 'danger' : 'secondary'}
            onClick={() => setMove(m)}
          >
            {m.label}
          </Button>
        ))}
      </div>
      {!active && (
        <div
          role="status"
          className="mb-4 rounded-card border border-line bg-bg p-3 text-sm"
        >
          المشروع مش شغال، فمينفعش تعدّل بياناته أو أوامر التغيير فيه.
          {p.lifecycle_reason && <> السبب: {p.lifecycle_reason}</>}
        </div>
      )}
      <section className="rounded-card border border-line bg-surface p-4">
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {row('الأولوية', PRIORITY_LABEL[p.priority] ?? p.priority)}
          {row('الموعد النهائي', p.deadline ? formatDate(p.deadline) : null)}
          {row('اتعمل في', formatDateTime(p.created_at))}
          {row('المنسّق', name(p.coordinator_id))}
          {row('المصمم', name(p.designer_id))}
          {row('موظف التنفيذ', name(p.execution_employee_id))}
          {row('الوصف', p.description)}
          {row('طلبات العميل', p.client_requirements)}
          {row('المواصفات الفنية', p.technical_specs)}
          {row('ملاحظات', p.notes)}
        </dl>
      </section>

      {editing && (
        <EditDialog
          project={p}
          people={people.data ?? []}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            toast('تم الحفظ');
            onChanged();
          }}
        />
      )}
      {move && move.reason === 'required' && (
        <ConfirmWithReason
          open
          title={move.label}
          confirmLabel={move.label}
          danger={move.danger}
          onClose={() => setMove(null)}
          onConfirm={async (reason) => {
            await rpc('set_project_lifecycle', {
              p_project_id: p.id,
              p_to: move.to,
              p_reason: reason,
            });
            toast('تم');
            onChanged();
          }}
        />
      )}
      {move && move.reason === 'none' && (
        <CompleteDialog
          onClose={() => setMove(null)}
          canException={can('project.close_exception')}
          onConfirm={async (reason, to) => {
            await rpc('set_project_lifecycle', {
              p_project_id: p.id,
              p_to: to,
              p_reason: reason || null,
            });
            toast('تم');
            onChanged();
          }}
        />
      )}
    </>
  );
}

function CompleteDialog({
  onClose,
  onConfirm,
  canException,
}: {
  onClose: () => void;
  onConfirm: (reason: string, to: string) => Promise<void>;
  canException: boolean;
}) {
  const [reason, setReason] = useState('');
  const [blocked, setBlocked] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (to: string) => {
    if (to !== 'completed' && !reason.trim())
      return setErr('اكتب السبب عشان تقفل باستثناء');
    setBusy(true);
    try {
      await onConfirm(reason.trim(), to);
      onClose();
    } catch (e) {
      const raw = toAppError(e).raw ?? '';
      const hint = /not_fully_delivered/.test(raw)
        ? 'not_fully_delivered'
        : /not_settled/.test(raw)
          ? 'not_settled'
          : null;
      setBlocked(hint);
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title="إنهاء المشروع"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button disabled={busy} onClick={() => run('completed')}>
            إنهاء
          </Button>
          {blocked && canException && (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => run('closed_with_exception')}
            >
              قفل باستثناء
            </Button>
          )}
        </>
      }
    >
      <TextArea
        label="ملاحظة (اختياري)"
        value={reason}
        onChange={setReason}
        error={err}
      />
      {blocked && (
        <p role="status" className="text-sm">
          {blocked === 'not_fully_delivered'
            ? 'المشروع فيه بنود لسه ما اتسلمتش بالكامل.'
            : 'في رصيد مفتوح لعميل أو مورد أو مقاول.'}{' '}
          {canException
            ? 'لو عايز تقفله برضه، اكتب السبب فوق واختار "قفل باستثناء".'
            : 'قفل باستثناء محتاج صلاحية مش عندك.'}
        </p>
      )}
    </Dialog>
  );
}

function EditDialog({
  project: p,
  people,
  onClose,
  onSaved,
}: {
  project: Project;
  people: Person[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [f, setF] = useState({
    title: p.title,
    description: p.description ?? '',
    deadline: p.deadline ?? '',
    priority: p.priority,
    coordinator: p.coordinator_id ?? '',
    designer: p.designer_id ?? '',
    exec: p.execution_employee_id ?? '',
    req: p.client_requirements ?? '',
    tech: p.technical_specs ?? '',
    notes: p.notes ?? '',
  });
  const set = (k: keyof typeof f) => (v: string) =>
    setF((o) => ({ ...o, [k]: v }));
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const opts = people.map((x) => ({
    value: x.id,
    label: x.display_name_ar + (x.is_active ? '' : ' (موقوف)'),
  }));

  const save = async () => {
    if (!f.title.trim()) return setErr('اكتب عنوان المشروع');
    setBusy(true);
    setErr('');
    try {
      await rpc('update_project', {
        p_project_id: p.id,
        p_title: f.title.trim(),
        p_description: f.description.trim() || null,
        p_deadline: f.deadline || null,
        p_priority: f.priority,
        p_coordinator_id: f.coordinator || null,
        p_designer_id: f.designer || null,
        p_execution_employee_id: f.exec || null,
        p_client_requirements: f.req.trim() || null,
        p_technical_specs: f.tech.trim() || null,
        p_notes: f.notes.trim() || null,
      });
      onSaved();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="تعديل بيانات المشروع"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button disabled={busy} onClick={save}>
            حفظ
          </Button>
        </>
      }
    >
      <p className="mb-3 text-xs text-muted">العقد وبنوده مش بتتغير من هنا.</p>
      <TextInput
        label="العنوان"
        value={f.title}
        onChange={set('title')}
        required
      />
      <TextArea
        label="الوصف"
        value={f.description}
        onChange={set('description')}
      />
      <DateField
        label="الموعد النهائي"
        value={f.deadline}
        onChange={set('deadline')}
      />
      <Select
        label="الأولوية"
        value={f.priority}
        onChange={set('priority')}
        options={PRIORITY_OPTIONS}
      />
      <Select
        label="المنسّق"
        value={f.coordinator}
        onChange={set('coordinator')}
        options={opts}
        placeholder="—"
      />
      <Select
        label="المصمم"
        value={f.designer}
        onChange={set('designer')}
        options={opts}
        placeholder="—"
      />
      <Select
        label="موظف التنفيذ"
        value={f.exec}
        onChange={set('exec')}
        options={opts}
        placeholder="—"
      />
      <TextArea label="طلبات العميل" value={f.req} onChange={set('req')} />
      <TextArea
        label="المواصفات الفنية"
        value={f.tech}
        onChange={set('tech')}
      />
      <TextArea label="ملاحظات" value={f.notes} onChange={set('notes')} />
      {err && (
        <p role="alert" className="text-sm text-danger">
          {err}
        </p>
      )}
    </Dialog>
  );
}

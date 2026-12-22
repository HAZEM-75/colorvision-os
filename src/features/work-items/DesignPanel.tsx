import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { rpc } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { formatDateTime } from '../../lib/dates';
import { useQuery } from '../../lib/useQuery';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { DataTable } from '../../components/DataTable';
import { Select, TextArea, TextInput } from '../../components/Field';
import { StatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../components/Toast';
import { CHANNEL_OPTIONS } from '../quotations/labels';
import { ANSWER_LABEL } from './labels';

type Version = {
  id: string;
  version_no: number;
  external_link: string | null;
  checksum: string | null;
  note: string | null;
  sent_at: string | null;
  client_answer: string | null;
  answered_at: string | null;
  answer_note: string | null;
  preview_file_id: string | null;
};
const isUrl = (s: string) => /^https?:\/\//i.test(s);

/** Design versions: what was sent, when, the client's answer. Source files stay on external storage. */
export function DesignPanel({
  workItemId,
  onChanged,
}: {
  workItemId: string;
  onChanged: () => void;
}) {
  const toast = useToast();
  const res = useQuery(async () => {
    const { data, error } = await supabase
      .from('design_versions')
      .select('*')
      .eq('work_item_id', workItemId)
      .order('version_no', { ascending: false });
    if (error) throw error;
    return (data ?? []) as unknown as Version[];
  }, [workItemId]);
  const [dlg, setDlg] = useState<'add' | Version | null>(null);
  const [link, setLink] = useState('');
  const [sum, setSum] = useState('');
  const [note, setNote] = useState('');
  const [answer, setAnswer] = useState('approved');
  const [channel, setChannel] = useState('');
  const [contact, setContact] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const done = (msg: string) => {
    toast(msg, 'ok');
    setDlg(null);
    setLink('');
    setSum('');
    setNote('');
    setChannel('');
    setContact('');
    res.reload();
    onChanged();
  };
  const run = async (fn: () => Promise<void>, msg: string) => {
    setBusy(true);
    setErr('');
    try {
      await fn();
      done(msg);
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const open = (d: 'add' | Version) => {
    setErr('');
    setDlg(d);
  };

  const add = () =>
    link.trim()
      ? run(
          () =>
            rpc('add_design_version', {
              p_work_item_id: workItemId,
              p_external_link: link.trim(),
              p_checksum: sum.trim() || null,
              p_note: note.trim() || null,
            }),
          'اتضافت النسخة',
        )
      : setErr('اكتب رابط أو مسار الملف الأصلي');
  const sent = (v: Version) =>
    run(
      () => rpc('record_design_sent', { p_version_id: v.id }),
      'اتسجل إن النسخة اتبعتت',
    );
  const answerIt = (v: Version) => {
    if (answer === 'approved' && (!channel || !contact.trim()))
      return setErr('اختار وسيلة التواصل واكتب اسم اللي وافق');
    if (answer === 'changes_requested' && !note.trim())
      return setErr('اكتب التعديلات المطلوبة');
    return run(
      () =>
        rpc('record_design_answer', {
          p_version_id: v.id,
          p_answer: answer,
          p_channel: channel || null,
          p_contact_name: contact.trim() || null,
          p_note: note.trim() || null,
        }),
      'اتسجل رد العميل',
    );
  };

  return (
    <section className="mb-6">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-bold">نسخ التصميم</h2>
        <Button variant="secondary" onClick={() => open('add')}>
          نسخة جديدة
        </Button>
      </div>
      <DataTable
        columns={[
          {
            key: 'n',
            header: 'النسخة',
            render: (v) => (
              <span className="font-semibold">{v.version_no}</span>
            ),
          },
          {
            key: 'l',
            header: 'الملف الأصلي',
            render: (v) =>
              !v.external_link ? (
                v.preview_file_id ? (
                  'معاينة فقط'
                ) : (
                  '—'
                )
              ) : isUrl(v.external_link) ? (
                <a
                  className="ltr text-brand underline"
                  href={v.external_link}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  فتح الرابط
                </a>
              ) : (
                <span className="ltr">{v.external_link}</span>
              ),
          },
          {
            key: 's',
            header: 'الإرسال',
            render: (v) =>
              v.sent_at ? (
                formatDateTime(v.sent_at)
              ) : (
                <Button variant="ghost" onClick={() => sent(v)} disabled={busy}>
                  سجّل الإرسال
                </Button>
              ),
          },
          {
            key: 'a',
            header: 'رد العميل',
            render: (v) =>
              v.client_answer ? (
                <span>
                  <StatusBadge
                    tone={v.client_answer === 'approved' ? 'ok' : 'warn'}
                  >
                    {ANSWER_LABEL[v.client_answer] ?? v.client_answer}
                  </StatusBadge>{' '}
                  {formatDateTime(v.answered_at)}
                  {v.answer_note && (
                    <span className="block text-xs text-muted">
                      {v.answer_note}
                    </span>
                  )}
                </span>
              ) : v.sent_at ? (
                <Button variant="ghost" onClick={() => open(v)}>
                  سجّل الرد
                </Button>
              ) : (
                '—'
              ),
          },
        ]}
        rows={res.data ?? []}
        rowKey={(v) => v.id}
        loading={res.loading}
        error={res.error}
        onRetry={res.reload}
        emptyTitle="لسه مفيش نسخ"
        emptyHint="ضيف أول نسخة برابط الملف الأصلي."
        page={0}
        pageSize={1000}
        total={res.data?.length ?? 0}
        onPageChange={() => {}}
      />
      <Dialog
        open={dlg === 'add'}
        onClose={() => setDlg(null)}
        title="نسخة تصميم جديدة"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDlg(null)}>
              إلغاء
            </Button>
            <Button disabled={busy} onClick={add}>
              إضافة
            </Button>
          </>
        }
      >
        <TextInput
          label="رابط أو مسار الملف الأصلي"
          value={link}
          onChange={setLink}
          ltr
        />
        <TextInput
          label="Checksum (اختياري)"
          value={sum}
          onChange={setSum}
          ltr
        />
        <TextArea label="ملاحظة" value={note} onChange={setNote} />
        {err && (
          <p role="alert" className="text-sm text-danger">
            {err}
          </p>
        )}
      </Dialog>
      <Dialog
        open={!!dlg && dlg !== 'add'}
        onClose={() => setDlg(null)}
        title="رد العميل"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDlg(null)}>
              إلغاء
            </Button>
            <Button
              disabled={busy}
              onClick={() => dlg && dlg !== 'add' && answerIt(dlg)}
            >
              تسجيل
            </Button>
          </>
        }
      >
        <Select
          label="الرد"
          value={answer}
          onChange={setAnswer}
          options={Object.entries(ANSWER_LABEL).map(([value, label]) => ({
            value,
            label,
          }))}
        />
        {answer === 'approved' && (
          <>
            <Select
              label="وسيلة التواصل"
              value={channel}
              placeholder="اختار"
              onChange={setChannel}
              options={CHANNEL_OPTIONS}
            />
            <TextInput
              label="اسم اللي وافق"
              value={contact}
              onChange={setContact}
            />
          </>
        )}
        <TextArea
          label={answer === 'approved' ? 'ملاحظة' : 'التعديلات المطلوبة'}
          value={note}
          onChange={setNote}
        />
        {err && (
          <p role="alert" className="text-sm text-danger">
            {err}
          </p>
        )}
      </Dialog>
    </section>
  );
}

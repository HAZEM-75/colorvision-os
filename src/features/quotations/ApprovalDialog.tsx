import { useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { Button } from '../../components/Button';
import { Select, TextArea, TextInput } from '../../components/Field';
import { FileUploader } from '../../components/files/FileUploader';
import { rpc } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { CHANNEL_OPTIONS } from './labels';

/** Client approval record, with an optional proof file. */
export function ApprovalDialog({
  open,
  quotationId,
  validityPassed,
  onClose,
  onDone,
}: {
  open: boolean;
  quotationId: string;
  /** Today is after valid_until: a note is then required (the database enforces it too). */
  validityPassed: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const [channel, setChannel] = useState('whatsapp');
  const [contact, setContact] = useState('');
  const [at, setAt] = useState('');
  const [note, setNote] = useState('');
  const [proofId, setProofId] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setErr('');
    if (!contact.trim())
      return setErr('اكتب اسم الشخص اللي وافق من طرف العميل');
    let iso: string | null = null;
    if (at) {
      const d = new Date(at);
      if (Number.isNaN(d.getTime())) return setErr('وقت الموافقة غير صحيح');
      if (d.getTime() > Date.now())
        return setErr('وقت الموافقة مينفعش يكون في المستقبل');
      iso = d.toISOString();
    }
    if (validityPassed && !note.trim())
      return setErr('العرض انتهت صلاحيته، اكتب ملاحظة بسبب تسجيل الموافقة');
    setBusy(true);
    try {
      await rpc('accept_quotation', {
        p_quotation_id: quotationId,
        p_channel: channel,
        p_contact_name: contact.trim(),
        p_approved_at: iso, // null = now, avoids a fast device clock being refused
        p_note: note.trim() || null,
        p_proof_file_id: proofId,
      });
      onDone();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="تسجيل موافقة العميل"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button disabled={busy} onClick={submit}>
            تسجيل القبول
          </Button>
        </>
      }
    >
      <Select
        label="وسيلة الموافقة"
        value={channel}
        options={CHANNEL_OPTIONS}
        onChange={setChannel}
        required
      />
      <TextInput
        label="اسم اللي وافق"
        value={contact}
        onChange={setContact}
        required
      />
      <TextInput
        label="وقت الموافقة"
        type="datetime-local"
        value={at}
        onChange={setAt}
        ltr
        hint="سيبه فاضي لو الموافقة دلوقتي"
      />
      <TextArea
        label={validityPassed ? 'ملاحظة' : 'ملاحظة (اختياري)'}
        value={note}
        onChange={setNote}
        required={validityPassed}
        hint={
          validityPassed
            ? 'صلاحية العرض خلصت، لازم تكتب ملاحظة بتوضح ليه لسه بتتسجل الموافقة'
            : undefined
        }
      />
      <FileUploader
        kind="proof"
        label="إضافة إثبات (صورة أو ملف) اختياري"
        accept="image/*,application/pdf"
        onFile={(id) => setProofId(id)}
      />
      {err && (
        <p role="alert" className="text-sm text-danger">
          {err}
        </p>
      )}
    </Dialog>
  );
}

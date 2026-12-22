/**
 * ConfirmWithReason({open, title, description?, confirmLabel, danger?, onConfirm(reason): Promise<void>, onClose}).
 * Reason is required (non-blank). A failure from onConfirm is shown in Arabic and the dialog stays open.
 */
import { useState } from 'react';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { TextArea } from './Field';
import { errorMessage } from '../lib/errors';

export function ConfirmWithReason({
  open,
  title,
  description,
  confirmLabel,
  danger,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: (reason: string) => Promise<void>;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const close = () => {
    setReason('');
    setErr('');
    onClose();
  };
  const submit = async () => {
    if (!reason.trim()) return setErr('لازم تكتب السبب');
    setBusy(true);
    setErr('');
    try {
      await onConfirm(reason.trim());
      close();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      onClose={close}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            إلغاء
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            disabled={busy}
            onClick={submit}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {description && <p className="mb-3 text-sm text-muted">{description}</p>}
      <TextArea
        label="السبب"
        value={reason}
        onChange={setReason}
        required
        error={err}
      />
    </Dialog>
  );
}

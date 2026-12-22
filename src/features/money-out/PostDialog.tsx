/**
 * One posting form: a new request id per opening, kept across retries (warning reason, override reason, network).
 * Mount it only while open. `build()` returns the RPC args (without request id and reasons) or an Arabic error.
 */
import { useRef, useState, type ReactNode } from 'react';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { TextArea } from '../../components/Field';
import { useToast } from '../../components/Toast';
import { errorMessage, toAppError } from '../../lib/errors';
import { rpc } from '../../lib/rpc';
import { useWarningFlow } from '../money/warnings';

export type Built = { args: Record<string, unknown> } | { error: string };

export function PostDialog({
  title,
  rpcName,
  build,
  onClose,
  onDone,
  children,
  override,
}: {
  title: string;
  rpcName: string;
  build: () => Built;
  onClose: () => void;
  onDone: () => void;
  children: ReactNode;
  /** Final contractor payment: the database may ask for an override reason. */
  override?: boolean;
}) {
  const toast = useToast();
  const id = useRef(crypto.randomUUID());
  const busy = useRef(false);
  const [isBusy, setIsBusy] = useState(false);
  const [err, setErr] = useState('');
  const [ov, setOv] = useState('');
  const [needOv, setNeedOv] = useState(false);

  const run = async (reason?: string) => {
    if (busy.current) return;
    const b = build();
    if ('error' in b) {
      setErr(b.error);
      return;
    }
    busy.current = true;
    setIsBusy(true);
    setErr('');
    try {
      await rpc(rpcName, {
        ...b.args,
        p_request_id: id.current,
        ...(reason ? { p_warning_reason: reason } : {}),
        ...(override && ov.trim() ? { p_override_reason: ov.trim() } : {}),
      });
      toast('اتسجل', 'ok');
      onDone();
    } finally {
      busy.current = false;
      setIsBusy(false);
    }
  };
  const flow = useWarningFlow(run, (e) => {
    setErr(errorMessage(e));
    if (override && /qc_override_required/i.test(toAppError(e).raw ?? ''))
      setNeedOv(true);
  });

  return (
    <>
      <Dialog
        open
        onClose={onClose}
        title={title}
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              إلغاء
            </Button>
            <Button disabled={isBusy} onClick={flow.start}>
              {isBusy ? 'بيتسجل…' : 'سجّل'}
            </Button>
          </>
        }
      >
        {children}
        {needOv && (
          <TextArea
            label="سبب الدفعة الأخيرة رغم عدم اعتماد الجودة"
            hint="محتاج صلاحية الاستثناء في دفع المقاولين"
            value={ov}
            onChange={setOv}
            required
          />
        )}
        {err && (
          <p className="text-sm text-danger" role="alert">
            {err}
          </p>
        )}
      </Dialog>
      {flow.dialog}
    </>
  );
}

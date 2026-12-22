import { useState } from 'react';
import { rpc } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { Button } from '../../components/Button';
import { TextInput } from '../../components/Field';
import { useToast } from '../../components/Toast';
import type { WorkItem } from './WorkItemPage';

const s = (v: number | null) => (v == null ? '' : String(v));

/** Ordered / received / rejected totals. Receiving is not the same as passing quality. */
export function PrintingPanel({
  item,
  onChanged,
}: {
  item: WorkItem;
  onChanged: () => void;
}) {
  const toast = useToast();
  const [o, setO] = useState(s(item.ordered_quantity));
  const [r, setR] = useState(s(item.received_quantity));
  const [x, setX] = useState(s(item.rejected_quantity));
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const num = (t: string) => (t.trim() === '' ? null : Number(t));

  const save = async () => {
    const [no, nr, nx] = [num(o), num(r), num(x)];
    if (no === null || ![no, nr, nx].every((v) => v === null || v >= 0))
      return setErr('اكتب الكمية المطلوبة، والأرقام لازم تكون صفر أو أكتر');
    setBusy(true);
    setErr('');
    try {
      await rpc('record_printing_quantities', {
        p_work_item_id: item.id,
        p_ordered: no,
        p_received: nr,
        p_rejected: nx,
      });
      toast('اتسجلت الكميات', 'ok');
      onChanged();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mb-6 rounded-card border border-line bg-surface p-4">
      <h2 className="mb-1 font-bold">كميات الطباعة</h2>
      <p className="mb-3 text-xs text-muted">
        اكتب الإجمالي مش الزيادة. الاستلام مش معناه إن الجودة اتقبلت.
      </p>
      <TextInput
        label="المطلوب"
        value={o}
        onChange={setO}
        inputMode="decimal"
        ltr
      />
      <TextInput
        label="المستلم"
        value={r}
        onChange={setR}
        inputMode="decimal"
        ltr
      />
      <TextInput
        label="المرفوض"
        value={x}
        onChange={setX}
        inputMode="decimal"
        ltr
      />
      {err && (
        <p role="alert" className="mb-3 text-sm text-danger">
          {err}
        </p>
      )}
      <Button disabled={busy} onClick={save}>
        تسجيل الكميات
      </Button>
    </section>
  );
}

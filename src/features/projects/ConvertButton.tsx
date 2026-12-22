import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { unwrap } from '../../lib/rpc';
import { errorMessage, toAppError } from '../../lib/errors';
import { supabase } from '../../lib/supabase';

/** Converts an accepted quotation to a project, then opens the project. A retry after "already_converted" links to the existing one. */
export function ConvertButton({ quotationId }: { quotationId: string }) {
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const go = async () => {
    setBusy(true);
    setErr('');
    try {
      let id: string;
      // raw call: the already_converted hint is only in the raw message
      const r = await supabase.rpc('convert_quotation_to_project', {
        p_quotation_id: quotationId,
      } as never);
      if (!r.error) id = r.data as unknown as string;
      else if (/already_converted/.test(r.error.message)) {
        id = (
          await unwrap<{ id: string }>(
            supabase
              .from('projects')
              .select('id')
              .eq('quotation_id', quotationId)
              .single(),
          )
        ).id;
      } else throw toAppError(r.error);
      nav(`/projects/${id}`);
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button onClick={() => setOpen(true)}>تحويل إلى مشروع</Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="تحويل إلى مشروع"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              إلغاء
            </Button>
            <Button disabled={busy} onClick={go}>
              تحويل
            </Button>
          </>
        }
      >
        <p className="text-sm">
          هيتعمل مشروع برقم جديد، وبنود العرض هتتجمّد كعقد ومش هتتعدّل. أي تغيير
          بعد كده بيتم بأوامر تغيير بموافقة العميل.
        </p>
        {err && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {err}
          </p>
        )}
      </Dialog>
    </>
  );
}

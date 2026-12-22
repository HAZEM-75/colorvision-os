/** Cash accounts and expense categories share one editor: name + active. */
import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { rpc, unwrap } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { useQuery } from '../../lib/useQuery';
import { useToast } from '../../components/Toast';
import { DataTable } from '../../components/DataTable';
import { StatusBadge } from '../../components/StatusBadge';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { TextInput } from '../../components/Field';

type Row = { id: string; name: string; is_active: boolean };

export function NamedList({
  table,
  rpcName,
  noun,
  empty,
}: {
  table: 'cash_accounts' | 'expense_categories';
  rpcName: string;
  noun: string;
  empty: string;
}) {
  const toast = useToast();
  const q = useQuery(
    () =>
      unwrap<Row[]>(
        supabase.from(table).select('id,name,is_active').order('name'),
      ),
    [table],
  );
  const [edit, setEdit] = useState<Row | 'new' | null>(null);
  const [name, setName] = useState('');
  const [active, setActive] = useState(true);
  const [err, setErr] = useState('');
  const rows = q.data ?? [];

  const open = (r: Row | 'new') => {
    setEdit(r);
    setName(r === 'new' ? '' : r.name);
    setActive(r === 'new' ? true : r.is_active);
    setErr('');
  };
  const save = async () => {
    if (!name.trim()) return setErr('اكتب الاسم');
    try {
      await rpc(rpcName, {
        p_id: edit === 'new' ? null : (edit as Row).id,
        p_name: name.trim(),
        p_is_active: active,
      });
      setEdit(null);
      toast('تم الحفظ');
      q.reload();
    } catch (e) {
      setErr(errorMessage(e));
    }
  };

  return (
    <>
      <div className="mb-3 flex justify-end">
        <Button onClick={() => open('new')}>إضافة {noun}</Button>
      </div>
      <DataTable
        columns={[
          { key: 'n', header: 'الاسم', render: (r) => r.name },
          {
            key: 's',
            header: 'الحالة',
            render: (r) => (
              <StatusBadge tone={r.is_active ? 'ok' : 'neutral'}>
                {r.is_active ? 'مفعّل' : 'موقوف'}
              </StatusBadge>
            ),
          },
          {
            key: 'a',
            header: '',
            render: (r) => (
              <Button variant="secondary" onClick={() => open(r)}>
                تعديل
              </Button>
            ),
          },
        ]}
        rows={rows}
        rowKey={(r) => r.id}
        loading={q.loading}
        error={q.error}
        onRetry={q.reload}
        emptyTitle={empty}
        page={0}
        pageSize={1000}
        total={rows.length}
        onPageChange={() => undefined}
      />
      <Dialog
        open={edit !== null}
        onClose={() => setEdit(null)}
        title={edit === 'new' ? `إضافة ${noun}` : `تعديل ${noun}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEdit(null)}>
              إلغاء
            </Button>
            <Button onClick={save}>حفظ</Button>
          </>
        }
      >
        {err && (
          <p role="alert" className="mb-3 text-sm font-semibold text-danger">
            {err}
          </p>
        )}
        <TextInput label="الاسم" value={name} onChange={setName} required />
        <label className="flex min-h-10 items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-5"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
          />
          مفعّل
        </label>
      </Dialog>
    </>
  );
}

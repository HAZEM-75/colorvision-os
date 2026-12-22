import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/Button';
import { Select, TextArea, TextInput } from '../../components/Field';
import { Dialog } from '../../components/Dialog';
import { PageHeader } from '../../components/PageHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../lib/auth';
import { errorMessage } from '../../lib/errors';
import { rpc, unwrap } from '../../lib/rpc';
import { supabase } from '../../lib/supabase';
import { useQuery } from '../../lib/useQuery';
import { ExportButton } from '../exports/ExportButton';
import { fm } from './labels';
import { NewDocButtons, ListTable, WithLookups } from './ui';

type Kind = 'supplier' | 'contractor';
const T = {
  supplier: { table: 'suppliers', view: 'supplier_balances', one: 'مورد' },
  contractor: {
    table: 'contractors',
    view: 'contractor_balances',
    one: 'مقاول',
  },
} as const;

function EditDialog({
  kind,
  id,
  onClose,
  onDone,
}: {
  kind: Kind;
  id: string | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const cur = useQuery(async () => {
    if (!id) return null;
    const r = await unwrap(
      supabase.from(T[kind].table).select('*').eq('id', id).single(),
    );
    return r as unknown as {
      name: string;
      phone: string | null;
      notes: string | null;
      is_active: boolean;
    };
  }, [id, kind]);
  const [f, setF] = useState<{
    name: string;
    phone: string;
    notes: string;
    active: string;
  } | null>(null);
  const v = f ?? {
    name: cur.data?.name ?? '',
    phone: cur.data?.phone ?? '',
    notes: cur.data?.notes ?? '',
    active: cur.data?.is_active === false ? 'no' : 'yes',
  };
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const save = async () => {
    if (busy) return;
    if (!v.name.trim()) return setErr('اكتب الاسم');
    setBusy(true);
    try {
      await rpc(`upsert_${kind}`, {
        p_id: id,
        p_name: v.name.trim(),
        p_phone: v.phone.trim() || null,
        p_notes: v.notes.trim() || null,
        p_is_active: v.active === 'yes',
      });
      toast('اتحفظ', 'ok');
      onDone();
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
      title={id ? `تعديل ${T[kind].one}` : `${T[kind].one} جديد`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button disabled={busy || (!!id && cur.loading)} onClick={save}>
            حفظ
          </Button>
        </>
      }
    >
      {id && cur.loading ? (
        <p>بيحمّل…</p>
      ) : (
        <>
          <TextInput
            label="الاسم"
            required
            value={v.name}
            onChange={(name) => setF({ ...v, name })}
          />
          <TextInput
            label="التليفون"
            ltr
            value={v.phone}
            onChange={(phone) => setF({ ...v, phone })}
          />
          <TextArea
            label="ملاحظات"
            value={v.notes}
            onChange={(notes) => setF({ ...v, notes })}
          />
          <Select
            label="الحالة"
            value={v.active}
            onChange={(active) => setF({ ...v, active })}
            options={[
              { value: 'yes', label: 'نشط' },
              { value: 'no', label: 'موقوف (بيختفي من القوائم بس)' },
            ]}
          />
        </>
      )}
      {err && (
        <p className="text-sm text-danger" role="alert">
          {err}
        </p>
      )}
    </Dialog>
  );
}

/** Suppliers or contractors: balances, create/edit, statement link. */
export function PartiesPage({ kind }: { kind: Kind }) {
  const { can } = useAuth();
  const [edit, setEdit] = useState<string | null | undefined>(undefined);
  const res = useQuery(
    async () =>
      unwrap(supabase.from(T[kind].view).select('*').order('name')) as Promise<
        Record<string, string | number | boolean>[]
      >,
    [kind],
  );
  return (
    <WithLookups>
      {(lk) => (
        <>
          <PageHeader
            title={kind === 'supplier' ? 'الموردين' : 'المقاولين'}
            actions={
              <>
                <ExportButton
                  title={kind === 'supplier' ? 'الموردين' : 'المقاولين'}
                  build={() =>
                    supabase.from(T[kind].view).select('*').order('name')
                  }
                  columns={[
                    { key: 'name', header: 'الاسم' },
                    { key: `${kind}_number`, header: 'الرقم' },
                    { key: 'payable', header: 'المستحق', type: 'money' },
                    { key: 'advances', header: 'سلف', type: 'money' },
                    ...(kind === 'contractor'
                      ? [
                          {
                            key: 'retention',
                            header: 'ضمان محجوز',
                            type: 'money' as const,
                          },
                        ]
                      : []),
                    {
                      key: 'cheques_issued',
                      header: 'شيكات مصدرة',
                      type: 'money',
                    },
                  ]}
                />
                {can('finance.post') && (
                  <Button onClick={() => setEdit(null)}>
                    {T[kind].one} جديد
                  </Button>
                )}
              </>
            }
          />
          {kind === 'supplier' && (
            <div className="mb-4">
              <NewDocButtons
                keys={['bill', 'payment', 'advance', 'apply_advance']}
                lk={lk}
                onDone={res.reload}
              />
            </div>
          )}
          <ListTable
            rows={res.data ?? []}
            rowKey={(r) => String(r[`${kind}_id`])}
            loading={res.loading}
            error={res.error}
            onRetry={res.reload}
            empty="مفيش بيانات"
            columns={[
              {
                key: 'n',
                header: 'الاسم',
                render: (r) => (
                  <span className="flex items-center gap-2">
                    <Link
                      className="font-semibold text-brand"
                      to={`/money/statement/${kind}/${r[`${kind}_id`]}`}
                    >
                      {String(r.name)}
                    </Link>
                    {!r.is_active && (
                      <StatusBadge tone="danger">موقوف</StatusBadge>
                    )}
                  </span>
                ),
              },
              {
                key: 'num',
                header: 'الرقم',
                render: (r) => (
                  <span className="ltr">{String(r[`${kind}_number`])}</span>
                ),
              },
              {
                key: 'p',
                header: 'المستحق',
                numeric: true,
                render: (r) => fm(r.payable as number),
              },
              {
                key: 'a',
                header: 'سلف',
                numeric: true,
                render: (r) => fm(r.advances as number),
              },
              ...(kind === 'contractor'
                ? [
                    {
                      key: 'r',
                      header: 'ضمان محجوز',
                      numeric: true,
                      render: (r: Record<string, string | number | boolean>) =>
                        fm(r.retention as number),
                    },
                  ]
                : []),
              {
                key: 'c',
                header: 'شيكات مصدرة',
                numeric: true,
                render: (r) => fm(r.cheques_issued as number),
              },
              {
                key: 'e',
                header: '',
                render: (r) =>
                  can('finance.post') && (
                    <Button
                      variant="ghost"
                      onClick={() => setEdit(String(r[`${kind}_id`]))}
                    >
                      تعديل
                    </Button>
                  ),
              },
            ]}
          />
          {edit !== undefined && (
            <EditDialog
              kind={kind}
              id={edit}
              onClose={() => setEdit(undefined)}
              onDone={() => {
                setEdit(undefined);
                res.reload();
              }}
            />
          )}
        </>
      )}
    </WithLookups>
  );
}

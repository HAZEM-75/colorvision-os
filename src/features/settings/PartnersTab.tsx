import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { rpc, unwrap } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { formatDate, todayCairo } from '../../lib/dates';
import { useQuery } from '../../lib/useQuery';
import { useToast } from '../../components/Toast';
import { DataTable } from '../../components/DataTable';
import { StatusBadge } from '../../components/StatusBadge';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { DateField, Select, TextArea, TextInput } from '../../components/Field';

type Partner = {
  id: string;
  name: string;
  sort_order: number;
  is_active: boolean;
  notes: string | null;
};
type Share = {
  id: string;
  partner_id: string;
  shares: number;
  effective_from: string;
};

export function PartnersTab() {
  const toast = useToast();
  const partners = useQuery(
    () =>
      unwrap<Partner[]>(
        supabase.from('partners').select('*').order('sort_order'),
      ),
    [],
  );
  const shares = useQuery(
    () =>
      unwrap<Share[]>(
        supabase
          .from('partner_share_versions')
          .select('*')
          .order('effective_from', { ascending: false }),
      ),
    [],
  );
  const [pEdit, setPEdit] = useState<Partner | 'new' | null>(null);
  const [sEdit, setSEdit] = useState(false);
  const [f, setF] = useState({ name: '', order: '', active: true, notes: '' });
  const [s, setS] = useState({ partner: '', shares: '', from: todayCairo() });
  const [err, setErr] = useState('');
  const list = partners.data ?? [];
  const nameOf = (id: string) => list.find((p) => p.id === id)?.name ?? '';

  const openP = (p: Partner | 'new') => {
    setPEdit(p);
    setErr('');
    setF(
      p === 'new'
        ? { name: '', order: String(list.length + 1), active: true, notes: '' }
        : {
            name: p.name,
            order: String(p.sort_order),
            active: p.is_active,
            notes: p.notes ?? '',
          },
    );
  };
  const saveP = async () => {
    const order = Number(f.order);
    if (!f.name.trim() || !Number.isInteger(order))
      return setErr('اكتب الاسم والترتيب (رقم صحيح)');
    try {
      await rpc('upsert_partner', {
        p_id: pEdit === 'new' ? null : (pEdit as Partner).id,
        p_name: f.name.trim(),
        p_sort_order: order,
        p_is_active: f.active,
        p_notes: f.notes.trim() || null,
      });
      setPEdit(null);
      toast('تم الحفظ');
      partners.reload();
    } catch (e) {
      setErr(errorMessage(e));
    }
  };
  const saveS = async () => {
    const n = Number(s.shares);
    if (!s.partner || !Number.isInteger(n) || n <= 0 || !s.from)
      return setErr(
        'اختار الشريك واكتب عدد الحصص (رقم صحيح أكبر من صفر) والتاريخ',
      );
    try {
      await rpc('add_partner_share_version', {
        p_partner_id: s.partner,
        p_shares: n,
        p_effective_from: s.from,
      });
      setSEdit(false);
      toast('تم الحفظ');
      shares.reload();
    } catch (e) {
      setErr(errorMessage(e));
    }
  };

  return (
    <>
      <div className="mb-3 flex flex-wrap justify-end gap-2">
        <Button
          variant="secondary"
          onClick={() => {
            setErr('');
            setS({
              partner: list[0]?.id ?? '',
              shares: '',
              from: todayCairo(),
            });
            setSEdit(true);
          }}
          disabled={list.length === 0}
        >
          حصص جديدة بتاريخ سريان
        </Button>
        <Button onClick={() => openP('new')}>إضافة شريك</Button>
      </div>
      <DataTable
        columns={[
          { key: 'o', header: 'الترتيب', render: (p) => p.sort_order },
          { key: 'n', header: 'الاسم', render: (p) => p.name },
          {
            key: 's',
            header: 'الحالة',
            render: (p) => (
              <StatusBadge tone={p.is_active ? 'ok' : 'neutral'}>
                {p.is_active ? 'مفعّل' : 'موقوف'}
              </StatusBadge>
            ),
          },
          {
            key: 'h',
            header: 'الحصة الحالية',
            render: (p) =>
              (shares.data ?? []).find(
                (x) =>
                  x.partner_id === p.id && x.effective_from <= todayCairo(),
              )?.shares ?? '-',
          },
          {
            key: 'a',
            header: '',
            render: (p) => (
              <Button variant="secondary" onClick={() => openP(p)}>
                تعديل
              </Button>
            ),
          },
        ]}
        rows={list}
        rowKey={(p) => p.id}
        loading={partners.loading}
        error={partners.error}
        onRetry={partners.reload}
        emptyTitle="مفيش شركاء لسه"
        page={0}
        pageSize={1000}
        total={list.length}
        onPageChange={() => undefined}
      />
      <h2 className="mb-2 mt-6 font-bold">سجل الحصص حسب تاريخ السريان</h2>
      <DataTable
        columns={[
          { key: 'p', header: 'الشريك', render: (x) => nameOf(x.partner_id) },
          { key: 's', header: 'الحصص', render: (x) => x.shares, numeric: true },
          {
            key: 'd',
            header: 'يسري من',
            render: (x) => formatDate(x.effective_from),
          },
        ]}
        rows={shares.data ?? []}
        rowKey={(x) => x.id}
        loading={shares.loading}
        error={shares.error}
        onRetry={shares.reload}
        emptyTitle="مفيش حصص متسجلة"
        emptyHint="أضف شريك وبعدين سجّل حصته وتاريخ سريانها."
        page={0}
        pageSize={1000}
        total={(shares.data ?? []).length}
        onPageChange={() => undefined}
      />
      <Dialog
        open={pEdit !== null}
        onClose={() => setPEdit(null)}
        title={pEdit === 'new' ? 'إضافة شريك' : 'تعديل شريك'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPEdit(null)}>
              إلغاء
            </Button>
            <Button onClick={saveP}>حفظ</Button>
          </>
        }
      >
        {err && (
          <p role="alert" className="mb-3 text-sm font-semibold text-danger">
            {err}
          </p>
        )}
        <TextInput
          label="الاسم"
          value={f.name}
          onChange={(v) => setF({ ...f, name: v })}
          required
        />
        <TextInput
          label="الترتيب"
          value={f.order}
          onChange={(v) => setF({ ...f, order: v })}
          ltr
          inputMode="numeric"
          hint="عند التعادل في توزيع الأرباح بيكون الأولوية للأقل رقماً"
        />
        <TextArea
          label="ملاحظات"
          value={f.notes}
          onChange={(v) => setF({ ...f, notes: v })}
        />
        <label className="flex min-h-10 items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-5"
            checked={f.active}
            onChange={(e) => setF({ ...f, active: e.target.checked })}
          />
          مفعّل
        </label>
      </Dialog>
      <Dialog
        open={sEdit}
        onClose={() => setSEdit(false)}
        title="حصص جديدة"
        footer={
          <>
            <Button variant="secondary" onClick={() => setSEdit(false)}>
              إلغاء
            </Button>
            <Button onClick={saveS}>حفظ</Button>
          </>
        }
      >
        {err && (
          <p role="alert" className="mb-3 text-sm font-semibold text-danger">
            {err}
          </p>
        )}
        <Select
          label="الشريك"
          value={s.partner}
          onChange={(v) => setS({ ...s, partner: v })}
          options={list.map((p) => ({ value: p.id, label: p.name }))}
          required
        />
        <TextInput
          label="عدد الحصص"
          value={s.shares}
          onChange={(v) => setS({ ...s, shares: v })}
          ltr
          inputMode="numeric"
          required
        />
        <DateField
          label="تسري من"
          value={s.from}
          onChange={(v) => setS({ ...s, from: v })}
          required
        />
      </Dialog>
    </>
  );
}

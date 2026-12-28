import { useState } from 'react';
import { Button } from '../../components/Button';
import { DateField, Select, TextInput } from '../../components/Field';
import { MoneyInput } from '../../components/MoneyInput';
import { parseMoney } from '../../lib/money';
import { todayCairo } from '../../lib/dates';
import { parseQuantity } from '../inventory/pure';
import { LINE_KIND_AR, METHOD_AR, opts } from './labels';
import { activeOf, type Lookups } from './lookups';

/** Money field state: text kept as typed, parsed at submit. */
export const useMoney = () => useState('');
export const moneyOf = (t: string) => {
  const r = parseMoney(t);
  return r.ok && r.piasters > 0n ? r.piasters : null;
};

export type MethodState = {
  method: string;
  cash: string;
  ref: string;
  bank: string;
  due: string;
};
export const emptyMethod = (): MethodState => ({
  method: 'cash',
  cash: '',
  ref: '',
  bank: '',
  due: '',
});

/** Method, cash account (not for cheques), reference, cheque bank and due date. */
export function MethodFields({
  v,
  set,
  lk,
  cheque,
}: {
  v: MethodState;
  set: (v: MethodState) => void;
  lk: Lookups;
  cheque?: boolean;
}) {
  const isCheque = v.method === 'cheque';
  return (
    <>
      <Select
        label="طريقة الدفع"
        value={v.method}
        onChange={(m) => set({ ...v, method: m })}
        options={Object.entries(METHOD_AR)
          .filter(([k]) => cheque || k !== 'cheque')
          .map(([value, label]) => ({ value, label }))}
      />
      {!isCheque && (
        <Select
          label="الخزنة / الحساب"
          required
          value={v.cash}
          onChange={(cash) => set({ ...v, cash })}
          placeholder="اختار"
          options={opts(activeOf(lk.cashAccounts))}
        />
      )}
      <TextInput
        label={isCheque ? 'رقم الشيك' : 'المرجع'}
        required={isCheque}
        ltr
        value={v.ref}
        onChange={(ref) => set({ ...v, ref })}
      />
      {isCheque && (
        <>
          <TextInput
            label="البنك"
            value={v.bank}
            onChange={(bank) => set({ ...v, bank })}
          />
          <DateField
            label="تاريخ الاستحقاق"
            value={v.due}
            onChange={(due) => set({ ...v, due })}
          />
        </>
      )}
    </>
  );
}

/** p_* args from MethodFields. */
export function methodArgs(m: MethodState): Record<string, unknown> {
  const cheque = m.method === 'cheque';
  return {
    p_method: m.method,
    p_cash_account_id: cheque ? undefined : m.cash || undefined,
    p_reference: m.ref.trim() || undefined,
    p_cheque_bank: cheque ? m.bank.trim() || undefined : undefined,
    p_due_date: cheque ? m.due || undefined : undefined,
  };
}
export const methodError = (m: MethodState) =>
  m.method === 'cheque'
    ? m.ref.trim()
      ? null
      : 'اكتب رقم الشيك'
    : m.cash
      ? null
      : 'اختار الخزنة أو الحساب';

export function DateAndNote({
  date,
  setDate,
  note,
  setNote,
  noteRequired,
}: {
  date: string;
  setDate: (v: string) => void;
  note: string;
  setNote: (v: string) => void;
  noteRequired?: boolean;
}) {
  return (
    <>
      <DateField label="التاريخ" value={date} onChange={setDate} />
      <TextInput
        label="ملاحظة"
        required={noteRequired}
        value={note}
        onChange={setNote}
      />
    </>
  );
}
export const today = todayCairo;

export type Line = {
  kind: string;
  project: string;
  category: string;
  amount: string;
  description: string;
  material: string;
  quantity: string;
  unit: string;
};
export const newLine = (kind: string): Line => ({
  kind,
  project: '',
  category: '',
  amount: '',
  description: '',
  material: '',
  quantity: '',
  unit: '',
});

/** Lines for bills, expenses and custody settlements. Returns jsonb lines or an Arabic error. */
export function buildLines(
  lines: Line[],
): { lines: unknown[] } | { error: string } {
  const out: unknown[] = [];
  for (const [i, l] of lines.entries()) {
    const amt = moneyOf(l.amount);
    const n = `بند ${i + 1}: `;
    if (amt === null) return { error: `${n}اكتب مبلغ أكبر من صفر` };
    if (l.kind === 'project_cost' && !l.project)
      return { error: `${n}اختار المشروع` };
    if (l.kind === 'operating_expense' && !l.category)
      return { error: `${n}اختار تصنيف المصروف` };
    let quantity: number | undefined;
    if (l.kind === 'stock') {
      if (!l.material) return { error: `${n}اختار الخامة` };
      const q = parseQuantity(l.quantity);
      if (q === null)
        return {
          error: `${n}الكمية لازم تكون أكبر من صفر وبحد أقصى 3 أرقام عشرية`,
        };
      quantity = q;
    }
    out.push({
      kind: l.kind,
      material_id: l.kind === 'stock' ? l.material : undefined,
      quantity,
      unit_id: l.kind === 'stock' && l.unit ? l.unit : undefined,
      amount: Number(amt),
      project_id: l.kind === 'project_cost' ? l.project : undefined,
      expense_category_id: l.category || undefined,
      description: l.description.trim() || undefined,
    });
  }
  return out.length ? { lines: out } : { error: 'ضيف بند واحد على الأقل' };
}

export function LinesEditor({
  lines,
  setLines,
  kinds,
  lk,
}: {
  lines: Line[];
  setLines: (l: Line[]) => void;
  kinds: string[];
  lk: Lookups;
}) {
  const upd = (i: number, p: Partial<Line>) =>
    setLines(lines.map((l, j) => (j === i ? { ...l, ...p } : l)));
  return (
    <div className="mb-3">
      {lines.map((l, i) => (
        <fieldset key={i} className="mb-2 rounded-ctl border border-line p-3">
          <legend className="px-1 text-sm font-semibold">بند {i + 1}</legend>
          <Select
            label="النوع"
            value={l.kind}
            onChange={(kind) => upd(i, { kind })}
            options={kinds.map((k) => ({ value: k, label: LINE_KIND_AR[k]! }))}
          />
          {l.kind === 'project_cost' && (
            <Select
              label="المشروع"
              required
              value={l.project}
              onChange={(project) => upd(i, { project })}
              placeholder="اختار"
              options={opts(activeOf(lk.projects))}
            />
          )}
          {l.kind === 'stock' && (
            <>
              <Select
                label="الخامة"
                required
                value={l.material}
                onChange={(material) => upd(i, { material, unit: '' })}
                placeholder="اختار"
                options={opts(activeOf(lk.materials))}
              />
              <TextInput
                label="الكمية"
                required
                value={l.quantity}
                onChange={(quantity) => upd(i, { quantity })}
                inputMode="decimal"
                ltr
              />
              {lk.units.some((u) => u.materialId === l.material) && (
                <Select
                  label="الوحدة"
                  value={l.unit}
                  onChange={(unit) => upd(i, { unit })}
                  placeholder="الوحدة الأساسية"
                  options={lk.units
                    .filter((u) => u.materialId === l.material)
                    .map((u) => ({ value: u.id, label: u.label }))}
                />
              )}
            </>
          )}
          {(l.kind === 'operating_expense' || l.kind === 'equipment') && (
            <Select
              label="تصنيف المصروف"
              required={l.kind === 'operating_expense'}
              value={l.category}
              onChange={(category) => upd(i, { category })}
              placeholder="اختار"
              options={opts(activeOf(lk.categories))}
            />
          )}
          <MoneyInput
            label="المبلغ"
            required
            value={l.amount}
            onChange={(amount) => upd(i, { amount })}
          />
          {l.kind !== 'cash_returned' && (
            <TextInput
              label="وصف"
              value={l.description}
              onChange={(description) => upd(i, { description })}
            />
          )}
          {lines.length > 1 && (
            <Button
              variant="ghost"
              onClick={() => setLines(lines.filter((_, j) => j !== i))}
            >
              احذف البند
            </Button>
          )}
        </fieldset>
      ))}
      <Button
        variant="secondary"
        onClick={() => setLines([...lines, newLine(kinds[0]!)])}
      >
        بند جديد
      </Button>
    </div>
  );
}

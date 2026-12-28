import { useState, type ReactNode } from 'react';
import { Select, TextInput } from '../../components/Field';
import { MoneyInput } from '../../components/MoneyInput';
import { PostDialog } from './PostDialog';
import {
  DateAndNote,
  LinesEditor,
  MethodFields,
  buildLines,
  emptyMethod,
  methodArgs,
  methodError,
  moneyOf,
  newLine,
  today,
} from './fields';
import { opts } from './labels';
import { activeOf, type Lookups } from './lookups';

type P = {
  lk: Lookups;
  onClose: () => void;
  onDone: () => void;
  supplierId?: string;
  agreementId?: string;
};
const bad = (error: string) => ({ error });
const NO_AMOUNT = 'اكتب مبلغ أكبر من صفر';

/** Common state: date + note. */
function useDN() {
  const [date, setDate] = useState(today());
  const [note, setNote] = useState('');
  return {
    date,
    setDate,
    note,
    setNote,
    args: {
      p_document_date: date || undefined,
      p_description: note.trim() || undefined,
    },
  };
}
const dn = (d: ReturnType<typeof useDN>, req?: boolean) => (
  <DateAndNote
    date={d.date}
    setDate={d.setDate}
    note={d.note}
    setNote={d.setNote}
    noteRequired={req}
  />
);

function Target({
  lk,
  type,
  setType,
  id,
  setId,
}: {
  lk: Lookups;
  type: string;
  setType: (v: string) => void;
  id: string;
  setId: (v: string) => void;
}) {
  return (
    <>
      <Select
        label="لمين"
        value={type}
        onChange={(v) => {
          setType(v);
          setId('');
        }}
        options={[
          { value: 'supplier', label: 'مورد' },
          { value: 'agreement', label: 'اتفاق مقاول' },
        ]}
      />
      <Select
        label={type === 'supplier' ? 'المورد' : 'الاتفاق'}
        required
        value={id}
        onChange={setId}
        placeholder="اختار"
        options={opts(
          activeOf(type === 'supplier' ? lk.suppliers : lk.agreements),
        )}
      />
    </>
  );
}
const targetArgs = (type: string, id: string) =>
  type === 'supplier' ? { p_supplier_id: id } : { p_agreement_id: id };

export function SupplierBillForm({ lk, onClose, onDone, supplierId }: P) {
  const [sup, setSup] = useState(supplierId ?? '');
  const [ref, setRef] = useState('');
  const [due, setDue] = useState('');
  const [lines, setLines] = useState([newLine('project_cost')]);
  const d = useDN();
  return (
    <PostDialog
      title="فاتورة مورد"
      rpcName="post_supplier_bill"
      onClose={onClose}
      onDone={onDone}
      build={() => {
        if (!sup) return bad('اختار المورد');
        const l = buildLines(lines);
        if ('error' in l) return l;
        return {
          args: {
            p_supplier_id: sup,
            p_lines: l.lines,
            p_reference: ref.trim() || undefined,
            p_due_date: due || undefined,
            ...d.args,
          },
        };
      }}
    >
      <Select
        label="المورد"
        required
        value={sup}
        onChange={setSup}
        placeholder="اختار"
        options={opts(activeOf(lk.suppliers))}
      />
      <TextInput label="رقم فاتورة المورد" ltr value={ref} onChange={setRef} />
      <TextInput
        label="تاريخ الاستحقاق"
        type="date"
        ltr
        value={due}
        onChange={setDue}
      />
      <LinesEditor
        lines={lines}
        setLines={setLines}
        lk={lk}
        kinds={['project_cost', 'operating_expense', 'equipment', 'stock']}
      />
      {dn(d)}
    </PostDialog>
  );
}

/** Payment or advance to a supplier or an agreement. */
export function PaymentForm({
  lk,
  onClose,
  onDone,
  advance,
  supplierId,
  agreementId,
}: P & { advance?: boolean }) {
  const [type, setType] = useState(agreementId ? 'agreement' : 'supplier');
  const [id, setId] = useState(agreementId ?? supplierId ?? '');
  const [amount, setAmount] = useState('');
  const [m, setM] = useState(emptyMethod());
  const d = useDN();
  return (
    <PostDialog
      title={advance ? 'سلفة' : 'دفعة'}
      rpcName={advance ? 'post_advance' : 'post_payment'}
      override={!advance}
      onClose={onClose}
      onDone={onDone}
      build={() => {
        const a = moneyOf(amount);
        if (!id) return bad('اختار الطرف');
        if (a === null) return bad(NO_AMOUNT);
        const e = methodError(m);
        if (e) return bad(e);
        return {
          args: {
            ...targetArgs(type, id),
            p_amount: a.toString(),
            ...methodArgs(m),
            ...d.args,
          },
        };
      }}
    >
      <Target lk={lk} type={type} setType={setType} id={id} setId={setId} />
      <MoneyInput label="المبلغ" required value={amount} onChange={setAmount} />
      <MethodFields v={m} set={setM} lk={lk} cheque />
      {dn(d)}
    </PostDialog>
  );
}

export function ApplyAdvanceForm({
  lk,
  onClose,
  onDone,
  supplierId,
  agreementId,
}: P) {
  const [type, setType] = useState(agreementId ? 'agreement' : 'supplier');
  const [id, setId] = useState(agreementId ?? supplierId ?? '');
  const [amount, setAmount] = useState('');
  const d = useDN();
  return (
    <PostDialog
      title="خصم سلفة من المستحق"
      rpcName="apply_advance"
      onClose={onClose}
      onDone={onDone}
      build={() => {
        const a = moneyOf(amount);
        if (!id) return bad('اختار الطرف');
        if (a === null) return bad(NO_AMOUNT);
        return {
          args: { ...targetArgs(type, id), p_amount: a.toString(), ...d.args },
        };
      }}
    >
      <Target lk={lk} type={type} setType={setType} id={id} setId={setId} />
      <MoneyInput label="المبلغ" required value={amount} onChange={setAmount} />
      {dn(d)}
    </PostDialog>
  );
}

/** Operating expense or equipment bought on the spot. */
export function ExpenseForm({ lk, onClose, onDone }: P) {
  const [lines, setLines] = useState([newLine('operating_expense')]);
  const [m, setM] = useState(emptyMethod());
  const d = useDN();
  return (
    <PostDialog
      title="مصروف / شراء معدات"
      rpcName="post_expense"
      onClose={onClose}
      onDone={onDone}
      build={() => {
        const l = buildLines(lines);
        if ('error' in l) return l;
        const e = methodError(m);
        if (e) return bad(e);
        return { args: { p_lines: l.lines, ...methodArgs(m), ...d.args } };
      }}
    >
      <LinesEditor
        lines={lines}
        setLines={setLines}
        lk={lk}
        kinds={['operating_expense', 'equipment', 'project_cost', 'stock']}
      />
      <MethodFields v={m} set={setM} lk={lk} />
      {dn(d)}
    </PostDialog>
  );
}

function EmployeeSelect({
  lk,
  v,
  set,
}: {
  lk: Lookups;
  v: string;
  set: (v: string) => void;
}) {
  return (
    <Select
      label="الموظف"
      required
      value={v}
      onChange={set}
      placeholder="اختار"
      options={opts(activeOf(lk.employees))}
    />
  );
}

export function GiveCustodyForm({ lk, onClose, onDone }: P) {
  const [emp, setEmp] = useState('');
  const [amount, setAmount] = useState('');
  const [m, setM] = useState(emptyMethod());
  const d = useDN();
  return (
    <PostDialog
      title="تسليم عهدة"
      rpcName="give_custody"
      onClose={onClose}
      onDone={onDone}
      build={() => {
        const a = moneyOf(amount);
        if (!emp) return bad('اختار الموظف');
        if (a === null) return bad(NO_AMOUNT);
        if (!m.cash) return bad('اختار الخزنة أو الحساب');
        return {
          args: {
            p_employee_id: emp,
            p_amount: a.toString(),
            ...methodArgs(m),
            ...d.args,
          },
        };
      }}
    >
      <EmployeeSelect lk={lk} v={emp} set={setEmp} />
      <MoneyInput label="المبلغ" required value={amount} onChange={setAmount} />
      <MethodFields v={m} set={setM} lk={lk} />
      {dn(d)}
    </PostDialog>
  );
}

export function SettleCustodyForm({ lk, onClose, onDone }: P) {
  const [emp, setEmp] = useState('');
  const [lines, setLines] = useState([newLine('operating_expense')]);
  const [cash, setCash] = useState('');
  const d = useDN();
  const returned = lines.some((l) => l.kind === 'cash_returned');
  return (
    <PostDialog
      title="تسوية عهدة"
      rpcName="settle_custody"
      onClose={onClose}
      onDone={onDone}
      build={() => {
        if (!emp) return bad('اختار الموظف');
        const l = buildLines(lines);
        if ('error' in l) return l;
        if (returned && !cash)
          return bad('اختار الخزنة اللي رجعت فيها النقدية');
        return {
          args: {
            p_employee_id: emp,
            p_lines: l.lines,
            p_cash_account_id: returned ? cash : undefined,
            ...d.args,
          },
        };
      }}
    >
      <EmployeeSelect lk={lk} v={emp} set={setEmp} />
      <LinesEditor
        lines={lines}
        setLines={setLines}
        lk={lk}
        kinds={[
          'operating_expense',
          'project_cost',
          'equipment',
          'cash_returned',
        ]}
      />
      {returned && (
        <Select
          label="الخزنة اللي رجعت فيها النقدية"
          required
          value={cash}
          onChange={setCash}
          placeholder="اختار"
          options={opts(activeOf(lk.cashAccounts))}
        />
      )}
      {dn(d)}
    </PostDialog>
  );
}

export function OtherIncomeForm({ lk, onClose, onDone }: P) {
  const [amount, setAmount] = useState('');
  const [m, setM] = useState(emptyMethod());
  const d = useDN();
  return (
    <PostDialog
      title="إيراد آخر"
      rpcName="post_other_income"
      onClose={onClose}
      onDone={onDone}
      build={() => {
        const a = moneyOf(amount);
        if (a === null) return bad(NO_AMOUNT);
        if (!m.cash) return bad('اختار الخزنة أو الحساب');
        if (!d.note.trim()) return bad('اكتب وصف الإيراد');
        return {
          args: { p_amount: a.toString(), ...methodArgs(m), ...d.args },
        };
      }}
    >
      <MoneyInput label="المبلغ" required value={amount} onChange={setAmount} />
      <MethodFields v={m} set={setM} lk={lk} />
      {dn(d, true)}
    </PostDialog>
  );
}

/** Partner capital or withdrawal. */
export function PartnerForm({
  lk,
  onClose,
  onDone,
  withdraw,
}: P & { withdraw?: boolean }) {
  const [partner, setPartner] = useState('');
  const [amount, setAmount] = useState('');
  const [m, setM] = useState(emptyMethod());
  const d = useDN();
  return (
    <PostDialog
      title={withdraw ? 'سحب شريك' : 'رأس مال شريك'}
      rpcName={withdraw ? 'post_partner_withdrawal' : 'post_partner_capital'}
      onClose={onClose}
      onDone={onDone}
      build={() => {
        const a = moneyOf(amount);
        if (!partner) return bad('اختار الشريك');
        if (a === null) return bad(NO_AMOUNT);
        if (!m.cash) return bad('اختار الخزنة أو الحساب');
        return {
          args: {
            p_partner_id: partner,
            p_amount: a.toString(),
            ...methodArgs(m),
            ...d.args,
          },
        };
      }}
    >
      <Select
        label="الشريك"
        required
        value={partner}
        onChange={setPartner}
        placeholder="اختار"
        options={opts(activeOf(lk.partners))}
      />
      <MoneyInput label="المبلغ" required value={amount} onChange={setAmount} />
      <MethodFields v={m} set={setM} lk={lk} />
      {dn(d)}
    </PostDialog>
  );
}

export function TransferForm({ lk, onClose, onDone }: P) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const [ref, setRef] = useState('');
  const d = useDN();
  const o = opts(activeOf(lk.cashAccounts));
  return (
    <PostDialog
      title="تحويل بين الحسابات"
      rpcName="transfer_cash"
      onClose={onClose}
      onDone={onDone}
      build={() => {
        const a = moneyOf(amount);
        if (!from || !to) return bad('اختار الحسابين');
        if (from === to) return bad('مينفعش التحويل لنفس الحساب');
        if (a === null) return bad(NO_AMOUNT);
        return {
          args: {
            p_from_cash_account_id: from,
            p_to_cash_account_id: to,
            p_amount: a.toString(),
            p_reference: ref.trim() || undefined,
            ...d.args,
          },
        };
      }}
    >
      <Select
        label="من"
        required
        value={from}
        onChange={setFrom}
        placeholder="اختار"
        options={o}
      />
      <Select
        label="إلى"
        required
        value={to}
        onChange={setTo}
        placeholder="اختار"
        options={o}
      />
      <MoneyInput label="المبلغ" required value={amount} onChange={setAmount} />
      <TextInput label="المرجع" ltr value={ref} onChange={setRef} />
      {dn(d)}
    </PostDialog>
  );
}

/** Accept work (WA) or release retention (RR) on one agreement. */
export function AcceptForm({
  lk,
  onClose,
  onDone,
  agreementId,
  release,
}: P & { release?: boolean }) {
  const [amount, setAmount] = useState('');
  const [ded, setDed] = useState('');
  const [dedWhy, setDedWhy] = useState('');
  const d = useDN();
  const name = lk.agreements.find((a) => a.id === agreementId)?.label ?? '';
  return (
    <PostDialog
      title={release ? 'صرف الضمان' : 'قبول شغل مقاول'}
      rpcName={release ? 'release_retention' : 'accept_contractor_work'}
      onClose={onClose}
      onDone={onDone}
      build={() => {
        const a = moneyOf(amount);
        if (a === null) return bad(NO_AMOUNT);
        const dd = ded.trim() ? moneyOf(ded) : null;
        if (ded.trim() && dd === null) return bad('مبلغ الخصم غير صحيح');
        if (dd !== null && !dedWhy.trim()) return bad('اكتب سبب الخصم');
        return {
          args: {
            p_agreement_id: agreementId,
            p_amount: a.toString(),
            p_deduction: dd?.toString(),
            p_deduction_reason: dd !== null ? dedWhy.trim() : undefined,
            ...d.args,
          },
        };
      }}
    >
      <p className="mb-3 text-sm text-muted">{name}</p>
      <MoneyInput
        label={release ? 'مبلغ الضمان' : 'قيمة الشغل المقبول'}
        required
        value={amount}
        onChange={setAmount}
      />
      <MoneyInput label="خصم (اختياري)" value={ded} onChange={setDed} />
      {ded.trim() && (
        <TextInput
          label="سبب الخصم"
          required
          value={dedWhy}
          onChange={setDedWhy}
        />
      )}
      {dn(d)}
    </PostDialog>
  );
}

export function NewAgreementForm({ lk, onClose, onDone }: P) {
  const [con, setCon] = useState('');
  const [pr, setPr] = useState('');
  const [scope, setScope] = useState('');
  const [price, setPrice] = useState('');
  const [ret, setRet] = useState('');
  return (
    <PostDialog
      title="اتفاق مقاول جديد"
      rpcName="create_contractor_agreement"
      onClose={onClose}
      onDone={onDone}
      build={() => {
        const a = moneyOf(price);
        if (!con || !pr) return bad('اختار المقاول والمشروع');
        if (!scope.trim()) return bad('اكتب نطاق الشغل');
        if (a === null) return bad('اكتب سعر الاتفاق');
        const r = ret.trim() === '' ? 0 : Number(ret);
        if (!/^\d+(\.\d+)?$/.test(ret.trim() || '0') || r > 100)
          return bad('نسبة الضمان من صفر لـ 100');
        return {
          args: {
            p_contractor_id: con,
            p_project_id: pr,
            p_scope: scope.trim(),
            p_agreed_price: a.toString(),
            p_retention_percent: r,
          },
        };
      }}
    >
      <Select
        label="المقاول"
        required
        value={con}
        onChange={setCon}
        placeholder="اختار"
        options={opts(activeOf(lk.contractors))}
      />
      <Select
        label="المشروع"
        required
        value={pr}
        onChange={setPr}
        placeholder="اختار"
        options={opts(activeOf(lk.projects))}
      />
      <TextInput
        label="نطاق الشغل"
        required
        value={scope}
        onChange={setScope}
      />
      <MoneyInput
        label="سعر الاتفاق"
        required
        value={price}
        onChange={setPrice}
      />
      <TextInput
        label="نسبة الضمان %"
        ltr
        inputMode="decimal"
        value={ret}
        onChange={setRet}
        hint="اختياري. الاتفاق مبيتعدلش بعد كده: شغل زيادة يبقى اتفاق جديد"
      />
    </PostDialog>
  );
}

export type FormKey =
  | 'bill'
  | 'payment'
  | 'advance'
  | 'apply_advance'
  | 'expense'
  | 'give_custody'
  | 'settle_custody'
  | 'other_income'
  | 'capital'
  | 'withdrawal'
  | 'transfer';
export const FORM_LABEL: Record<FormKey, string> = {
  bill: 'فاتورة مورد',
  payment: 'دفعة',
  advance: 'سلفة',
  apply_advance: 'خصم سلفة',
  expense: 'مصروف / معدات',
  give_custody: 'تسليم عهدة',
  settle_custody: 'تسوية عهدة',
  other_income: 'إيراد آخر',
  capital: 'رأس مال شريك',
  withdrawal: 'سحب شريك',
  transfer: 'تحويل بين حسابات',
};

export function renderForm(k: FormKey, p: P): ReactNode {
  switch (k) {
    case 'bill':
      return <SupplierBillForm {...p} />;
    case 'payment':
      return <PaymentForm {...p} />;
    case 'advance':
      return <PaymentForm {...p} advance />;
    case 'apply_advance':
      return <ApplyAdvanceForm {...p} />;
    case 'expense':
      return <ExpenseForm {...p} />;
    case 'give_custody':
      return <GiveCustodyForm {...p} />;
    case 'settle_custody':
      return <SettleCustodyForm {...p} />;
    case 'other_income':
      return <OtherIncomeForm {...p} />;
    case 'capital':
      return <PartnerForm {...p} />;
    case 'withdrawal':
      return <PartnerForm {...p} withdraw />;
    case 'transfer':
      return <TransferForm {...p} />;
  }
}

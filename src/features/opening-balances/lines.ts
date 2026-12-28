/** Pure helpers for the opening balances form: draft lines <-> the JSON the database functions take. No money goes through floats. */
import { parseMoney, piastersToInput } from '../../lib/money';

export type Kind =
  | 'cash'
  | 'client_debt'
  | 'supplier'
  | 'supplier_advance'
  | 'contractor'
  | 'custody'
  | 'partner_current'
  | 'partner_capital'
  | 'fixed_asset'
  | 'open_project'
  | 'stock';

export type PartySource =
  | 'cash_accounts'
  | 'clients'
  | 'suppliers'
  | 'contractors'
  | 'employees'
  | 'partners'
  | 'materials'
  | null;

export const KINDS: {
  kind: Kind;
  label: string;
  party: PartySource;
  partyField: string | null;
  partyLabel: string;
  signed?: boolean;
  hint?: string;
}[] = [
  {
    kind: 'cash',
    label: 'رصيد خزنة أو بنك',
    party: 'cash_accounts',
    partyField: 'cash_account_id',
    partyLabel: 'الخزنة أو الحساب',
  },
  {
    kind: 'client_debt',
    label: 'مديونية عميل',
    party: 'clients',
    partyField: 'client_id',
    partyLabel: 'العميل',
    hint: 'اللي العميل لسه مدينه لنا من قبل بدء النظام',
  },
  {
    kind: 'supplier',
    label: 'مستحق لمورد',
    party: 'suppliers',
    partyField: 'supplier_id',
    partyLabel: 'المورد',
  },
  {
    kind: 'supplier_advance',
    label: 'دفعة مقدمة لمورد',
    party: 'suppliers',
    partyField: 'supplier_id',
    partyLabel: 'المورد',
    hint: 'مدفوعة للمورد ولسه ما اتخصمتش من فاتورة',
  },
  {
    kind: 'contractor',
    label: 'مستحق لمقاول',
    party: 'contractors',
    partyField: 'contractor_id',
    partyLabel: 'المقاول',
  },
  {
    kind: 'custody',
    label: 'عهدة موظف',
    party: 'employees',
    partyField: 'employee_id',
    partyLabel: 'الموظف',
    signed: true,
    hint: 'موجب = العهدة معاه، سالب = الشركة مدينة له',
  },
  {
    kind: 'partner_current',
    label: 'جاري شريك',
    party: 'partners',
    partyField: 'partner_id',
    partyLabel: 'الشريك',
    signed: true,
    hint: 'موجب = للشريك عند الشركة، سالب = الشريك مدين للشركة',
  },
  {
    kind: 'partner_capital',
    label: 'رأس مال شريك',
    party: 'partners',
    partyField: 'partner_id',
    partyLabel: 'الشريك',
  },
  {
    kind: 'fixed_asset',
    label: 'أصل ثابت',
    party: null,
    partyField: null,
    partyLabel: '',
  },
  {
    kind: 'open_project',
    label: 'مشروع شغّال',
    party: 'clients',
    partyField: 'client_id',
    partyLabel: 'العميل',
    hint: 'اكتب الجزء اللي لسه ما اتسلمش بس، وأي عربون ماسكينه وتكلفة اتصرفت',
  },
  {
    kind: 'stock',
    label: 'مخزون خامة',
    party: 'materials',
    partyField: 'material_id',
    partyLabel: 'الخامة',
    hint: 'الكمية بوحدة الخامة الأساسية، والقيمة هي إجمالي تكلفة الكمية كلها',
  },
];
export const KIND = Object.fromEntries(KINDS.map((k) => [k.kind, k])) as Record<
  Kind,
  (typeof KINDS)[number]
>;

export type DraftItem = {
  description: string;
  quantity: string;
  unitPrice: string;
  expectedCost: string;
};
export type Draft = {
  key: string;
  kind: Kind;
  party: string;
  amount: string;
  description: string;
  title: string;
  deposit: string;
  cost: string;
  quantity: string;
  items: DraftItem[];
  /** Set when the line comes from a reversed document: the project already exists and must be named again. */
  projectId?: string;
};

let counter = 0;
export const emptyItem = (): DraftItem => ({
  description: '',
  quantity: '',
  unitPrice: '',
  expectedCost: '',
});
export function newDraft(kind: Kind): Draft {
  counter += 1;
  return {
    key: `l${counter}`,
    kind,
    party: '',
    amount: '',
    description: '',
    title: '',
    deposit: '',
    cost: '',
    quantity: '',
    items: kind === 'open_project' ? [emptyItem()] : [],
  };
}

const QTY = /^\d+(\.\d{1,3})?$/;
const MAX = 10n ** 15n;

type Out = { ok: true; value: number } | { ok: false; error: string };
function money(
  text: string,
  what: string,
  n: number,
  opts: { signed?: boolean; optional?: boolean } = {},
): Out {
  if (opts.optional && text.trim() === '') return { ok: true, value: 0 };
  const r = parseMoney(text, { allowNegative: opts.signed });
  if (!r.ok) return { ok: false, error: `سطر ${n}: ${what} غير صحيح` };
  if (r.piasters === 0n && !opts.optional)
    return { ok: false, error: `سطر ${n}: ${what} لازم يكون أكبر من صفر` };
  const abs = r.piasters < 0n ? -r.piasters : r.piasters;
  if (abs > MAX) return { ok: false, error: `سطر ${n}: ${what} كبير جداً` };
  // Amounts stay below 10^15 piasters, so the number is exact.
  return { ok: true, value: Number(r.piasters) };
}

export type Converted =
  { ok: true; lines: Record<string, unknown>[] } | { ok: false; error: string };

/** Draft lines to the JSON of preview_opening_balances / post_opening_balances. The first problem wins, with its line number. */
export function toRpcLines(drafts: Draft[]): Converted {
  if (drafts.length === 0)
    return { ok: false, error: 'ضيف سطر واحد على الأقل' };
  const lines: Record<string, unknown>[] = [];
  for (const [i, d] of drafts.entries()) {
    const n = i + 1;
    const k = KIND[d.kind];
    const line: Record<string, unknown> = { kind: d.kind };
    if (k.partyField) {
      if (!d.party && !d.projectId)
        return { ok: false, error: `سطر ${n}: اختار ${k.partyLabel}` };
      if (d.party) line[k.partyField] = d.party;
    }
    if (d.kind === 'fixed_asset') {
      if (!d.description.trim())
        return { ok: false, error: `سطر ${n}: اكتب وصف الأصل` };
      line.description = d.description.trim();
    }
    if (d.kind === 'stock') {
      const q = d.quantity.trim();
      if (!QTY.test(q) || Number(q) <= 0)
        return {
          ok: false,
          error: `سطر ${n}: الكمية لازم تكون أكبر من صفر وبحد أقصى 3 أرقام عشرية`,
        };
      line.quantity = Number(q);
    }
    if (d.kind === 'open_project') {
      const dep = money(d.deposit, 'العربون', n, { optional: true });
      if (!dep.ok) return dep;
      const cost = money(d.cost, 'التكلفة لحد دلوقتي', n, { optional: true });
      if (!cost.ok) return cost;
      line.deposit = dep.value;
      line.cost_to_date = cost.value;
      if (d.projectId) {
        line.project_id = d.projectId;
      } else {
        if (!d.title.trim())
          return { ok: false, error: `سطر ${n}: اكتب اسم المشروع` };
        line.title = d.title.trim();
        const items: Record<string, unknown>[] = [];
        for (const [j, it] of d.items.entries()) {
          const m = `سطر ${n} بند ${j + 1}`;
          if (!it.description.trim())
            return { ok: false, error: `${m}: اكتب وصف البند` };
          const q = it.quantity.trim();
          if (!QTY.test(q) || Number(q) <= 0)
            return {
              ok: false,
              error: `${m}: الكمية لازم تكون أكبر من صفر وبحد أقصى 3 أرقام عشرية`,
            };
          const price = money(it.unitPrice, 'سعر الوحدة', n, {
            optional: true,
          });
          if (!price.ok)
            return { ok: false, error: `${m}: سعر الوحدة غير صحيح` };
          const exp = money(it.expectedCost, 'التكلفة المتوقعة', n, {
            optional: true,
          });
          if (!exp.ok)
            return { ok: false, error: `${m}: التكلفة المتوقعة غير صحيحة` };
          items.push({
            description: it.description.trim(),
            quantity: Number(q),
            unit_price: price.value,
            expected_cost: exp.value,
          });
        }
        if (items.length === 0)
          return { ok: false, error: `سطر ${n}: ضيف بند واحد على الأقل` };
        line.items = items;
      }
    } else {
      const a = money(d.amount, 'المبلغ', n, { signed: k.signed });
      if (!a.ok) return a;
      line.amount = a.value;
    }
    lines.push(line);
  }
  return { ok: true, lines };
}

const toText = (v: unknown) =>
  typeof v === 'number' || typeof v === 'string'
    ? piastersToInput(BigInt(v))
    : '';

/** A saved document's lines back into the form, to correct a reversed one. Open projects keep their project id. */
export function fromSaved(saved: unknown): Draft[] {
  if (!Array.isArray(saved)) return [];
  const out: Draft[] = [];
  for (const raw of saved) {
    const l = raw as Record<string, unknown>;
    const kind = l.kind as Kind;
    if (!KIND[kind]) continue;
    const d = newDraft(kind);
    const f = KIND[kind].partyField;
    if (f && typeof l[f] === 'string') d.party = l[f] as string;
    if (kind === 'fixed_asset') d.description = String(l.description ?? '');
    if (kind === 'stock')
      d.quantity = l.quantity != null ? String(l.quantity) : '';
    if (kind === 'open_project') {
      d.deposit = l.deposit ? toText(l.deposit) : '';
      d.cost = l.cost_to_date ? toText(l.cost_to_date) : '';
      d.title = String(l.title ?? '');
      if (typeof l.project_id === 'string') d.projectId = l.project_id;
      d.items = [];
    } else {
      d.amount = toText(l.amount);
    }
    out.push(d);
  }
  return out;
}

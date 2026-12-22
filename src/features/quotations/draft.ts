/** Editor draft state (text as typed) and its conversion to the save payload and the preview inputs. */
import { parseMoney, piastersToInput } from '../../lib/money';
import {
  DIM_SCALE,
  PCT_SCALE,
  QTY_SCALE,
  parseDecimal,
  type PreviewLine,
} from './math';

export type LineDraft = {
  key: string;
  description: string;
  mode: 'unit' | 'area';
  qty: string;
  width: string;
  height: string;
  waste: string;
  price: string;
  cost: string;
  unitLabel: string;
  setup: boolean;
};
export type Draft = {
  title: string;
  description: string;
  requestDate: string;
  validUntil: string;
  division: string;
  assignedTo: string;
  designerId: string;
  clientNotes: string;
  internalNotes: string;
  discountMode: 'none' | 'percent' | 'fixed';
  discountPercent: string;
  discountFixed: string;
  lines: LineDraft[];
};
export type LineErrors = Partial<Record<keyof LineDraft, string>>;

let seq = 0;
export const newKey = () => `l${++seq}`;
export const emptyLine = (): LineDraft => ({
  key: newKey(),
  description: '',
  mode: 'unit',
  qty: '1',
  width: '',
  height: '',
  waste: '',
  price: '',
  cost: '',
  unitLabel: '',
  setup: false,
});

/** numeric from PostgREST (number or string) to trimmed text: 2.5000 -> '2.5'. */
export function numText(v: unknown): string {
  if (v === null || v === undefined) return '';
  const s = String(v);
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- rows come straight from PostgREST
export function draftFromServer(q: any, v: any, lines: any[]): Draft {
  const dp = v.discount_percent;
  const df = v.discount_fixed;
  return {
    title: v.title ?? '',
    description: v.description ?? '',
    requestDate: q.request_date ?? '',
    validUntil: v.valid_until ?? '',
    division: q.division,
    assignedTo: q.assigned_to ?? '',
    designerId: q.designer_id ?? '',
    clientNotes: v.client_notes ?? '',
    internalNotes: v.internal_notes ?? '',
    discountMode:
      df !== null && df !== undefined
        ? 'fixed'
        : dp !== null && dp !== undefined
          ? 'percent'
          : 'none',
    discountPercent: numText(dp),
    discountFixed:
      df !== null && df !== undefined ? piastersToInput(BigInt(df)) : '',
    lines: lines.map((l) => ({
      key: newKey(),
      description: l.description ?? '',
      mode: l.pricing_mode,
      qty: numText(l.quantity),
      width: numText(l.width_m),
      height: numText(l.height_m),
      waste: numText(l.waste_percent) === '0' ? '' : numText(l.waste_percent),
      price: piastersToInput(BigInt(l.unit_price)),
      cost: piastersToInput(BigInt(l.expected_cost)),
      unitLabel: l.unit_label ?? '',
      setup: !!l.is_setup_charge,
    })),
  };
}

export type Parsed = {
  lineErrors: LineErrors[];
  discountError?: string;
  /** lines that parsed, for the preview; null entries are invalid lines */
  preview: (PreviewLine | null)[];
  discount: { percent?: bigint; fixed?: bigint };
  valid: boolean;
  payloadLines: Record<string, unknown>[];
  discountPayload: { percent: string | null; fixed: string | null };
};

const MAX_QTY = 1_000_000_000n * 10n ** BigInt(QTY_SCALE);
const MAX_DIM = 10000n * 10n ** BigInt(DIM_SCALE);
const MAX_WASTE = 1000n * 10n ** BigInt(PCT_SCALE);

export function parseDraft(d: Draft): Parsed {
  const lineErrors: LineErrors[] = [];
  const preview: (PreviewLine | null)[] = [];
  const payloadLines: Record<string, unknown>[] = [];
  let valid = true;
  for (const l of d.lines) {
    const e: LineErrors = {};
    if (!l.description.trim()) e.description = 'اكتب وصف البند';
    const qty = parseDecimal(l.qty, QTY_SCALE);
    if (qty === null || qty <= 0n || qty > MAX_QTY)
      e.qty = 'كمية غير صحيحة (حتى 3 أرقام عشرية)';
    let width = 0n;
    let height = 0n;
    let waste = 0n;
    if (l.mode === 'area') {
      const w = parseDecimal(l.width, DIM_SCALE);
      if (w === null || w <= 0n || w > MAX_DIM)
        e.width = 'العرض بالمتر (حتى 4 عشرية)';
      else width = w;
      const h = parseDecimal(l.height, DIM_SCALE);
      if (h === null || h <= 0n || h > MAX_DIM)
        e.height = 'الارتفاع بالمتر (حتى 4 عشرية)';
      else height = h;
      if (l.waste.trim() !== '') {
        const x = parseDecimal(l.waste, PCT_SCALE);
        if (x === null || x > MAX_WASTE) e.waste = 'نسبة غير صحيحة';
        else waste = x;
      }
    }
    const price = parseMoney(l.price);
    if (!price.ok) e.price = 'اكتب سعر الوحدة بالجنيه';
    const cost =
      l.cost.trim() === ''
        ? ({ ok: true, piasters: 0n } as const)
        : parseMoney(l.cost);
    if (!cost.ok) e.cost = 'تكلفة غير صحيحة';
    lineErrors.push(e);
    if (Object.keys(e).length) {
      valid = false;
      preview.push(null);
      continue;
    }
    preview.push({
      mode: l.mode,
      qty: qty!,
      width,
      height,
      waste,
      unitPrice: price.ok ? price.piasters : 0n,
      cost: cost.ok ? cost.piasters : 0n,
      setup: l.setup,
    });
    const p: Record<string, unknown> = {
      description: l.description.trim(),
      pricing_mode: l.mode,
      quantity: toPlain(l.qty),
      unit_price: String(price.ok ? price.piasters : 0n),
      expected_cost: String(cost.ok ? cost.piasters : 0n),
      unit_label: l.unitLabel.trim() || null,
      is_setup_charge: l.setup,
    };
    if (l.mode === 'area') {
      p.width_m = toPlain(l.width);
      p.height_m = toPlain(l.height);
      p.waste_percent = l.waste.trim() ? toPlain(l.waste) : '0';
    }
    payloadLines.push(p);
  }
  const discount: { percent?: bigint; fixed?: bigint } = {};
  let discountError: string | undefined;
  const discountPayload = {
    percent: null as string | null,
    fixed: null as string | null,
  };
  if (d.discountMode === 'percent') {
    const x = parseDecimal(d.discountPercent, PCT_SCALE);
    if (x === null || x > 10000n) discountError = 'نسبة الخصم من 0 إلى 100';
    else {
      discount.percent = x;
      discountPayload.percent = toPlain(d.discountPercent);
    }
  } else if (d.discountMode === 'fixed') {
    const m = parseMoney(d.discountFixed);
    if (!m.ok) discountError = 'اكتب مبلغ الخصم بالجنيه';
    else {
      discount.fixed = m.piasters;
      discountPayload.fixed = String(m.piasters);
    }
  }
  if (discountError) valid = false;
  return {
    lineErrors,
    discountError,
    preview,
    discount,
    valid,
    payloadLines,
    discountPayload,
  };
}

/** Typed number text (Arabic digits allowed) as plain Latin text for the server. */
function toPlain(s: string): string {
  return s
    .replace(/[٠-٩]/g, (c) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)))
    .replace(/[۰-۹]/g, (c) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c)))
    .replace(/٫/g, '.')
    .replace(/\s/g, '');
}

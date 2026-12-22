/**
 * Client-side PREVIEW of quotation totals. The server is the authority and its numbers are shown after saving.
 * Follows docs/contracts/clients-quotations.md "Calculation": exact bigint math, round half up once per line.
 * Scaled integers: quantity x1000, width/height x10000, percents x100.
 */
import { toLatinDigits } from '../../lib/money';

export const QTY_SCALE = 3;
export const DIM_SCALE = 4;
export const PCT_SCALE = 2;

/** Parse a non-negative decimal typed in Arabic or Latin digits into an integer scaled by 10^scale. Null when invalid or too precise. */
export function parseDecimal(text: string, scale: number): bigint | null {
  const s = toLatinDigits(text)
    .replace(/[\s\u200e\u200f\u00a0]/g, '')
    .replace(/٫/g, '.');
  const m = /^(\d+)(?:\.(\d*))?$/.exec(s);
  if (!m) return null;
  const frac = m[2] ?? '';
  if (frac.length > scale) return null;
  return (
    BigInt(m[1]!) * 10n ** BigInt(scale) +
    BigInt(frac.padEnd(scale, '0') || '0')
  );
}

/** Scaled integer back to plain text, trailing zeros trimmed: 13200n,3 -> '13.2'. */
export function scaledToText(v: bigint, scale: number): string {
  const d = 10n ** BigInt(scale);
  const frac = (v % d).toString().padStart(scale, '0').replace(/0+$/, '');
  return `${v / d}${frac ? '.' + frac : ''}`;
}

/** Round half up for a non-negative numerator and positive denominator. */
export function roundDiv(num: bigint, den: bigint): bigint {
  return (num * 2n + den) / (den * 2n);
}

export type PreviewLine = {
  mode: 'unit' | 'area';
  qty: bigint; // x1000
  width: bigint; // x10000 (area)
  height: bigint; // x10000 (area)
  waste: bigint; // x100 (area)
  unitPrice: bigint; // piasters
  cost: bigint; // piasters, whole line
  setup: boolean;
};

/** line_total = round_half_up(billable quantity x unit_price). */
export function lineTotal(l: PreviewLine): bigint {
  if (l.mode === 'unit') return roundDiv(l.qty * l.unitPrice, 1000n);
  // billable = w x h x q x (1 + waste/100); factor (10000 + waste x100) / 10000
  const num = l.width * l.height * l.qty * (10000n + l.waste) * l.unitPrice;
  return roundDiv(num, 10n ** 15n);
}

export type Totals = {
  subtotal: bigint;
  expectedCost: bigint;
  discountAmount: bigint;
  total: bigint;
  expectedMargin: bigint;
  setupSum: bigint;
  discountTooBig: boolean;
};

export function totals(
  lines: PreviewLine[],
  discount: { percent?: bigint; fixed?: bigint },
): Totals {
  let subtotal = 0n;
  let expectedCost = 0n;
  let setupSum = 0n;
  for (const l of lines) {
    const t = lineTotal(l);
    subtotal += t;
    expectedCost += l.cost;
    if (l.setup) setupSum += t;
  }
  const discountAmount =
    discount.fixed !== undefined
      ? discount.fixed
      : discount.percent !== undefined
        ? roundDiv(subtotal * discount.percent, 10000n)
        : 0n;
  const total = subtotal - discountAmount;
  return {
    subtotal,
    expectedCost,
    discountAmount,
    total,
    expectedMargin: total - expectedCost,
    setupSum,
    discountTooBig: discountAmount > subtotal,
  };
}

/** margin / total x 100 with 2 decimals (half up on the magnitude); null when total is 0. */
export function marginPercentText(
  margin: bigint,
  total: bigint,
): string | null {
  if (total === 0n) return null;
  const neg = margin < 0n !== total < 0n && margin !== 0n;
  const a = margin < 0n ? -margin : margin;
  const t = total < 0n ? -total : total;
  const v = roundDiv(a * 10000n, t);
  return `${neg ? '-' : ''}${v / 100n}.${(v % 100n).toString().padStart(2, '0')}`;
}

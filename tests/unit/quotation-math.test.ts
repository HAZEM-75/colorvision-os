import { describe, expect, it } from 'vitest';
import {
  lineTotal,
  marginPercentText,
  parseDecimal,
  roundDiv,
  totals,
  type PreviewLine,
} from '../../src/features/quotations/math';

const unit = (
  qty: string,
  price: number,
  cost = 0,
  setup = false,
): PreviewLine => ({
  mode: 'unit',
  qty: parseDecimal(qty, 3)!,
  width: 0n,
  height: 0n,
  waste: 0n,
  unitPrice: BigInt(price),
  cost: BigInt(cost),
  setup,
});
const area = (
  w: string,
  h: string,
  q: string,
  waste: string,
  price: number,
): PreviewLine => ({
  mode: 'area',
  qty: parseDecimal(q, 3)!,
  width: parseDecimal(w, 4)!,
  height: parseDecimal(h, 4)!,
  waste: parseDecimal(waste, 2)!,
  unitPrice: BigInt(price),
  cost: 0n,
  setup: false,
});

describe('quotation preview math', () => {
  it('rounds half up in piasters, once per line', () => {
    expect(roundDiv(5n, 10n)).toBe(1n);
    expect(roundDiv(4n, 10n)).toBe(0n);
    expect(lineTotal(unit('0.5', 101))).toBe(51n); // 50.5
    expect(lineTotal(unit('0.5', 1))).toBe(1n);
    expect(lineTotal(unit('0.001', 499))).toBe(0n); // 0.499
  });
  it('area pricing with waste', () => {
    // 2 x 3 m, qty 2, waste 10% => 13.2 m2 x 5000 = 66000
    expect(lineTotal(area('2', '3', '2', '10', 5000))).toBe(66000n);
    // 0.1234 x 0.5 x 1 x 1.005 x 100 = 6.20085 -> 6
    expect(lineTotal(area('0.1234', '0.5', '1', '0.5', 100))).toBe(6n);
  });
  it('subtotal sums rounded lines, percent discount rounds half up', () => {
    const t = totals([unit('0.5', 101), unit('1', 50)], { percent: 5000n });
    expect(t.subtotal).toBe(101n); // 51 + 50
    expect(t.discountAmount).toBe(51n); // 50.5
    expect(t.total).toBe(50n);
  });
  it('fixed discount, setup charge sum, margin', () => {
    const t = totals([unit('1', 10000, 6000), unit('1', 2000, 0, true)], {
      fixed: 1000n,
    });
    expect(t.subtotal).toBe(12000n);
    expect(t.total).toBe(11000n);
    expect(t.setupSum).toBe(2000n);
    expect(t.expectedMargin).toBe(5000n);
    expect(marginPercentText(t.expectedMargin, t.total)).toBe('45.45');
    expect(totals([unit('1', 100)], { fixed: 200n }).discountTooBig).toBe(true);
  });
  it('margin percent is null at zero total and negative when below cost', () => {
    expect(marginPercentText(0n, 0n)).toBeNull();
    expect(marginPercentText(-500n, 1000n)).toBe('-50.00');
  });
  it('parses Arabic digits and refuses extra decimals', () => {
    expect(parseDecimal('٢٫٥', 4)).toBe(25000n);
    expect(parseDecimal('1.23456', 4)).toBeNull();
    expect(parseDecimal('', 3)).toBeNull();
    expect(parseDecimal('-1', 3)).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { parseCount, parseQuantity } from '../../src/features/inventory/pure';
import { buildLines, newLine } from '../../src/features/money-out/fields';
import {
  newDraft,
  toRpcLines,
} from '../../src/features/opening-balances/lines';

describe('stock quantities', () => {
  it('accepts up to three decimals and Arabic digits', () => {
    expect(parseQuantity('12.5')).toBe(12.5);
    expect(parseQuantity('١٢٫٥')).toBe(12.5);
    expect(parseQuantity('0.001')).toBe(0.001);
  });
  it('refuses zero, negatives, four decimals and text', () => {
    for (const t of ['0', '-1', '1.2345', 'abc', '', '1e3', '1,5'])
      expect(parseQuantity(t)).toBeNull();
  });
  it('a count may be zero', () => {
    expect(parseCount('0')).toBe(0);
    expect(parseCount('7')).toBe(7);
    expect(parseCount('-1')).toBeNull();
  });
});

describe('stock lines in documents', () => {
  it('needs a material and a quantity', () => {
    const l = { ...newLine('stock'), amount: '100' };
    expect('error' in buildLines([l])).toBe(true);
    expect('error' in buildLines([{ ...l, material: 'm1' }])).toBe(true);
    const ok = buildLines([{ ...l, material: 'm1', quantity: '2.5' }]);
    expect(ok).toEqual({
      lines: [
        expect.objectContaining({
          kind: 'stock',
          material_id: 'm1',
          quantity: 2.5,
          amount: 10000,
        }),
      ],
    });
  });
});

describe('opening stock line', () => {
  it('sends material, quantity and the total value', () => {
    const d = {
      ...newDraft('stock'),
      party: 'm1',
      quantity: '20',
      amount: '80',
    };
    expect(toRpcLines([d])).toEqual({
      ok: true,
      lines: [{ kind: 'stock', material_id: 'm1', quantity: 20, amount: 8000 }],
    });
  });
  it('refuses a missing quantity, material or value', () => {
    const base = {
      ...newDraft('stock'),
      party: 'm1',
      quantity: '20',
      amount: '80',
    };
    expect(toRpcLines([{ ...base, quantity: '' }]).ok).toBe(false);
    expect(toRpcLines([{ ...base, party: '' }]).ok).toBe(false);
    expect(toRpcLines([{ ...base, amount: '' }]).ok).toBe(false);
  });
});

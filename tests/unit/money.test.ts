import { describe, expect, it } from 'vitest';
import { formatMoney, parseMoney } from '../../src/lib/money';

const ok = (s: string, opts?: { allowNegative?: boolean }) => {
  const r = parseMoney(s, opts);
  return r.ok ? r.piasters : r.reason;
};

describe('parseMoney', () => {
  it('parses Latin and Arabic input to piasters', () => {
    expect(ok('1234.5')).toBe(123450n);
    expect(ok('1,234.50')).toBe(123450n);
    expect(ok('١٢٣٤٫٥٠')).toBe(123450n);
    expect(ok('١٬٢٣٤٫٥٠')).toBe(123450n);
    expect(ok('0.05')).toBe(5n);
    expect(ok('12')).toBe(1200n);
    expect(ok('12.')).toBe(1200n);
  });
  it('rejects more than 2 decimals, empty, junk, ambiguous commas', () => {
    expect(ok('1.234')).toBe('decimals');
    expect(ok('  ')).toBe('empty');
    expect(ok('abc')).toBe('invalid');
    expect(ok('1,5')).toBe('invalid');
    expect(ok('1.2.3')).toBe('invalid');
  });
  it('rejects negatives unless allowed', () => {
    expect(ok('-5')).toBe('negative');
    expect(ok('-5', { allowNegative: true })).toBe(-500n);
    expect(ok('-0')).toBe(0n);
  });
  it('rejects overflow beyond 12 digits of pounds, keeps exactness below', () => {
    expect(ok('1000000000000')).toBe('too_large');
    expect(ok('999999999999.99')).toBe(99999999999999n);
  });
});

describe('formatMoney', () => {
  it('formats with Latin digits and currency', () => {
    expect(formatMoney(123450n)).toBe('1,234.50 ج.م');
    expect(formatMoney(5n)).toBe('0.05 ج.م');
  });
});

import { describe, expect, it } from 'vitest';
import {
  cairoDateValue,
  isFormulaLike,
  piastersToPounds,
  safeSheetName,
  toCell,
} from '../../src/lib/export/pure';

describe('export pure parts', () => {
  it('formula guard keeps text as text without a prefix', () => {
    for (const s of ['=1+1', '+5', '-5', '@SUM(A1)', '\tx'])
      expect(isFormulaLike(s)).toBe(true);
    expect(isFormulaLike('عميل')).toBe(false);
    expect(toCell('text', '=HYPERLINK("x")')).toEqual({
      value: '=HYPERLINK("x")',
      numFmt: '@',
    });
    expect(toCell('text', 'abc')).toEqual({ value: 'abc' });
  });
  it('piasters to pounds is exact', () => {
    expect(piastersToPounds(12345n)).toBe(123.45);
    expect(piastersToPounds(5n)).toBe(0.05);
    expect(piastersToPounds(-1050n)).toBe(-10.5);
    expect(piastersToPounds('99999999999999')).toBe(999999999999.99);
    expect(toCell('money', 100n).value).toBe(1);
  });
  it('dates become Cairo wall-clock cells', () => {
    expect(cairoDateValue('2026-03-05', false)?.toISOString()).toBe(
      '2026-03-05T00:00:00.000Z',
    );
    // 22:30 UTC in winter is 00:30 next day in Cairo (UTC+2)
    expect(cairoDateValue('2026-01-10T22:30:00Z', true)?.toISOString()).toBe(
      '2026-01-11T00:30:00.000Z',
    );
    expect(toCell('date', 'garbage')).toEqual({
      value: 'garbage',
      numFmt: '@',
    });
    expect(toCell('date', null)).toEqual({ value: null });
  });
  it('sheet names are valid', () => {
    expect(safeSheetName('a/b:c'.repeat(10)).length).toBeLessThanOrEqual(31);
    expect(safeSheetName('///')).toBe('Sheet');
  });
});

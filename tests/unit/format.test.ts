import { expect, test } from 'vitest';
import { formatEgp } from '../../src/format';

test('formats piasters with 2 decimals', () => {
  expect(formatEgp(10000000n)).toBe('100,000.00 ج.م');
  expect(formatEgp(-5n)).toBe('-0.05 ج.م');
});

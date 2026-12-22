import { describe, expect, test } from 'vitest';
import {
  whatsappMessage,
  whatsappPhone,
  whatsappUrl,
} from '../../src/features/quotation-print/whatsapp';

describe('whatsappPhone', () => {
  test.each([
    ['01012345678', '201012345678'],
    ['+20 101 234 5678', '201012345678'],
    ['00201012345678', '201012345678'],
    ['201012345678', '201012345678'],
    ['١٠١٢٣٤٥٦٧٨', '201012345678'],
    ['+966 50 123 4567', '966501234567'],
    ['0225551234', '20225551234'],
  ])('%s', (i, o) => expect(whatsappPhone(i)).toBe(o));
  test.each([[null], [''], ['abc'], ['123']])('invalid %s', (i) =>
    expect(whatsappPhone(i)).toBeNull(),
  );
});

describe('message', () => {
  const text = whatsappMessage({
    clientName: 'أحمد',
    number: 'Q-1',
    total: 123450n,
    validUntil: '2027-01-15',
  });
  test('has name, number, total, validity, attach note', () => {
    expect(text).toContain('أحمد');
    expect(text).toContain('Q-1');
    expect(text).toContain('1,234.50 ج.م');
    expect(text).toContain('15/01/2027');
    expect(text).toContain('مرفق');
  });
  test('url with and without phone', () => {
    expect(whatsappUrl('01012345678', 'x')).toBe(
      'https://wa.me/201012345678?text=x',
    );
    expect(whatsappUrl(null, 'x')).toBe('https://wa.me/?text=x');
  });
});

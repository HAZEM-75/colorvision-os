import { toLatinDigits } from '../../lib/money';

/** Mirrors public.normalize_arabic for filtering the *_search columns. */
export function normalizeArabic(s: string): string {
  return toLatinDigits(s)
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

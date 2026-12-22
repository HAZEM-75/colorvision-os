/** Money parsing and formatting. Money is bigint piasters; no floats anywhere in this file. */
import { formatEgp } from '../format';

export const MAX_POUNDS_DIGITS = 12;

export type MoneyResult =
  | { ok: true; piasters: bigint }
  | {
      ok: false;
      reason: 'empty' | 'invalid' | 'negative' | 'decimals' | 'too_large';
    };

const ARABIC_INDIC = '٠١٢٣٤٥٦٧٨٩';
const EXT_INDIC = '۰۱۲۳۴۵۶۷۸۹';

/** Turn Arabic-Indic and Persian digits into Latin digits. */
export function toLatinDigits(s: string): string {
  return s.replace(/[٠-٩۰-۹]/g, (c) => {
    const i = ARABIC_INDIC.indexOf(c);
    return String(i >= 0 ? i : EXT_INDIC.indexOf(c));
  });
}

/**
 * Parse typed pounds into piasters. Accepts "1234.5", "1,234.50", "١٢٣٤٫٥٠" ("٬" or "," group thousands,
 * "." or "٫" is the decimal mark). Commas must group by three, so "1,5" is rejected, not guessed.
 */
export function parseMoney(
  text: string,
  opts: { allowNegative?: boolean } = {},
): MoneyResult {
  let s = toLatinDigits(text)
    .replace(/[\s\u200e\u200f\u00a0]/g, '')
    .replace(/٬/g, ',')
    .replace(/٫/g, '.');
  if (s === '') return { ok: false, reason: 'empty' };
  let neg = false;
  if (s.startsWith('-') || s.startsWith('−')) {
    neg = true;
    s = s.slice(1);
  }
  const m = /^(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d*))?$/.exec(s);
  if (!m) return { ok: false, reason: 'invalid' };
  const whole = (m[1] ?? '').replace(/,/g, '');
  const frac = m[2] ?? '';
  if (frac.length > 2) return { ok: false, reason: 'decimals' };
  if (whole.replace(/^0+(?=\d)/, '').length > MAX_POUNDS_DIGITS)
    return { ok: false, reason: 'too_large' };
  const piasters = BigInt(whole) * 100n + BigInt(frac.padEnd(2, '0') || '0');
  if (neg && piasters !== 0n) {
    if (!opts.allowNegative) return { ok: false, reason: 'negative' };
    return { ok: true, piasters: -piasters };
  }
  return { ok: true, piasters };
}

export const MONEY_ERROR_AR: Record<
  Exclude<MoneyResult, { ok: true }>['reason'],
  string
> = {
  empty: 'اكتب المبلغ',
  invalid: 'المبلغ غير مفهوم، اكتب أرقام فقط مثل 1250.50',
  negative: 'المبلغ لا يمكن أن يكون بالسالب',
  decimals: 'المبلغ يقبل خانتين عشريتين فقط',
  too_large: 'المبلغ كبير أكثر من اللازم',
};

/** '1,234.50 ج.م' with Latin digits. */
export function formatMoney(piasters: bigint): string {
  return formatEgp(piasters);
}

/** Plain pounds text for an input field, e.g. 123450n -> '1234.50'. */
export function piastersToInput(piasters: bigint): string {
  const neg = piasters < 0n;
  const abs = neg ? -piasters : piasters;
  return `${neg ? '-' : ''}${abs / 100n}.${(abs % 100n).toString().padStart(2, '0')}`;
}

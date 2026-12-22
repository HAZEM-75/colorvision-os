/** Pure helpers for the WhatsApp link. Nothing is ever sent automatically: the link only opens a prefilled chat. */
import { formatMoney } from '../../lib/money';
import { formatDate } from '../../lib/dates';
import { toLatinDigits } from '../../lib/money';

/** Phone to international digits for wa.me (Egypt default), or null when it cannot be a phone number. */
export function whatsappPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const t = toLatinDigits(raw).trim();
  const intl = t.startsWith('+') || t.startsWith('00');
  let d = t.replace(/\D/g, '');
  if (t.startsWith('00')) d = d.slice(2);
  if (d.length < 8 || d.length > 15) return null;
  if (intl) return d;
  if (d.startsWith('20') && d.length === 12) return d;
  if (d.startsWith('0')) d = d.slice(1);
  // Egyptian mobiles are 10 digits after the leading 0 is dropped (1xxxxxxxxx); landlines 8-9 digits.
  return d.length >= 8 && d.length <= 10 ? `20${d}` : null;
}

export function whatsappMessage(m: {
  clientName: string;
  number: string;
  total: bigint;
  validUntil: string | null;
}): string {
  return [
    `السلام عليكم ${m.clientName}،`,
    `نرسل لحضرتك عرض السعر رقم ${m.number} بإجمالي ${formatMoney(m.total)}.`,
    m.validUntil ? `العرض ساري حتى ${formatDate(m.validUntil)}.` : '',
    'مرفق عرض السعر (PDF).',
    'في انتظار رد حضرتك، وشكرًا لثقتكم.',
  ]
    .filter(Boolean)
    .join('\n');
}

export function whatsappUrl(
  phone: string | null | undefined,
  text: string,
): string {
  const p = whatsappPhone(phone);
  return `https://wa.me/${p ?? ''}?text=${encodeURIComponent(text)}`;
}

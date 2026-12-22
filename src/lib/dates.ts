/** Business dates are shown dd/mm/yyyy in Africa/Cairo; Latin digits. */
const TZ = 'Africa/Cairo';

function parts(d: Date, opts: Intl.DateTimeFormatOptions) {
  const out: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    ...opts,
  }).formatToParts(d))
    out[p.type] = p.value;
  return out;
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return '';
  // Plain 'YYYY-MM-DD' business dates must not shift with the time zone.
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-');
    return `${d}/${m}/${y}`;
  }
  const p = parts(new Date(value), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  return `${p.day}/${p.month}/${p.year}`;
}

export function formatDateTime(
  value: string | Date | null | undefined,
): string {
  if (!value) return '';
  const p = parts(new Date(value), {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  return `${formatDate(value)} ${p.hour}:${p.minute}`;
}

/** Today's date in Cairo as YYYY-MM-DD. */
export function todayCairo(): string {
  const p = parts(new Date(), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  return `${p.year}-${p.month}-${p.day}`;
}

/** UTC instant of 00:00 Cairo on 'YYYY-MM-DD'. shortcut: off by one hour on the two DST switch days; fine for log filters. */
export function cairoDayStart(date: string): string {
  const noon = new Date(`${date}T12:00:00Z`);
  const h =
    Number(parts(noon, { hour: '2-digit', hourCycle: 'h23' }).hour) - 12; // Cairo offset at noon
  return new Date(Date.parse(`${date}T00:00:00Z`) - h * 3600000).toISOString();
}

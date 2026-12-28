/** Pure parts of the Excel export. No DOM, no ExcelJS: unit-tested in tests/unit/export.test.ts. */
export type ColumnType = 'text' | 'money' | 'date' | 'datetime' | 'number';
export type ExportColumn = {
  key: string;
  header: string;
  type?: ColumnType;
  width?: number;
};
export type Row = Record<string, unknown>;
export type CellSpec = {
  value: string | number | Date | null;
  numFmt?: string;
};

export const MONEY_FMT = '#,##0.00';
export const DATE_FMT = 'dd/mm/yyyy';
export const DATETIME_FMT = 'dd/mm/yyyy hh:mm';

/** A text a spreadsheet could read as a formula. Stored as plain text (numFmt "@"), never with a prefix added. */
export const isFormulaLike = (s: string) => /^[=+\-@\t\r]/.test(s);

/** Exact piasters (bigint, integer string or integer number) to a pounds number with 2 decimals. */
export function piastersToPounds(p: bigint | string | number): number {
  const n = typeof p === 'bigint' ? p : BigInt(p);
  const abs = n < 0n ? -n : n;
  const frac = String(abs % 100n).padStart(2, '0');
  return Number(`${n < 0n ? '-' : ''}${abs / 100n}.${frac}`);
}

/** Cairo wall clock as a UTC Date, so Excel shows the same digits the app shows. */
export function cairoDateValue(
  v: string | Date,
  withTime: boolean,
): Date | null {
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const [y, m, d] = v.split('-').map(Number) as [number, number, number];
    return new Date(Date.UTC(y, m - 1, d));
  }
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  const o: Record<string, string> = {};
  const n = (k: string) => Number(o[k] ?? 0);
  for (const p of new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d))
    o[p.type] = p.value;
  return new Date(
    Date.UTC(
      n('year'),
      n('month') - 1,
      n('day'),
      withTime ? n('hour') : 0,
      withTime ? n('minute') : 0,
    ),
  );
}

export function toCell(type: ColumnType | undefined, raw: unknown): CellSpec {
  if (raw === null || raw === undefined || raw === '') return { value: null };
  switch (type) {
    case 'money':
      try {
        return {
          value: piastersToPounds(raw as bigint | string | number),
          numFmt: MONEY_FMT,
        };
      } catch {
        return { value: String(raw), numFmt: '@' };
      }
    case 'number': {
      const n = Number(raw);
      return Number.isFinite(n)
        ? { value: n }
        : { value: String(raw), numFmt: '@' };
    }
    case 'date':
    case 'datetime': {
      const d = cairoDateValue(raw as string | Date, type === 'datetime');
      return d
        ? { value: d, numFmt: type === 'date' ? DATE_FMT : DATETIME_FMT }
        : { value: String(raw), numFmt: '@' };
    }
    default: {
      const s = String(raw);
      return isFormulaLike(s) ? { value: s, numFmt: '@' } : { value: s };
    }
  }
}

export function safeSheetName(name: string): string {
  return (
    name
      .replace(/[\\/?*[\]:]/g, ' ')
      .trim()
      .slice(0, 31) || 'Sheet'
  );
}

/** Image caps for the project report (editable constants). */
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
export const MAX_IMAGES = 50;

/** A standalone ArrayBuffer holding exactly the bytes of what ExcelJS wrote (an ArrayBuffer, or a Uint8Array view of a larger one). */
export function toArrayBuffer(out: ArrayBuffer | Uint8Array): ArrayBuffer {
  if (out instanceof ArrayBuffer) return out;
  return out.buffer.slice(
    out.byteOffset,
    out.byteOffset + out.byteLength,
  ) as ArrayBuffer;
}

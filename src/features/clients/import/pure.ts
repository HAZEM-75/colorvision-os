/** Pure parsing, header matching and validation for the client import. No DOM, no ExcelJS: unit-tested in tests/unit/client-import.test.ts. */

export const MAX_ROWS = 2000;
export const MAX_BYTES = 5 * 1024 * 1024;
export const MAX_NAME_LENGTH = 200;

export const FIELDS = [
  'name',
  'contact_name',
  'phone',
  'phone_alt',
  'email',
  'address',
  'category',
  'notes',
] as const;
export type FieldKey = (typeof FIELDS)[number];
export type Fields = Record<FieldKey, string>;

export const FIELD_LABELS: Record<FieldKey, string> = {
  name: 'الاسم',
  contact_name: 'جهة الاتصال',
  phone: 'الموبايل',
  phone_alt: 'موبايل آخر',
  email: 'البريد',
  address: 'العنوان',
  category: 'التصنيف',
  notes: 'ملاحظات',
};

const ALIASES: Record<FieldKey, string[]> = {
  name: ['الاسم', 'اسم العميل', 'العميل', 'name', 'client name', 'client'],
  contact_name: [
    'جهة الاتصال',
    'جهه الاتصال',
    'المسؤول',
    'الشخص المسؤول',
    'contact name',
    'contact',
  ],
  phone: [
    'الموبايل',
    'موبايل',
    'التليفون',
    'تليفون',
    'الهاتف',
    'رقم الموبايل',
    'رقم التليفون',
    'phone',
    'mobile',
  ],
  phone_alt: [
    'موبايل اخر',
    'موبايل تاني',
    'تليفون اخر',
    'تليفون تاني',
    'phone alt',
    'phone 2',
    'phone2',
    'alt phone',
    'mobile 2',
  ],
  email: ['البريد', 'البريد الالكتروني', 'الايميل', 'ايميل', 'email', 'e mail'],
  address: ['العنوان', 'address'],
  category: ['التصنيف', 'الفئه', 'النوع', 'category'],
  notes: ['ملاحظات', 'ملاحظه', 'notes', 'note'],
};

/** Lowercase, drop BOM/diacritics/tatweel, unify alef/yeh/teh-marbuta, turn separators into single spaces. */
export function normalizeHeader(s: string): string {
  return s
    .replace(/^\uFEFF/, '')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[_\-./]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ALIAS_LOOKUP = new Map<string, FieldKey>();
for (const f of FIELDS)
  for (const a of ALIASES[f]) ALIAS_LOOKUP.set(normalizeHeader(a), f);
for (const f of FIELDS) ALIAS_LOOKUP.set(normalizeHeader(f), f);

export type Mapping = (FieldKey | null)[];

/** Match each header to a field. A field is used by its first column only; later duplicates stay unmapped. */
export function matchHeaders(headers: string[]): Mapping {
  const used = new Set<FieldKey>();
  return headers.map((h) => {
    const f = ALIAS_LOOKUP.get(normalizeHeader(h));
    if (!f || used.has(f)) return null;
    used.add(f);
    return f;
  });
}

/** True when the mapping needs the user's confirmation: no name column, or a non-empty header was not recognised. */
export function mappingNeedsConfirmation(
  headers: string[],
  mapping: Mapping,
): boolean {
  if (!mapping.includes('name')) return true;
  return headers.some((h, i) => h.trim() !== '' && mapping[i] === null);
}

/** Delimiter of the first line, ignoring quoted text. Comma wins ties. */
export function detectDelimiter(text: string): ',' | ';' | '\t' {
  const t = text.replace(/^\uFEFF/, '');
  const count = { ',': 0, ';': 0, '\t': 0 };
  let q = false;
  for (const ch of t) {
    if (ch === '"') q = !q;
    else if (!q && (ch === '\n' || ch === '\r')) break;
    else if (!q && ch in count) count[ch as keyof typeof count]++;
  }
  if (count[';'] > count[','] && count[';'] >= count['\t']) return ';';
  if (count['\t'] > count[','] && count['\t'] > count[';']) return '\t';
  return ',';
}

/** RFC 4180 style CSV: quotes, doubled quotes, newlines inside quotes, BOM, comma / semicolon / tab. */
export function parseCsv(input: string, delimiter?: string): string[][] {
  const text = input.replace(/^\uFEFF/, '');
  const d = delimiter ?? detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let touched = false;
  const endCell = () => {
    row.push(cell);
    cell = '';
  };
  const endRow = () => {
    endCell();
    rows.push(row);
    row = [];
    touched = false;
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') {
      quoted = true;
      touched = true;
    } else if (ch === d) {
      endCell();
      touched = true;
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      endRow();
    } else {
      cell += ch;
      touched = true;
    }
  }
  if (touched || cell !== '' || row.length) endRow();
  return rows;
}

/** Any spreadsheet cell value to display text. Formulas are never evaluated: only their stored result is read. */
export function cellToText(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'bigint') return String(v);
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (v instanceof Date)
    return Number.isNaN(v.getTime()) ? '' : v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if ('richText' in o && Array.isArray(o.richText))
      return o.richText
        .map((p) => cellToText((p as { text?: unknown }).text))
        .join('');
    if ('formula' in o || 'sharedFormula' in o) return cellToText(o.result);
    if ('error' in o) return '';
    if ('text' in o) return cellToText(o.text);
  }
  return '';
}

const blank = (): Fields => ({
  name: '',
  contact_name: '',
  phone: '',
  phone_alt: '',
  email: '',
  address: '',
  category: '',
  notes: '',
});

export type ParsedRow = {
  /** 1-based position among the non-empty data rows; this is `row_no` for find_client_duplicates. */
  index: number;
  /** Row number as seen in the file (header is row 1). */
  sourceRow: number;
  fields: Fields;
};

/** Turn a table (header row first) into rows. Fully empty rows are dropped. */
export function buildRows(table: string[][], mapping: Mapping): ParsedRow[] {
  const out: ParsedRow[] = [];
  for (let r = 1; r < table.length; r++) {
    const cells = table[r]!;
    if (cells.every((c) => c.trim() === '')) continue;
    const fields = blank();
    mapping.forEach((f, c) => {
      if (f) fields[f] = (cells[c] ?? '').trim();
    });
    out.push({ index: out.length + 1, sourceRow: r + 1, fields });
  }
  return out;
}

export type RowError =
  | 'name_missing'
  | 'name_too_long'
  | 'phone_invalid'
  | 'phone_alt_invalid'
  | 'email_invalid';

export const ROW_ERROR_LABELS: Record<RowError, string> = {
  name_missing: 'الاسم ناقص',
  name_too_long: 'الاسم طويل جداً',
  phone_invalid: 'رقم الموبايل غير صحيح',
  phone_alt_invalid: 'الموبايل الآخر غير صحيح',
  email_invalid: 'البريد غير صحيح',
};

// same light check as the single-client form: digits (Arabic or Latin), spaces, +, -, parentheses; at least 7 digits
const phoneOk = (s: string) =>
  !s.trim() ||
  (/^[\d\u0660-\u0669+\-()\s]+$/.test(s) &&
    (s.match(/[\d\u0660-\u0669]/g) ?? []).length >= 7);

export function validateRow(f: Fields): RowError[] {
  const e: RowError[] = [];
  if (!f.name.trim()) e.push('name_missing');
  else if (f.name.trim().length > MAX_NAME_LENGTH) e.push('name_too_long');
  if (!phoneOk(f.phone)) e.push('phone_invalid');
  if (!phoneOk(f.phone_alt)) e.push('phone_alt_invalid');
  if (f.email.trim() && !/^\S+@\S+\.\S+$/.test(f.email.trim()))
    e.push('email_invalid');
  return e;
}

export type DuplicateHit = {
  row_no: number;
  matched_on: 'phone' | 'name';
  client_id: string | null;
  client_number: string | null;
  client_name: string | null;
  is_archived: boolean | null;
  other_row: number | null;
};

export type RowStatus = 'ready' | 'error' | 'file_dup' | 'existing_dup';

export type PreviewRow = ParsedRow & {
  errors: RowError[];
  status: RowStatus;
  existing: DuplicateHit[];
  /** Source row number of the earlier row this one repeats, if any. */
  repeatsRow: number | null;
  repeatsOn: ('phone' | 'name')[];
};

/** Combine validation with the database duplicate report. Priority: error, existing client, repeat inside the file. */
export function classifyRows(
  rows: ParsedRow[],
  hits: DuplicateHit[],
): PreviewRow[] {
  const byRow = new Map<number, DuplicateHit[]>();
  for (const h of hits) {
    const a = byRow.get(h.row_no) ?? [];
    a.push(h);
    byRow.set(h.row_no, a);
  }
  const srcOf = new Map(rows.map((r) => [r.index, r.sourceRow]));
  return rows.map((r) => {
    const errors = validateRow(r.fields);
    const mine = byRow.get(r.index) ?? [];
    const existing = mine.filter((h) => h.client_id !== null);
    const repeats = mine.filter((h) => h.client_id === null);
    const other = repeats.length
      ? Math.min(...repeats.map((h) => h.other_row ?? Infinity))
      : null;
    const status: RowStatus = errors.length
      ? 'error'
      : existing.length
        ? 'existing_dup'
        : repeats.length
          ? 'file_dup'
          : 'ready';
    return {
      ...r,
      errors,
      status,
      existing,
      repeatsRow:
        other !== null && Number.isFinite(other)
          ? (srcOf.get(other) ?? null)
          : null,
      repeatsOn: repeats.map((h) => h.matched_on),
    };
  });
}

export type DupChoice = 'skip' | 'add';

/** Rows that will be sent to create_client. Error rows never; duplicates only when the user chose to add them. */
export function rowsToImport(
  rows: PreviewRow[],
  choices: Record<number, DupChoice>,
): PreviewRow[] {
  return rows.filter(
    (r) =>
      r.status === 'ready' ||
      ((r.status === 'existing_dup' || r.status === 'file_dup') &&
        choices[r.index] === 'add'),
  );
}

/** Arguments for public.create_client; empty strings become null. */
export function createClientArgs(f: Fields): Record<string, unknown> {
  const n = (s: string) => (s.trim() === '' ? null : s.trim());
  return {
    p_name: f.name.trim(),
    p_contact_name: n(f.contact_name),
    p_phone: n(f.phone),
    p_phone_alt: n(f.phone_alt),
    p_email: n(f.email),
    p_address: n(f.address),
    p_category: n(f.category),
    p_notes: n(f.notes),
  };
}

export type ImportOutcome = {
  row: PreviewRow;
  result: 'created' | 'skipped' | 'failed';
  reason?: string;
};

/** Plain-text summary the user can copy. */
export function summaryText(outcomes: ImportOutcome[]): string {
  const count = (k: ImportOutcome['result']) =>
    outcomes.filter((o) => o.result === k).length;
  const lines = [
    `تم إنشاء ${count('created')} عميل، تخطي ${count('skipped')}، فشل ${count('failed')}`,
  ];
  for (const o of outcomes) {
    if (o.result === 'created') continue;
    const label = o.result === 'failed' ? 'فشل' : 'تخطي';
    lines.push(
      `صف ${o.row.sourceRow} (${o.row.fields.name || 'بدون اسم'}): ${label}${o.reason ? ` - ${o.reason}` : ''}`,
    );
  }
  return lines.join('\n');
}

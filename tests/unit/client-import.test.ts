import { describe, expect, it } from 'vitest';
import {
  buildRows,
  cellToText,
  classifyRows,
  createClientArgs,
  detectDelimiter,
  mappingNeedsConfirmation,
  matchHeaders,
  parseCsv,
  rowsToImport,
  summaryText,
  validateRow,
  type DuplicateHit,
  type Fields,
} from '../../src/features/clients/import/pure';

const f = (o: Partial<Fields> = {}): Fields => ({
  name: 'شركة النور',
  contact_name: '',
  phone: '',
  phone_alt: '',
  email: '',
  address: '',
  category: '',
  notes: '',
  ...o,
});

describe('parseCsv', () => {
  it('handles quotes, doubled quotes and newlines inside quotes', () => {
    const t = parseCsv('a,b\r\n"x, y","he said ""hi"""\r\n"l1\nl2",z\r\n');
    expect(t).toEqual([
      ['a', 'b'],
      ['x, y', 'he said "hi"'],
      ['l1\nl2', 'z'],
    ]);
  });
  it('strips a UTF-8 BOM and detects semicolons', () => {
    const t = parseCsv('\uFEFFالاسم;الموبايل\nأحمد;01012345678');
    expect(t[0]).toEqual(['الاسم', 'الموبايل']);
    expect(t[1]).toEqual(['أحمد', '01012345678']);
  });
  it('ignores delimiters inside quotes when detecting', () => {
    expect(detectDelimiter('"a;b;c",d\n')).toBe(',');
    expect(detectDelimiter('a\tb\tc\n')).toBe('\t');
  });
  it('keeps empty trailing cells and no phantom final row', () => {
    expect(parseCsv('a,b,c\n1,,\n')).toEqual([
      ['a', 'b', 'c'],
      ['1', '', ''],
    ]);
  });
});

describe('matchHeaders', () => {
  it('matches Arabic and English headers', () => {
    const h = [
      'الاسم',
      'Phone',
      'موبايل آخر',
      'البريد',
      'contact_name',
      'Notes',
    ];
    expect(matchHeaders(h)).toEqual([
      'name',
      'phone',
      'phone_alt',
      'email',
      'contact_name',
      'notes',
    ]);
  });
  it('is tolerant of BOM, case, alef variants and extra spaces', () => {
    expect(matchHeaders(['\uFEFF Name ', 'ملاحظات', 'جهه الاتصال'])).toEqual([
      'name',
      'notes',
      'contact_name',
    ]);
  });
  it('maps a field only once and flags unknown headers', () => {
    const h = ['الاسم', 'name', 'مجهول'];
    const m = matchHeaders(h);
    expect(m).toEqual(['name', null, null]);
    expect(mappingNeedsConfirmation(h, m)).toBe(true);
    expect(mappingNeedsConfirmation(['name'], ['name'])).toBe(false);
    expect(mappingNeedsConfirmation(['phone'], ['phone'])).toBe(true);
  });
});

describe('validateRow', () => {
  it('accepts a clean row', () => {
    expect(validateRow(f({ phone: '010 1234 5678', email: 'a@b.co' }))).toEqual(
      [],
    );
  });
  it('reports each problem', () => {
    expect(validateRow(f({ name: ' ' }))).toEqual(['name_missing']);
    expect(validateRow(f({ name: 'x'.repeat(201) }))).toEqual([
      'name_too_long',
    ]);
    expect(validateRow(f({ phone: '123' }))).toEqual(['phone_invalid']);
    expect(validateRow(f({ phone_alt: 'abc' }))).toEqual(['phone_alt_invalid']);
    expect(validateRow(f({ email: 'nope' }))).toEqual(['email_invalid']);
  });
  it('accepts Arabic-Indic digits', () => {
    expect(validateRow(f({ phone: '٠١٠١٢٣٤٥٦٧٨' }))).toEqual([]);
  });
});

describe('cellToText', () => {
  it('reads formula cells as their stored result, never evaluating', () => {
    expect(cellToText({ formula: '1+1', result: 2 })).toBe('2');
    expect(cellToText({ formula: 'HYPERLINK("x")' })).toBe('');
  });
  it('keeps formula-looking strings as plain text', () => {
    expect(cellToText('=cmd|calc')).toBe('=cmd|calc');
    expect(cellToText('+201012345678')).toBe('+201012345678');
  });
  it('handles rich text, hyperlinks, numbers, dates and errors', () => {
    expect(cellToText({ richText: [{ text: 'a' }, { text: 'b' }] })).toBe('ab');
    expect(cellToText({ text: 'site', hyperlink: 'http://x' })).toBe('site');
    expect(cellToText(1012345678)).toBe('1012345678');
    expect(cellToText(new Date('2026-03-04T00:00:00Z'))).toBe('2026-03-04');
    expect(cellToText({ error: '#N/A' })).toBe('');
    expect(cellToText(null)).toBe('');
  });
});

describe('buildRows / classifyRows / import selection', () => {
  const table = [
    ['الاسم', 'الموبايل'],
    ['أ', '01011111111'],
    ['', ''],
    ['ب', '01011111111'],
    ['', '123'],
  ];
  const rows = buildRows(table, ['name', 'phone']);
  it('drops empty rows and keeps source row numbers', () => {
    expect(rows.map((r) => [r.index, r.sourceRow])).toEqual([
      [1, 2],
      [2, 4],
      [3, 5],
    ]);
  });
  const hit = (o: Partial<DuplicateHit>): DuplicateHit => ({
    row_no: 1,
    matched_on: 'phone',
    client_id: null,
    client_number: null,
    client_name: null,
    is_archived: null,
    other_row: null,
    ...o,
  });
  const preview = classifyRows(rows, [
    hit({
      row_no: 1,
      client_id: 'c1',
      client_number: 'C-1',
      client_name: 'أ',
      is_archived: true,
    }),
    hit({ row_no: 2, other_row: 1 }),
  ]);
  it('applies priority error > existing > file duplicate', () => {
    expect(preview.map((p) => p.status)).toEqual([
      'existing_dup',
      'file_dup',
      'error',
    ]);
    expect(preview[1]!.repeatsRow).toBe(2);
  });
  it('imports duplicates only when chosen, never error rows', () => {
    expect(rowsToImport(preview, {})).toHaveLength(0);
    expect(
      rowsToImport(preview, { 1: 'add', 3: 'add' }).map((r) => r.index),
    ).toEqual([1]);
  });
  it('builds create_client args with nulls for empty cells', () => {
    expect(createClientArgs(f({ phone: ' 010 ' }))).toMatchObject({
      p_name: 'شركة النور',
      p_phone: '010',
      p_email: null,
    });
  });
  it('writes a copyable summary', () => {
    const s = summaryText([
      { row: preview[0]!, result: 'created' },
      { row: preview[1]!, result: 'failed', reason: 'سبب' },
    ]);
    expect(s).toContain('تم إنشاء 1');
    expect(s).toContain('فشل 1');
    expect(s).toContain('صف 4');
  });
});

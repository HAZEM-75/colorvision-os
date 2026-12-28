/** Reads the first sheet of an .xlsx or a .csv into a plain string table. ExcelJS is loaded only when an .xlsx is picked. */
import { MAX_BYTES, MAX_ROWS, cellToText, parseCsv } from './pure';

export class ImportFileError extends Error {}

const MAX_SCAN_ROWS = MAX_ROWS * 5;

export async function readTable(file: File): Promise<string[][]> {
  if (file.size > MAX_BYTES)
    throw new ImportFileError('الملف أكبر من 5 ميجا. قسّمه لملفات أصغر.');
  const name = file.name.toLowerCase();
  let table: string[][];
  if (name.endsWith('.csv')) {
    table = parseCsv(await file.text());
  } else if (name.endsWith('.xlsx')) {
    table = await readXlsx(await file.arrayBuffer());
  } else {
    throw new ImportFileError('الملف لازم يكون Excel بامتداد xlsx أو CSV.');
  }
  if (table.length === 0 || table.every((r) => r.every((c) => c.trim() === '')))
    throw new ImportFileError('الملف فاضي.');
  if (table.length - 1 > MAX_ROWS)
    throw new ImportFileError(
      `الملف فيه أكتر من ${MAX_ROWS} صف. قسّمه لملفات أصغر.`,
    );
  return table;
}

async function readXlsx(buf: ArrayBuffer): Promise<string[][]> {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buf);
  } catch {
    throw new ImportFileError('مش قادر أقرا الملف. اتأكد إنه Excel سليم.');
  }
  const ws = wb.worksheets[0];
  if (!ws) throw new ImportFileError('الملف مفيهوش أوراق.');
  if (ws.rowCount > MAX_SCAN_ROWS)
    throw new ImportFileError(
      `الملف فيه أكتر من ${MAX_ROWS} صف. قسّمه لملفات أصغر.`,
    );
  const out: string[][] = [];
  const cols = ws.columnCount;
  for (let r = 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const cells: string[] = [];
    for (let c = 1; c <= cols; c++)
      cells.push(cellToText(row.getCell(c).value));
    out.push(cells);
  }
  // drop trailing blank rows so the row cap counts real rows
  while (out.length && out[out.length - 1]!.every((c) => c.trim() === ''))
    out.pop();
  return out;
}

/// <reference lib="webworker" />
import ExcelJS from 'exceljs';
import {
  safeSheetName,
  toArrayBuffer,
  toCell,
  type ExportColumn,
  type Row,
} from './pure';

export type SheetImage = {
  row: number; // 1-based sheet row, header is row 1
  col: number; // 0-based column
  data: Uint8Array;
  width: number;
  height: number;
};
export type SheetInput = {
  name: string;
  columns: ExportColumn[];
  rows: Row[];
  images?: SheetImage[];
};
export type WorkerIn = { sheets: SheetInput[] };
export type WorkerOut =
  | { type: 'progress'; done: number; total: number }
  | { type: 'done'; buffer: ArrayBuffer }
  | { type: 'error'; message: string };

const post = (m: WorkerOut, t?: Transferable[]) =>
  (self as unknown as Worker).postMessage(m, t ?? []);

self.onmessage = async (e: MessageEvent<WorkerIn>) => {
  try {
    const { sheets } = e.data;
    const total = sheets.reduce((n, s) => n + s.rows.length, 0);
    let done = 0;
    const wb = new ExcelJS.Workbook();
    const used = new Set<string>();
    for (const s of sheets) {
      let name = safeSheetName(s.name);
      while (used.has(name.toLowerCase()))
        name = safeSheetName(`${name.slice(0, 28)} ${used.size}`);
      used.add(name.toLowerCase());
      const ws = wb.addWorksheet(name, {
        views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }],
      });
      ws.columns = s.columns.map((c) => ({
        header: c.header,
        key: c.key,
        width:
          c.width ?? (c.type === 'money' ? 16 : c.type === 'date' ? 13 : 24),
      }));
      ws.getRow(1).font = { bold: true };
      for (const r of s.rows) {
        const row = ws.addRow({});
        s.columns.forEach((c, i) => {
          const spec = toCell(c.type, r[c.key]);
          const cell = row.getCell(i + 1);
          cell.value = spec.value;
          if (spec.numFmt) cell.numFmt = spec.numFmt;
          // plain strings are never parsed as formulas by ExcelJS; align text for RTL
          if (typeof spec.value === 'string')
            cell.alignment = { horizontal: 'right' };
        });
        if (++done % 500 === 0) post({ type: 'progress', done, total });
      }
      if (s.columns.length && s.rows.length)
        ws.autoFilter = {
          from: { row: 1, column: 1 },
          to: { row: 1, column: s.columns.length },
        };
      for (const im of s.images ?? []) {
        const id = wb.addImage({
          buffer: im.data as unknown as ExcelJS.Buffer,
          extension: 'jpeg',
        });
        ws.addImage(id, {
          tl: { col: im.col, row: im.row - 1 },
          ext: { width: im.width, height: im.height },
        });
        ws.getRow(im.row).height = Math.max(
          ws.getRow(im.row).height ?? 15,
          im.height * 0.75,
        );
      }
    }
    post({ type: 'progress', done: total, total });
    // In a browser ExcelJS returns a Uint8Array view, not an ArrayBuffer: only an ArrayBuffer can be transferred.
    const buf = toArrayBuffer(await wb.xlsx.writeBuffer());
    post({ type: 'done', buffer: buf }, [buf]);
  } catch (err) {
    post({
      type: 'error',
      message: err instanceof Error ? err.message : 'export',
    });
  }
};

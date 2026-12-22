/** Main-thread side of the Excel export. Cancel = abort the signal (the worker is terminated). */
import type { ExportColumn, Row } from './pure';
import type { SheetImage, SheetInput, WorkerOut } from './export.worker';

export type SheetSource = {
  name: string;
  columns: ExportColumn[];
  rows?: Row[];
  /** Pages through the data with the current filters. Return fewer than `limit` rows on the last page. */
  fetchPage?: (offset: number, limit: number) => Promise<Row[]>;
  images?: SheetImage[];
};
export type ExportOptions = {
  fileName: string;
  sheets: SheetSource[];
  onProgress?: (done: number, total: number) => void;
  signal?: AbortSignal;
};

export const PAGE = 500;
export const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export async function collect(
  s: SheetSource,
  signal?: AbortSignal,
  onRows?: (n: number) => void,
): Promise<Row[]> {
  if (s.rows) return s.rows;
  const out: Row[] = [];
  for (let off = 0; s.fetchPage; off += PAGE) {
    if (signal?.aborted) throw new DOMException('cancel', 'AbortError');
    const page = await s.fetchPage(off, PAGE);
    out.push(...page);
    onRows?.(out.length);
    if (page.length < PAGE) break;
  }
  return out;
}

export function downloadBlob(blob: Blob, fileName: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

export async function exportWorkbook(o: ExportOptions): Promise<Blob> {
  const sheets: SheetInput[] = [];
  for (const s of o.sheets)
    sheets.push({
      name: s.name,
      columns: s.columns,
      images: s.images,
      rows: await collect(s, o.signal, (n) => o.onProgress?.(n, 0)),
    });
  const blob = await new Promise<Blob>((resolve, reject) => {
    const w = new Worker(new URL('./export.worker.ts', import.meta.url), {
      type: 'module',
    });
    const stop = () => {
      w.terminate();
      reject(new DOMException('cancel', 'AbortError'));
    };
    if (o.signal?.aborted) return stop();
    o.signal?.addEventListener('abort', stop, { once: true });
    w.onmessage = (e: MessageEvent<WorkerOut>) => {
      const m = e.data;
      if (m.type === 'progress') o.onProgress?.(m.done, m.total);
      else if (m.type === 'done') {
        w.terminate();
        resolve(new Blob([m.buffer], { type: XLSX_MIME }));
      } else {
        w.terminate();
        reject(new Error(m.message));
      }
    };
    w.onerror = () => {
      w.terminate();
      reject(new Error('export'));
    };
    w.postMessage({ sheets });
  });
  downloadBlob(
    blob,
    o.fileName.endsWith('.xlsx') ? o.fileName : `${o.fileName}.xlsx`,
  );
  return blob;
}

/** One sheet. */
export const exportRows = (o: {
  title: string;
  columns: ExportColumn[];
  rows?: Row[];
  fetchPage?: SheetSource['fetchPage'];
  onProgress?: ExportOptions['onProgress'];
  signal?: AbortSignal;
}) =>
  exportWorkbook({
    fileName: o.title,
    sheets: [
      {
        name: o.title,
        columns: o.columns,
        rows: o.rows,
        fetchPage: o.fetchPage,
      },
    ],
    onProgress: o.onProgress,
    signal: o.signal,
  });

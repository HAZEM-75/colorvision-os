/** Data builders for the project report, the originals ZIP and the audit pack. Reads only; RLS decides what is visible. */
import { supabase } from '../../lib/supabase';
import { fileStore } from '../../lib/files/fileStore';
import { formatMoney } from '../../lib/money';
import { fitSize } from '../../lib/files/compress';
import { MAX_IMAGES, MAX_IMAGE_BYTES, type Row } from '../../lib/export/pure';
import { PAGE, type SheetSource } from '../../lib/export/exportRows';
import type { SheetImage } from '../../lib/export/export.worker';

type Rangeable = {
  range(
    a: number,
    b: number,
  ): PromiseLike<{ data: unknown[] | null; error: unknown }>;
};
/** fetchPage over a query built without range(). */
export const paged =
  (build: () => Rangeable) => async (off: number, limit: number) => {
    const { data, error } = await build().range(off, off + limit - 1);
    if (error) throw error;
    return (data ?? []) as Row[];
  };
const all = async (build: () => Rangeable) => {
  const out: Row[] = [];
  for (let off = 0; ; off += PAGE) {
    const p = await paged(build)(off, PAGE);
    out.push(...p);
    if (p.length < PAGE) return out;
  }
};
const chunks = <T>(a: T[], n: number) =>
  Array.from({ length: Math.ceil(a.length / n) }, (_, i) =>
    a.slice(i * n, i * n + n),
  );
const aborted = (s?: AbortSignal) => {
  if (s?.aborted) throw new DOMException('cancel', 'AbortError');
};

const IMG_SIDE = 800;
const IMG_QUALITY = 0.7;
const SHOW_SIDE = 240; // size on the sheet in pixels

/** Compressed JPEG copy for the workbook, or null when it is over the per-image cap. */
export async function compressForReport(blob: Blob) {
  const bmp = await createImageBitmap(blob);
  try {
    const { width, height } = fitSize(bmp.width, bmp.height, IMG_SIDE);
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    c.getContext('2d')!.drawImage(bmp, 0, 0, width, height);
    const out = await new Promise<Blob | null>((r) =>
      c.toBlob(r, 'image/jpeg', IMG_QUALITY),
    );
    if (!out || out.size > MAX_IMAGE_BYTES) return null;
    return {
      data: new Uint8Array(await out.arrayBuffer()),
      ...fitSize(width, height, SHOW_SIDE),
    };
  } finally {
    bmp.close();
  }
}

export async function fetchFileBlob(fileId: string): Promise<Blob> {
  const { url } = await fileStore.getSignedUrl(fileId);
  const r = await fetch(url);
  if (!r.ok) throw new Error('file');
  return r.blob();
}

/** QC photos of a project with their work item. */
export async function projectPhotos(projectId: string): Promise<Row[]> {
  const items = await all(() =>
    supabase
      .from('work_items_list')
      .select('id,title')
      .eq('project_id', projectId),
  );
  const title = new Map(items.map((i) => [String(i.id), String(i.title)]));
  const photos: Row[] = [];
  for (const ids of chunks([...title.keys()], 50))
    photos.push(
      ...(await all(() =>
        supabase
          .from('qc_photos_list')
          .select('file_id,work_item_id,cycle_no,label,created_at')
          .in('work_item_id', ids)
          .order('created_at'),
      )),
    );
  return photos.map((p) => ({
    ...p,
    work_item: title.get(String(p.work_item_id)) ?? '',
  }));
}

export type ReportProgress = (text: string) => void;

export async function projectReport(
  projectId: string,
  o: { signal?: AbortSignal; onStep?: ReportProgress },
): Promise<{ sheets: SheetSource[]; name: string; skipped: number }> {
  const { data: p, error } = await supabase
    .from('projects_list')
    .select('*')
    .eq('id', projectId)
    .single();
  if (error || !p) throw error ?? new Error('project');
  const [deliverables, items, lines] = await Promise.all([
    all(() =>
      supabase
        .from('project_deliverables')
        .select('*')
        .eq('project_id', projectId)
        .order('deliverable_no'),
    ),
    all(() =>
      supabase
        .from('work_items_list')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at'),
    ),
    all(() =>
      supabase
        .from('project_contract_lines')
        .select('*')
        .eq('project_id', projectId)
        .order('line_no'),
    ),
  ]);
  o.onStep?.('تحميل الصور');
  const photos = await projectPhotos(projectId);
  const images: SheetImage[] = [];
  const photoRows: Row[] = [];
  let skipped = 0;
  for (const ph of photos) {
    aborted(o.signal);
    const row: Row = { ...ph, photo: '' };
    photoRows.push(row);
    if (images.length >= MAX_IMAGES) {
      skipped++;
      continue;
    }
    try {
      const img = await compressForReport(
        await fetchFileBlob(String(ph.file_id)),
      );
      if (!img) skipped++;
      else images.push({ row: photoRows.length + 1, col: 4, ...img });
    } catch {
      skipped++;
    }
    o.onStep?.(`الصور ${photoRows.length} من ${photos.length}`);
  }
  const sheets: SheetSource[] = [
    {
      name: 'المشروع',
      columns: [
        { key: 'k', header: 'البند' },
        { key: 'v', header: 'القيمة' },
      ],
      rows: [
        ['رقم المشروع', p.project_number],
        ['العنوان', p.title],
        ['العميل', p.client_name],
        ['القسم', p.division],
        ['الموعد', p.deadline],
        ['الحالة', p.lifecycle],
        [
          'قيمة العقد',
          p.current_value == null ? '' : formatMoney(BigInt(p.current_value)),
        ],
      ].map(([k, v]) => ({ k, v: v ?? '' })),
    },
    {
      name: 'بنود العقد',
      columns: [
        { key: 'line_no', header: '#', type: 'number' },
        { key: 'description', header: 'البند' },
        { key: 'quantity', header: 'الكمية', type: 'number' },
        { key: 'unit_price', header: 'سعر الوحدة', type: 'money' },
        { key: 'line_total', header: 'الإجمالي', type: 'money' },
      ],
      rows: lines,
    },
    {
      name: 'المخرجات',
      columns: [
        { key: 'deliverable_no', header: '#', type: 'number' },
        { key: 'description', header: 'الوصف' },
        { key: 'quantity', header: 'الكمية', type: 'number' },
        { key: 'delivered_quantity', header: 'المسلّم', type: 'number' },
        { key: 'net_value', header: 'القيمة', type: 'money' },
        { key: 'expected_cost', header: 'التكلفة المتوقعة', type: 'money' },
      ],
      rows: deliverables,
    },
    {
      name: 'أوامر الشغل',
      columns: [
        { key: 'title', header: 'العنوان' },
        { key: 'kind', header: 'النوع' },
        { key: 'state', header: 'الحالة' },
        { key: 'assignee_name', header: 'المسؤول' },
        { key: 'reviewer_name', header: 'المراجع' },
        { key: 'quantity', header: 'الكمية', type: 'number' },
        { key: 'due_date', header: 'الموعد', type: 'date' },
      ],
      rows: items,
    },
    {
      name: 'صور الفحص',
      columns: [
        { key: 'work_item', header: 'أمر الشغل', width: 28 },
        { key: 'cycle_no', header: 'الدورة', type: 'number', width: 8 },
        { key: 'label', header: 'الوصف' },
        { key: 'created_at', header: 'التاريخ', type: 'datetime' },
        { key: 'photo', header: 'الصورة', width: 36 },
      ],
      rows: photoRows,
      images,
    },
  ];
  return { sheets, name: `${p.project_number} ${p.title}`, skipped };
}

/** Audit pack for entry dates [from, to] (YYYY-MM-DD). The stock sheet lists every stock movement of the period. */
export function auditPackSheets(from: string, to: string): SheetSource[] {
  const money = (type: string) => () =>
    supabase
      .from('money_documents')
      .select(
        'doc_number,document_date,amount,method,reference,description,state,client_id,supplier_id,contractor_id,partner_id,employee_id',
      )
      .eq('doc_type', type)
      .gte('document_date', from)
      .lte('document_date', to)
      .order('document_date')
      .order('doc_number');
  const docCols = [
    { key: 'doc_number', header: 'الرقم' },
    { key: 'document_date', header: 'التاريخ', type: 'date' as const },
    { key: 'amount', header: 'المبلغ', type: 'money' as const },
    { key: 'method', header: 'الطريقة' },
    { key: 'reference', header: 'المرجع' },
    { key: 'description', header: 'البيان' },
    { key: 'state', header: 'الحالة' },
  ];
  return [
    {
      name: 'القيود',
      columns: [
        { key: 'entry_number', header: 'القيد' },
        { key: 'entry_date', header: 'التاريخ', type: 'date' },
        { key: 'description', header: 'البيان' },
        { key: 'source_type', header: 'المصدر' },
        { key: 'reason', header: 'السبب' },
        { key: 'created_at', header: 'وقت التسجيل', type: 'datetime' },
      ],
      fetchPage: paged(() =>
        supabase
          .from('journal_entries')
          .select(
            'entry_number,entry_date,description,source_type,reason,created_at',
          )
          .gte('entry_date', from)
          .lte('entry_date', to)
          .order('entry_date')
          .order('entry_number'),
      ),
    },
    {
      name: 'بنود القيود',
      columns: [
        { key: 'entry_number', header: 'القيد' },
        { key: 'entry_date', header: 'التاريخ', type: 'date' },
        { key: 'line_no', header: '#', type: 'number' },
        { key: 'account_code', header: 'الحساب' },
        { key: 'debit', header: 'مدين', type: 'money' },
        { key: 'credit', header: 'دائن', type: 'money' },
        { key: 'memo', header: 'ملاحظة' },
      ],
      fetchPage: async (off, limit) => {
        const { data, error } = await supabase
          .from('journal_lines')
          .select(
            'entry_id,line_no,account_code,debit,credit,memo,journal_entries!inner(entry_number,entry_date)',
          )
          .gte('journal_entries.entry_date', from)
          .lte('journal_entries.entry_date', to)
          .order('id')
          .range(off, off + limit - 1);
        if (error) throw error;
        return (data ?? []).map((l) => {
          const e = l.journal_entries as unknown as {
            entry_number: string;
            entry_date: string;
          };
          return {
            ...l,
            entry_number: e.entry_number,
            entry_date: e.entry_date,
          };
        });
      },
    },
    {
      name: 'مصروفات التشغيل',
      columns: docCols,
      fetchPage: paged(money('expense')),
    },
    {
      name: 'مسحوبات الشركاء',
      columns: docCols,
      fetchPage: paged(money('partner_withdrawal')),
    },
    {
      name: 'المشاريع',
      columns: [
        { key: 'project_number', header: 'الرقم' },
        { key: 'title', header: 'العنوان' },
        { key: 'client_name', header: 'العميل' },
        { key: 'lifecycle', header: 'الحالة' },
        { key: 'current_value', header: 'قيمة العقد', type: 'money' },
      ],
      fetchPage: paged(() =>
        supabase.from('projects_list').select('*').order('project_number'),
      ),
    },
    {
      name: 'حركة المخزون',
      columns: [
        { key: 'seq', header: '#', type: 'number' },
        { key: 'movement_date', header: 'التاريخ', type: 'date' },
        { key: 'material_name', header: 'الخامة' },
        { key: 'kind', header: 'النوع' },
        { key: 'quantity', header: 'الكمية', type: 'number' },
        { key: 'value', header: 'القيمة', type: 'money' },
        { key: 'quantity_after', header: 'الكمية بعدها', type: 'number' },
        { key: 'value_after', header: 'القيمة بعدها', type: 'money' },
        { key: 'project_number', header: 'المشروع' },
        { key: 'reason', header: 'السبب' },
        { key: 'created_at', header: 'وقت التسجيل', type: 'datetime' },
      ],
      fetchPage: async (off, limit) => {
        const { data, error } = await supabase
          .from('stock_movements')
          .select(
            'seq,movement_date,kind,quantity,value,quantity_after,value_after,reason,created_at,materials(name),projects(project_number)',
          )
          .gte('movement_date', from)
          .lte('movement_date', to)
          .order('seq')
          .range(off, off + limit - 1);
        if (error) throw error;
        return (data ?? []).map((m) => ({
          ...m,
          material_name: (m.materials as unknown as { name: string } | null)
            ?.name,
          project_number: (
            m.projects as unknown as { project_number: string } | null
          )?.project_number,
        }));
      },
    },
    {
      name: 'فهرس الملفات',
      columns: [
        { key: 'id', header: 'المعرّف' },
        { key: 'kind', header: 'النوع' },
        { key: 'name', header: 'الاسم' },
        { key: 'mime', header: 'الصيغة' },
        { key: 'size_bytes', header: 'الحجم (بايت)', type: 'number' },
        { key: 'sha256', header: 'SHA-256' },
        { key: 'state', header: 'الحالة' },
        { key: 'created_at', header: 'التاريخ', type: 'datetime' },
      ],
      fetchPage: paged(() =>
        supabase
          .from('files')
          .select('id,kind,name,mime,size_bytes,sha256,state,created_at')
          .gte('created_at', `${from}T00:00:00+02:00`)
          .lt('created_at', `${to}T23:59:59+03:00`)
          .order('created_at'),
      ),
    },
  ];
}

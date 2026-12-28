import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { rpc } from '../../../lib/rpc';
import { errorMessage } from '../../../lib/errors';
import { PageHeader } from '../../../components/PageHeader';
import { Button } from '../../../components/Button';
import { Select } from '../../../components/Field';
import { DataTable } from '../../../components/DataTable';
import { StatusBadge } from '../../../components/StatusBadge';
import { LoadingState } from '../../../components/States';
import { useToast } from '../../../components/Toast';
import { readTable, ImportFileError } from './readFile';
import {
  FIELDS,
  FIELD_LABELS,
  ROW_ERROR_LABELS,
  buildRows,
  classifyRows,
  createClientArgs,
  mappingNeedsConfirmation,
  matchHeaders,
  rowsToImport,
  summaryText,
  type DupChoice,
  type DuplicateHit,
  type ImportOutcome,
  type Mapping,
  type ParsedRow,
  type PreviewRow,
} from './pure';

const PAGE_SIZE = 50;

export function ClientImportPage() {
  const nav = useNavigate();
  const toast = useToast();
  const [table, setTable] = useState<string[][] | null>(null);
  const [fileName, setFileName] = useState('');
  const [mapping, setMapping] = useState<Mapping>([]);
  const [rows, setRows] = useState<PreviewRow[] | null>(null);
  const [choices, setChoices] = useState<Record<number, DupChoice>>({});
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [page, setPage] = useState(0);
  const [progress, setProgress] = useState<{ done: number; total: number }>();
  const [outcomes, setOutcomes] = useState<ImportOutcome[] | null>(null);
  const [stale, setStale] = useState(false);
  const cancelled = useRef(false);

  const reset = () => {
    setTable(null);
    setRows(null);
    setOutcomes(null);
    setChoices({});
    setError('');
    setStale(false);
    setPage(0);
  };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    reset();
    setFileName(file.name);
    setBusy('بنقرا الملف…');
    try {
      const t = await readTable(file);
      const m = matchHeaders(t[0]!);
      setTable(t);
      setMapping(m);
      if (!mappingNeedsConfirmation(t[0]!, m)) await preview(t, m);
    } catch (e) {
      setError(
        e instanceof ImportFileError ? e.message : 'مش قادر أقرا الملف.',
      );
    } finally {
      setBusy('');
    }
  };

  /** Parse with the mapping, ask the database about duplicates, and show the preview. */
  const preview = async (t: string[][], m: Mapping) => {
    setError('');
    setBusy('بنفحص التكرار…');
    try {
      const parsed: ParsedRow[] = buildRows(t, m);
      if (parsed.length === 0) {
        setError('مفيش صفوف بيانات في الملف.');
        return;
      }
      const hits = await rpc<DuplicateHit[]>('find_client_duplicates', {
        p_rows: parsed.map((r) => ({
          name: r.fields.name,
          phone: r.fields.phone,
          phone_alt: r.fields.phone_alt,
        })),
      });
      setRows(classifyRows(parsed, hits ?? []));
      setStale(false);
      setPage(0);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy('');
    }
  };

  const toImport = rows ? rowsToImport(rows, choices) : [];

  const run = async () => {
    if (!rows) return;
    const list = rowsToImport(rows, choices);
    const listed = new Set(list.map((r) => r.index));
    cancelled.current = false;
    const res: ImportOutcome[] = [];
    setOutcomes(null);
    setProgress({ done: 0, total: list.length });
    let done = 0;
    for (const row of rows) {
      if (!listed.has(row.index)) {
        res.push({
          row,
          result: 'skipped',
          reason:
            row.status === 'error'
              ? row.errors.map((x) => ROW_ERROR_LABELS[x]).join('، ')
              : 'مكرر وتم التخطي',
        });
        continue;
      }
      if (cancelled.current) {
        res.push({ row, result: 'skipped', reason: 'اتلغى قبل ما يتنفذ' });
        continue;
      }
      try {
        await rpc<string>('create_client', createClientArgs(row.fields));
        res.push({ row, result: 'created' });
      } catch (e) {
        res.push({ row, result: 'failed', reason: errorMessage(e) });
      }
      setProgress({ done: ++done, total: list.length });
    }
    setProgress(undefined);
    setOutcomes(res);
    setStale(true);
    const created = res.filter((o) => o.result === 'created').length;
    toast(
      cancelled.current
        ? `اتلغى بعد إنشاء ${created} عميل`
        : `تم إنشاء ${created} عميل`,
      cancelled.current ? 'error' : 'ok',
    );
  };

  const copy = async () => {
    if (!outcomes) return;
    try {
      await navigator.clipboard.writeText(summaryText(outcomes));
      toast('اتنسخ الملخص');
    } catch {
      toast('مقدرتش أنسخ، حدد النص وانسخه بإيدك', 'error');
    }
  };

  const counts = rows
    ? {
        ready: rows.filter((r) => r.status === 'ready').length,
        error: rows.filter((r) => r.status === 'error').length,
        file: rows.filter((r) => r.status === 'file_dup').length,
        existing: rows.filter((r) => r.status === 'existing_dup').length,
      }
    : null;
  const running = progress !== undefined;
  const created = outcomes?.filter((o) => o.result === 'created').length ?? 0;
  const skipped = outcomes?.filter((o) => o.result === 'skipped').length ?? 0;
  const failed = outcomes?.filter((o) => o.result === 'failed') ?? [];

  return (
    <>
      <PageHeader
        title="استيراد العملاء"
        subtitle="ارفع ملف Excel (xlsx) أو CSV، راجع المعاينة، وبعدين استورد."
        actions={
          <Button variant="secondary" onClick={() => nav('/clients')}>
            رجوع للعملاء
          </Button>
        }
      />

      <section className="mb-4 rounded-card border border-line bg-surface p-4">
        <label
          className="mb-1 block text-sm font-semibold"
          htmlFor="client-file"
        >
          الملف (أول ورقة بس، حد أقصى {2000} صف و5 ميجا)
        </label>
        <input
          id="client-file"
          type="file"
          accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          disabled={!!busy || running}
          onChange={(e) => {
            void pick(e.target.files?.[0]);
            e.target.value = '';
          }}
          className="block w-full text-sm"
        />
        <p className="mt-2 text-xs text-muted">
          العناوين المعروفة: الاسم (مطلوب)، جهة الاتصال، الموبايل، موبايل آخر،
          البريد، العنوان، التصنيف، ملاحظات. الصيغ في الخلايا بتتقرا كنص
          ومبتتنفذش.
        </p>
        {fileName && <p className="mt-2 text-sm">الملف: {fileName}</p>}
      </section>

      {busy && <LoadingState label={busy} />}
      {error && (
        <p
          role="alert"
          className="mb-4 rounded-card border border-danger/30 bg-danger-soft p-3 text-sm font-semibold text-danger"
        >
          {error}
        </p>
      )}

      {table && (!rows || mappingNeedsConfirmation(table[0]!, mapping)) && (
        <section className="mb-4 rounded-card border border-line bg-surface p-4">
          <h2 className="mb-1 font-bold">تأكيد الأعمدة</h2>
          <p className="mb-3 text-sm text-muted">
            في عناوين مش متعرفة. اختار كل عمود يمثل إيه (أو تجاهله)، والاسم لازم
            يتحدد.
          </p>
          <div className="grid gap-x-4 sm:grid-cols-2">
            {table[0]!.map((h, i) => (
              <Select
                key={i}
                label={h.trim() || `عمود ${i + 1}`}
                value={mapping[i] ?? ''}
                onChange={(v) =>
                  setMapping((m) =>
                    m.map((x, j) =>
                      j === i
                        ? ((v || null) as Mapping[number])
                        : v && x === v
                          ? null
                          : x,
                    ),
                  )
                }
                options={[
                  { value: '', label: 'تجاهل العمود' },
                  ...FIELDS.map((f) => ({ value: f, label: FIELD_LABELS[f] })),
                ]}
              />
            ))}
          </div>
          <Button
            disabled={!!busy || !mapping.includes('name')}
            onClick={() => void preview(table, mapping)}
          >
            كمّل للمعاينة
          </Button>
        </section>
      )}

      {rows && counts && (
        <>
          <div className="mb-3 flex flex-wrap gap-2 text-sm">
            <StatusBadge tone="ok">جاهز: {counts.ready}</StatusBadge>
            <StatusBadge tone="warn">
              مكرر مع عميل موجود: {counts.existing}
            </StatusBadge>
            <StatusBadge tone="warn">مكرر في الملف: {counts.file}</StatusBadge>
            <StatusBadge tone="danger">خطأ: {counts.error}</StatusBadge>
          </div>

          <DataTable
            columns={[
              {
                key: 'n',
                header: 'صف',
                numeric: true,
                render: (r) => r.sourceRow,
              },
              {
                key: 'name',
                header: 'الاسم',
                render: (r) => (
                  <span className="font-semibold">{r.fields.name || '—'}</span>
                ),
              },
              {
                key: 'contact',
                header: 'جهة الاتصال',
                render: (r) => r.fields.contact_name || '—',
              },
              {
                key: 'phone',
                header: 'الموبايل',
                render: (r) => (
                  <span className="ltr">
                    {[r.fields.phone, r.fields.phone_alt]
                      .filter(Boolean)
                      .join(' / ') || '—'}
                  </span>
                ),
              },
              {
                key: 'email',
                header: 'البريد',
                render: (r) => (
                  <span className="ltr">{r.fields.email || '—'}</span>
                ),
              },
              {
                key: 'other',
                header: 'عنوان / تصنيف / ملاحظات',
                render: (r) =>
                  [r.fields.address, r.fields.category, r.fields.notes]
                    .filter(Boolean)
                    .join(' • ') || '—',
              },
              {
                key: 'st',
                header: 'الحالة',
                render: (r) => <RowStatusCell r={r} />,
              },
              {
                key: 'act',
                header: 'القرار',
                render: (r) =>
                  r.status === 'existing_dup' || r.status === 'file_dup' ? (
                    <select
                      aria-label={`قرار الصف ${r.sourceRow}`}
                      className="min-h-10 rounded-ctl border border-line bg-surface px-2 text-sm"
                      value={choices[r.index] ?? 'skip'}
                      disabled={running}
                      onChange={(e) =>
                        setChoices((c) => ({
                          ...c,
                          [r.index]: e.target.value as DupChoice,
                        }))
                      }
                    >
                      <option value="skip">تخطي</option>
                      <option value="add">إضافة رغم التكرار</option>
                    </select>
                  ) : r.status === 'ready' ? (
                    'هيتضاف'
                  ) : (
                    'مش هيتضاف'
                  ),
              },
            ]}
            rows={rows.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE)}
            rowKey={(r) => String(r.index)}
            emptyTitle="مفيش صفوف"
            page={page}
            pageSize={PAGE_SIZE}
            total={rows.length}
            onPageChange={setPage}
          />

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {running ? (
              <>
                <span role="status" className="text-sm font-semibold">
                  بيتم إنشاء {progress.done} من {progress.total}…
                </span>
                <progress
                  className="w-40"
                  value={progress.done}
                  max={Math.max(progress.total, 1)}
                />
                <Button
                  variant="danger"
                  onClick={() => {
                    cancelled.current = true;
                  }}
                >
                  إلغاء
                </Button>
              </>
            ) : (
              <>
                <Button
                  disabled={!!busy || stale || toImport.length === 0}
                  onClick={() => void run()}
                >
                  استورد {toImport.length} عميل
                </Button>
                {stale && table && (
                  <Button
                    variant="secondary"
                    disabled={!!busy}
                    onClick={() => void preview(table, mapping)}
                  >
                    حدّث المعاينة
                  </Button>
                )}
              </>
            )}
          </div>
          {stale && !running && (
            <p className="mt-2 text-xs text-muted">
              الاستيراد خلص. اضغط «حدّث المعاينة» عشان تشوف العملاء اللي اتضافوا
              كعملاء موجودين، ومنع التكرار بالغلط.
            </p>
          )}
        </>
      )}

      {outcomes && (
        <section
          aria-live="polite"
          className="mt-4 rounded-card border border-line bg-surface p-4"
        >
          <h2 className="mb-2 font-bold">ملخص الاستيراد</h2>
          <p className="mb-2 text-sm">
            اتضاف: <b>{created}</b> • اتخطى: <b>{skipped}</b> • فشل:{' '}
            <b>{failed.length}</b>
          </p>
          {failed.length > 0 && (
            <ul className="mb-3 list-disc ps-5 text-sm text-danger">
              {failed.map((o) => (
                <li key={o.row.index}>
                  صف {o.row.sourceRow} ({o.row.fields.name}): {o.reason}
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => void copy()}>
              نسخ الملخص
            </Button>
            <Button variant="secondary" onClick={() => nav('/clients')}>
              عرض العملاء
            </Button>
          </div>
        </section>
      )}
    </>
  );
}

function RowStatusCell({ r }: { r: PreviewRow }) {
  if (r.status === 'ready') return <StatusBadge tone="ok">جاهز</StatusBadge>;
  if (r.status === 'error')
    return (
      <span className="flex flex-col gap-1">
        <StatusBadge tone="danger">خطأ</StatusBadge>
        <span className="text-xs text-danger">
          {r.errors.map((e) => ROW_ERROR_LABELS[e]).join('، ')}
        </span>
      </span>
    );
  return (
    <span className="flex flex-col gap-1">
      {r.status === 'existing_dup' && (
        <>
          <StatusBadge tone="warn">مكرر مع عميل موجود</StatusBadge>
          {r.existing.map((h, i) => (
            <span key={i} className="text-xs">
              <span className="ltr">{h.client_number}</span> {h.client_name}
              {h.is_archived ? ' (مؤرشف)' : ''} —{' '}
              {h.matched_on === 'phone' ? 'نفس الموبايل' : 'نفس الاسم'}
            </span>
          ))}
        </>
      )}
      {r.status === 'file_dup' && (
        <>
          <StatusBadge tone="warn">مكرر في الملف</StatusBadge>
          <span className="text-xs">
            زي الصف {r.repeatsRow ?? '؟'} —{' '}
            {r.repeatsOn.includes('phone') ? 'نفس الموبايل' : 'نفس الاسم'}
          </span>
        </>
      )}
    </span>
  );
}

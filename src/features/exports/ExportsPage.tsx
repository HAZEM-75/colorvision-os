import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useAuth } from '../../lib/auth';
import { toAppError } from '../../lib/errors';
import { todayCairo } from '../../lib/dates';
import { exportWorkbook, downloadBlob } from '../../lib/export/exportRows';
import { MAX_IMAGES } from '../../lib/export/pure';
import { Button } from '../../components/Button';
import { PageHeader } from '../../components/PageHeader';
import { DateField, Select } from '../../components/Field';
import { useToast } from '../../components/Toast';
import { supabase } from '../../lib/supabase';
import { useQuery } from '../../lib/useQuery';
import { auditPackSheets, projectReport } from './data';
import { projectOriginalsZip } from './zip';

const isAbort = (e: unknown) =>
  e instanceof DOMException && e.name === 'AbortError';

/** Runs one export with a status line and a cancel button. */
function useRunner() {
  const toast = useToast();
  const [status, setStatus] = useState('');
  const ctl = useRef<AbortController | null>(null);
  const run = async (
    fn: (s: AbortSignal, set: (t: string) => void) => Promise<string | void>,
  ) => {
    ctl.current = new AbortController();
    setStatus('جاري التجهيز…');
    try {
      const note = await fn(ctl.current.signal, setStatus);
      toast(note || 'تم التصدير', 'ok');
    } catch (e) {
      if (!isAbort(e)) toast(toAppError(e).message, 'error');
    } finally {
      setStatus('');
    }
  };
  return { run, status, cancel: () => ctl.current?.abort() };
}

export function ExportsPage() {
  const { can } = useAuth();
  const r = useRunner();
  const today = todayCairo();
  const [from, setFrom] = useState(`${today.slice(0, 8)}01`);
  const [to, setTo] = useState(today);
  const [project, setProject] = useState(
    useSearchParams()[0].get('project') ?? '',
  );
  const projects = useQuery(async () => {
    const { data } = await supabase
      .from('projects_list')
      .select('id,project_number,title')
      .order('created_at', { ascending: false });
    return data ?? [];
  }, []);
  const busy = !!r.status;

  return (
    <>
      <PageHeader
        title="تصدير"
        subtitle="ملفات Excel و ZIP. التصدير بيحصل على جهازك."
      />
      {busy && (
        <div
          className="mb-4 flex items-center gap-3 rounded-ctl border border-line bg-surface p-3 text-sm"
          role="status"
        >
          <span>{r.status}</span>
          <Button variant="secondary" onClick={r.cancel}>
            إلغاء
          </Button>
        </div>
      )}
      <section className="mb-6 rounded-ctl border border-line bg-surface p-4">
        <h2 className="mb-2 text-lg font-bold">تقرير مشروع</h2>
        <p className="mb-3 text-sm text-muted">
          بيانات المشروع وبنود العقد والمخرجات وأوامر الشغل وصور الفحص (حتى{' '}
          {MAX_IMAGES} صورة مضغوطة).
        </p>
        <Select
          label="المشروع"
          value={project}
          onChange={setProject}
          placeholder="اختار مشروع"
          options={(projects.data ?? []).map((p) => ({
            value: p.id,
            label: `${p.project_number} · ${p.title}`,
          }))}
        />
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            disabled={!project || busy}
            onClick={() =>
              r.run(async (signal, set) => {
                const rep = await projectReport(project, {
                  signal,
                  onStep: set,
                });
                await exportWorkbook({
                  fileName: `تقرير ${rep.name}`,
                  sheets: rep.sheets,
                  signal,
                  onProgress: (d, t) => set(`كتابة الملف ${d} من ${t}`),
                });
                return rep.skipped
                  ? `تم. ${rep.skipped} صورة لم تُضمَّن (الحد الأقصى أو الحجم).`
                  : undefined;
              })
            }
          >
            تقرير Excel
          </Button>
          <Button
            variant="secondary"
            disabled={!project || busy}
            onClick={() =>
              r.run(async (signal, set) => {
                const blob = await projectOriginalsZip(project, {
                  signal,
                  onProgress: (d, t) => set(`ملف ${d} من ${t}`),
                });
                downloadBlob(blob, 'originals.zip');
              })
            }
          >
            الصور الأصلية ZIP
          </Button>
        </div>
      </section>
      {can('finance.view') && (
        <section className="rounded-ctl border border-line bg-surface p-4">
          <h2 className="mb-2 text-lg font-bold">حزمة المراجعة</h2>
          <p className="mb-3 text-sm text-muted">
            القيود وبنودها ومصروفات التشغيل ومسحوبات الشركاء والمشاريع وفهرس
            الملفات عن فترة.
          </p>
          <div className="flex flex-wrap gap-3">
            <DateField label="من" value={from} onChange={setFrom} />
            <DateField label="إلى" value={to} onChange={setTo} />
          </div>
          <Button
            className="mt-3"
            disabled={!from || !to || from > to || busy}
            onClick={() =>
              r.run(async (signal, set) => {
                await exportWorkbook({
                  fileName: `audit-${from}_${to}`,
                  sheets: auditPackSheets(from, to),
                  signal,
                  onProgress: (d, t) =>
                    set(t ? `كتابة الملف ${d} من ${t}` : `قراءة ${d} صف`),
                });
              })
            }
          >
            تصدير الحزمة
          </Button>
        </section>
      )}
    </>
  );
}

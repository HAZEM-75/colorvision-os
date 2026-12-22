/* eslint-disable @typescript-eslint/no-explicit-any -- rows come straight from PostgREST views */
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { supabase } from '../../lib/supabase';
import { rpc, unwrap } from '../../lib/rpc';
import { AppError, arabicForCode, errorMessage } from '../../lib/errors';
import { formatDate, formatDateTime } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { useQuery } from '../../lib/useQuery';
import { useToast } from '../../components/Toast';
import { PageHeader } from '../../components/PageHeader';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { ConfirmWithReason } from '../../components/ConfirmWithReason';
import { StatusBadge } from '../../components/StatusBadge';
import { DateField, Select, TextArea, TextInput } from '../../components/Field';
import { MoneyInput } from '../../components/MoneyInput';
import { ErrorState, LoadingState } from '../../components/States';
import {
  CHANNEL_LABEL,
  DIVISION_LABEL,
  DIVISION_OPTIONS,
  EDITABLE_STATES,
  STATE_LABEL,
  STATE_TONE,
  WARNING_LABEL,
} from './labels';
import { draftFromServer, parseDraft, type Draft } from './draft';
import { marginPercentText, totals, type Totals } from './math';
import { LinesEditor, LinesView } from './LinesEditor';
import { ApprovalDialog } from './ApprovalDialog';
import { ConvertSlot } from './ConvertSlot';

type Row = Record<string, any>;

export function QuotationPage() {
  const { id = '' } = useParams();
  const [vNo, setVNo] = useState<number | null>(null);
  const data = useQuery(async () => {
    const [q] = await unwrap<Row[]>(
      supabase.from('quotations_list').select('*').eq('id', id),
    );
    if (!q) throw new AppError('P0002', arabicForCode('P0002'));
    const versions = await unwrap<Row[]>(
      supabase
        .from('quotation_versions')
        .select('*')
        .eq('quotation_id', id)
        .order('version_no'),
    );
    const version =
      versions.find((v) => v.version_no === vNo) ??
      versions[versions.length - 1]!;
    const [lines, approvals, history, people] = await Promise.all([
      unwrap<Row[]>(
        supabase
          .from('quotation_lines')
          .select('*')
          .eq('version_id', version.id)
          .order('line_no'),
      ),
      unwrap<Row[]>(
        supabase
          .from('client_approvals')
          .select('*')
          .eq('entity_type', 'quotation')
          .eq('entity_id', id),
      ),
      unwrap<Row[]>(
        supabase
          .from('quotation_status_history')
          .select('*')
          .eq('quotation_id', id)
          .order('id'),
      ),
      unwrap<Row[]>(
        supabase.from('profiles').select('id,display_name_ar,is_active'),
      ),
    ]);
    return {
      q,
      versions,
      version,
      lines,
      approval: approvals[0] ?? null,
      history,
      people,
    };
  }, [id, vNo]);

  if (data.error && !data.data)
    return <ErrorState message={data.error} onRetry={data.reload} />;
  if (!data.data) return <LoadingState />;
  const d = data.data;
  return (
    <QuotationView
      key={`${d.version.id}|${d.version.updated_at}|${d.q.state}`}
      {...d}
      latestNo={d.versions[d.versions.length - 1]!.version_no}
      selectVersion={setVNo}
      reload={data.reload}
    />
  );
}

function QuotationView({
  q,
  versions,
  version,
  lines,
  approval,
  history,
  people,
  latestNo,
  selectVersion,
  reload,
}: {
  q: Row;
  versions: Row[];
  version: Row;
  lines: Row[];
  approval: Row | null;
  history: Row[];
  people: Row[];
  latestNo: number;
  selectVersion: (n: number | null) => void;
  reload: () => void;
}) {
  const toast = useToast();
  const isLatest = version.version_no === latestNo;
  const frozen = version.frozen_at !== null;
  const editable = isLatest && !frozen && EDITABLE_STATES.includes(q.state);
  const initial = useMemo(
    () => draftFromServer(q, version, lines),
    [q, version, lines],
  );
  const [draft, setDraft] = useState<Draft>(initial);
  const [tab, setTab] = useState<'main' | 'activity'>('main');
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [dlg, setDlg] = useState<
    '' | 'send' | 'accept' | 'revision' | 'reject' | 'expire' | 'withdraw'
  >('');
  const [sendReason, setSendReason] = useState('');
  const dirty = editable && JSON.stringify(draft) !== JSON.stringify(initial);
  const parsed = useMemo(() => parseDraft(draft), [draft]);

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const warnings = useQuery(
    () =>
      editable
        ? rpc<string[] | null>('quotation_warnings', {
            p_version_id: version.id,
          })
        : Promise.resolve(null),
    [version.id, version.updated_at, editable],
  );
  const warnKeys = !dirty && editable ? (warnings.data ?? []) : [];

  const act = async (
    fn: () => Promise<unknown>,
    ok: string,
    afterVersion?: boolean,
  ) => {
    setBusy(true);
    try {
      await fn();
      toast(ok);
      if (afterVersion) selectVersion(null);
      reload();
    } catch (e) {
      toast(errorMessage(e), 'error');
      throw e;
    } finally {
      setBusy(false);
    }
  };
  const quiet = (fn: () => Promise<unknown>, ok: string, v?: boolean) =>
    act(fn, ok, v).catch(() => undefined);

  const save = () => {
    setTried(true);
    if (!parsed.valid)
      return toast('في حقول غلط في البنود أو الخصم، راجعها', 'error');
    const blank = (s: string) => s.trim() || null;
    return quiet(
      () =>
        rpc('save_quotation_draft', {
          p_expected_updated_at: q.updated_at,
          p_quotation_id: q.id,
          p_client_id: q.client_id,
          p_division: draft.division,
          p_title: draft.title,
          p_request_date: draft.requestDate,
          p_lines: parsed.payloadLines,
          p_description: blank(draft.description),
          p_valid_until: draft.validUntil || null,
          p_assigned_to: draft.assignedTo || null,
          p_designer_id: draft.designerId || null,
          p_client_notes: blank(draft.clientNotes),
          p_internal_notes: blank(draft.internalNotes),
          p_discount_percent: parsed.discountPayload.percent,
          p_discount_fixed: parsed.discountPayload.fixed,
        }),
      'اتحفظ العرض',
    );
  };

  // numbers: server after save, local preview while there are unsaved edits
  const server: Totals = {
    subtotal: BigInt(version.subtotal),
    expectedCost: BigInt(version.expected_cost),
    discountAmount: BigInt(version.discount_amount),
    total: BigInt(version.total),
    expectedMargin: BigInt(version.expected_margin),
    setupSum: 0n,
    discountTooBig: false,
  };
  const shown = dirty
    ? totals(
        parsed.preview.filter((p) => p !== null),
        parsed.discount,
      )
    : server;
  const serverLineTotals = dirty
    ? null
    : lines.map((l) => BigInt(l.line_total));

  const personName = (pid: string | null) =>
    people.find((p) => p.id === pid)?.display_name_ar ?? '—';
  const personOptions = people
    .filter(
      (p) =>
        p.is_active || p.id === draft.assignedTo || p.id === draft.designerId,
    )
    .map((p) => ({ value: p.id, label: p.display_name_ar }));
  const set = (p: Partial<Draft>) => setDraft((x) => ({ ...x, ...p }));
  const guard = (fn: () => void) => () =>
    !dirty || window.confirm('في تعديلات لسه متحفظتش. تكمل وتتجاهلها؟')
      ? fn()
      : undefined;
  const needSave = dirty ? 'احفظ التعديلات الأول' : undefined;
  const st = q.state as string;

  return (
    <>
      <PageHeader
        title={`${q.quotation_number} · ${version.title}`}
        subtitle={`${q.client_name} · ${DIVISION_LABEL[q.division] ?? q.division}`}
        actions={
          <>
            <Link
              to={`/quotations/${q.id}/print`}
              className="inline-flex min-h-10 items-center rounded-ctl border border-line bg-surface px-4 py-2 text-sm font-semibold hover:bg-bg"
            >
              طباعة / PDF
            </Link>
            <StatusBadge tone={STATE_TONE[st] ?? 'neutral'}>
              {STATE_LABEL[st] ?? st}
            </StatusBadge>
          </>
        }
      />

      <div className="mb-3 flex flex-wrap items-end gap-3">
        <div className="w-40">
          <Select
            label="النسخة"
            value={String(version.version_no)}
            options={versions.map((v) => ({
              value: String(v.version_no),
              label: `نسخة ${v.version_no}${v.version_no === latestNo ? ' (الأحدث)' : ''}`,
            }))}
            onChange={(v) => guard(() => selectVersion(Number(v)))()}
          />
        </div>
        <div role="tablist" className="mb-3 flex gap-1">
          {(['main', 'activity'] as const).map((t) => (
            <Button
              key={t}
              role="tab"
              aria-selected={tab === t}
              variant={tab === t ? 'primary' : 'secondary'}
              onClick={() => setTab(t)}
            >
              {t === 'main' ? 'العرض' : 'النشاط'}
            </Button>
          ))}
        </div>
      </div>

      {!isLatest && (
        <p
          role="status"
          className="mb-3 rounded-ctl bg-info-soft p-3 text-sm text-info"
        >
          دي نسخة قديمة للعرض فقط.
        </p>
      )}
      {frozen && (
        <p
          role="status"
          className="mb-3 rounded-ctl bg-info-soft p-3 text-sm text-info"
        >
          نسخة مُرسلة ومجمّدة
          {version.frozen_at ? ` (${formatDateTime(version.frozen_at)})` : ''}.
          أي تغيير هيتعمل في نسخة جديدة.
        </p>
      )}

      {tab === 'activity' ? (
        <ActivityList history={history} personName={personName} />
      ) : (
        <>
          {editable ? (
            <section className="mb-4 rounded-card border border-line bg-surface p-3">
              <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2 lg:grid-cols-3">
                <TextInput
                  label="عنوان العرض"
                  value={draft.title}
                  onChange={(v) => set({ title: v })}
                  required
                />
                {version.version_no === 1 ? (
                  <Select
                    label="القسم"
                    value={draft.division}
                    options={DIVISION_OPTIONS}
                    onChange={(v) => set({ division: v })}
                  />
                ) : (
                  <Fixed
                    label="القسم"
                    value={DIVISION_LABEL[q.division] ?? q.division}
                  />
                )}
                {version.version_no === 1 ? (
                  <DateField
                    label="تاريخ الطلب"
                    value={draft.requestDate}
                    onChange={(v) => set({ requestDate: v })}
                  />
                ) : (
                  <Fixed
                    label="تاريخ الطلب"
                    value={formatDate(q.request_date)}
                  />
                )}
                <DateField
                  label="صالح حتى"
                  value={draft.validUntil}
                  onChange={(v) => set({ validUntil: v })}
                />
                <Select
                  label="المسؤول"
                  value={draft.assignedTo}
                  placeholder="—"
                  options={personOptions}
                  onChange={(v) => set({ assignedTo: v })}
                />
                <Select
                  label="المصمم"
                  value={draft.designerId}
                  placeholder="—"
                  options={personOptions}
                  onChange={(v) => set({ designerId: v })}
                />
              </div>
              <TextArea
                label="وصف"
                value={draft.description}
                onChange={(v) => set({ description: v })}
              />
              <TextArea
                label="ملاحظات للعميل (بتظهر في الطباعة)"
                value={draft.clientNotes}
                onChange={(v) => set({ clientNotes: v })}
              />
              <TextArea
                label="ملاحظات داخلية (مش بتظهر للعميل)"
                value={draft.internalNotes}
                onChange={(v) => set({ internalNotes: v })}
              />
            </section>
          ) : (
            <ReadOnlyHeader q={q} version={version} personName={personName} />
          )}

          {editable ? (
            <>
              <LinesEditor
                lines={draft.lines}
                errors={tried ? parsed.lineErrors : []}
                preview={parsed.preview}
                serverTotals={serverLineTotals}
                onChange={(l) => set({ lines: l })}
              />
              <section className="mb-4 rounded-card border border-line bg-surface p-3">
                <h2 className="mb-2 text-lg font-bold">الخصم</h2>
                <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
                  <Select
                    label="نوع الخصم"
                    value={draft.discountMode}
                    options={[
                      { value: 'none', label: 'بدون خصم' },
                      { value: 'percent', label: 'نسبة مئوية' },
                      { value: 'fixed', label: 'مبلغ ثابت' },
                    ]}
                    onChange={(v) =>
                      set({ discountMode: v as Draft['discountMode'] })
                    }
                  />
                  {draft.discountMode === 'percent' && (
                    <TextInput
                      label="نسبة الخصم %"
                      value={draft.discountPercent}
                      onChange={(v) => set({ discountPercent: v })}
                      error={tried ? parsed.discountError : undefined}
                      inputMode="decimal"
                      ltr
                    />
                  )}
                  {draft.discountMode === 'fixed' && (
                    <MoneyInput
                      label="مبلغ الخصم"
                      value={draft.discountFixed}
                      onChange={(t) => set({ discountFixed: t })}
                    />
                  )}
                </div>
                {dirty && shown.discountTooBig && (
                  <p role="alert" className="text-sm text-danger">
                    الخصم أكبر من إجمالي البنود
                  </p>
                )}
              </section>
            </>
          ) : (
            <LinesView lines={lines} />
          )}

          <TotalsPanel
            t={shown}
            preview={dirty}
            missingCost={draft.lines.some(
              (l) => !l.cost.trim() || /^[0.,\s]*$/.test(l.cost),
            )}
          />

          {editable && (
            <div className="my-3 flex flex-wrap items-center gap-2">
              <Button onClick={save} disabled={busy || !dirty}>
                احفظ
              </Button>
              {dirty && (
                <span role="status" className="text-sm font-semibold text-warn">
                  في تعديلات لسه متحفظتش، والأرقام فوق معاينة تقريبية
                </span>
              )}
            </div>
          )}

          {warnKeys.length > 0 && (
            <div
              role="alert"
              className="mb-3 rounded-card border border-warn bg-warn-soft p-3 text-sm"
            >
              <strong>تنبيهات قبل الإرسال</strong>
              <ul className="mt-1 list-disc ps-5">
                {warnKeys.map((k) => (
                  <li key={k}>{WARNING_LABEL[k] ?? k}</li>
                ))}
              </ul>
              <p className="mt-1">هتحتاج تكتب سبب مكتوب عند الإرسال.</p>
            </div>
          )}
          {!editable && version.warnings?.length > 0 && (
            <p className="mb-3 rounded-ctl bg-warn-soft p-3 text-sm">
              اتبعت مع تنبيهات:{' '}
              {version.warnings
                .map((k: string) => WARNING_LABEL[k] ?? k)
                .join('، ')}
              {version.warning_reason
                ? ` — السبب: ${version.warning_reason}`
                : ''}
            </p>
          )}

          {approval && (
            <section className="mb-3 rounded-card border border-ok bg-ok-soft p-3 text-sm">
              <strong>موافقة العميل</strong>
              <div>
                الوسيلة: {CHANNEL_LABEL[approval.channel] ?? approval.channel} ·
                الاسم: {approval.contact_name} · الوقت:{' '}
                {formatDateTime(approval.approved_at)}
              </div>
              {approval.note && <div>ملاحظة: {approval.note}</div>}
            </section>
          )}

          {isLatest && (
            <div
              className="my-3 flex flex-wrap gap-2"
              aria-label="إجراءات العرض"
            >
              {EDITABLE_STATES.includes(st) && (
                <>
                  {st !== 'preparing' && (
                    <Button
                      variant="secondary"
                      disabled={busy || dirty}
                      title={needSave}
                      onClick={() =>
                        quiet(
                          () =>
                            rpc('set_quotation_state', {
                              p_quotation_id: q.id,
                              p_state: 'preparing',
                            }),
                          'اتغيّرت الحالة',
                        )
                      }
                    >
                      قيد الإعداد
                    </Button>
                  )}
                  {st !== 'internal_review' && (
                    <Button
                      variant="secondary"
                      disabled={busy || dirty}
                      title={needSave}
                      onClick={() =>
                        quiet(
                          () =>
                            rpc('set_quotation_state', {
                              p_quotation_id: q.id,
                              p_state: 'internal_review',
                            }),
                          'اتغيّرت الحالة',
                        )
                      }
                    >
                      مراجعة داخلية
                    </Button>
                  )}
                  <Button
                    disabled={busy || dirty || draft.lines.length === 0}
                    title={needSave}
                    onClick={() => setDlg('send')}
                  >
                    إرسال للعميل
                  </Button>
                </>
              )}
              {st === 'sent' && (
                <>
                  <Button disabled={busy} onClick={() => setDlg('accept')}>
                    العميل وافق
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => setDlg('revision')}
                  >
                    العميل طلب تعديل
                  </Button>
                </>
              )}
              {(st === 'sent' || st === 'revision_requested') && (
                <>
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() =>
                      quiet(
                        () =>
                          rpc('create_quotation_version', {
                            p_quotation_id: q.id,
                          }),
                        'اتعملت نسخة جديدة',
                        true,
                      )
                    }
                  >
                    نسخة جديدة
                  </Button>
                  <Button
                    variant="danger"
                    disabled={busy}
                    onClick={() => setDlg('reject')}
                  >
                    رفض
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => setDlg('expire')}
                  >
                    انتهاء الصلاحية
                  </Button>
                </>
              )}
              {st === 'accepted' && (
                <>
                  <ConvertSlot quotationId={q.id} />
                  <Button
                    variant="danger"
                    disabled={busy}
                    onClick={() => setDlg('withdraw')}
                  >
                    سحب العميل للعرض
                  </Button>
                </>
              )}
            </div>
          )}
        </>
      )}

      <Dialog
        open={dlg === 'send'}
        onClose={() => setDlg('')}
        title="إرسال العرض للعميل"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDlg('')}>
              إلغاء
            </Button>
            <Button
              disabled={busy || (warnKeys.length > 0 && !sendReason.trim())}
              onClick={() =>
                quiet(
                  () =>
                    rpc('send_quotation', {
                      p_quotation_id: q.id,
                      p_warning_reason: warnKeys.length
                        ? sendReason.trim()
                        : null,
                    }),
                  'اتعلّم العرض كمُرسل',
                ).then(() => setDlg(''))
              }
            >
              تأكيد الإرسال
            </Button>
          </>
        }
      >
        <p className="mb-3 text-sm">
          النسخة هتتجمّد بعد الإرسال ومش هينفع تتعدّل. أي تعديل بعد كده بنسخة
          جديدة.
        </p>
        {warnKeys.length > 0 && (
          <>
            <ul className="mb-2 list-disc ps-5 text-sm">
              {warnKeys.map((k) => (
                <li key={k}>{WARNING_LABEL[k] ?? k}</li>
              ))}
            </ul>
            <TextArea
              label="سبب الإرسال رغم التنبيهات"
              value={sendReason}
              onChange={setSendReason}
              required
            />
          </>
        )}
      </Dialog>
      <ApprovalDialog
        open={dlg === 'accept'}
        quotationId={q.id}
        validityPassed={q.validity_passed === true}
        onClose={() => setDlg('')}
        onDone={() => {
          setDlg('');
          toast('اتسجلت موافقة العميل');
          reload();
        }}
      />
      <ConfirmWithReason
        open={dlg === 'withdraw'}
        title="سحب العميل للعرض"
        description="العميل سحب العرض بعد الموافقة. الحالة نهائية وسجل الموافقة يفضل ظاهر. اكتب السبب."
        confirmLabel="تسجيل السحب"
        danger
        onClose={() => setDlg('')}
        onConfirm={(reason) =>
          act(
            () =>
              rpc('withdraw_quotation', {
                p_quotation_id: q.id,
                p_reason: reason,
              }),
            'اتسجل سحب العرض',
          )
        }
      />
      <ConfirmWithReason
        open={dlg === 'revision'}
        title="العميل طلب تعديل"
        description="اكتب التعديل المطلوب."
        confirmLabel="تسجيل"
        onClose={() => setDlg('')}
        onConfirm={(note) =>
          act(
            () =>
              rpc('request_revision', { p_quotation_id: q.id, p_note: note }),
            'اتسجل طلب التعديل',
          )
        }
      />
      <ConfirmWithReason
        open={dlg === 'reject'}
        title="رفض العرض"
        danger
        confirmLabel="رفض"
        onClose={() => setDlg('')}
        onConfirm={(reason) =>
          act(
            () =>
              rpc('reject_quotation', {
                p_quotation_id: q.id,
                p_reason: reason,
              }),
            'اتسجل الرفض',
          )
        }
      />
      <Dialog
        open={dlg === 'expire'}
        onClose={() => setDlg('')}
        title="انتهاء صلاحية العرض"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDlg('')}>
              إلغاء
            </Button>
            <Button
              variant="danger"
              disabled={busy}
              onClick={() =>
                quiet(
                  () => rpc('expire_quotation', { p_quotation_id: q.id }),
                  'العرض اتعلّم كمنتهي',
                ).then(() => setDlg(''))
              }
            >
              تأكيد
            </Button>
          </>
        }
      >
        <p className="text-sm">العرض هيتقفل كمنتهي ومينفعش يتفتح تاني.</p>
      </Dialog>
    </>
  );
}

function Fixed({ label, value }: { label: string; value: string }) {
  return (
    <div className="mb-3">
      <div className="mb-1 text-sm font-semibold">{label}</div>
      <div className="min-h-10 rounded-ctl bg-bg px-3 py-2">{value}</div>
    </div>
  );
}

function ReadOnlyHeader({
  q,
  version,
  personName,
}: {
  q: Row;
  version: Row;
  personName: (id: string | null) => string;
}) {
  const items: [string, string][] = [
    ['العميل', q.client_name],
    ['القسم', DIVISION_LABEL[q.division] ?? q.division],
    ['تاريخ الطلب', formatDate(q.request_date)],
    ['صالح حتى', formatDate(version.valid_until) || '—'],
    ['المسؤول', personName(q.assigned_to)],
    ['المصمم', personName(q.designer_id)],
  ];
  return (
    <section className="mb-4 rounded-card border border-line bg-surface p-3 text-sm">
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {items.map(([k, v]) => (
          <div key={k}>
            <dt className="text-muted">{k}</dt>
            <dd className="font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      {version.description && (
        <p className="mt-3 whitespace-pre-wrap">{version.description}</p>
      )}
      {version.client_notes && (
        <p className="mt-2 whitespace-pre-wrap">
          <span className="text-muted">ملاحظات للعميل: </span>
          {version.client_notes}
        </p>
      )}
      {version.internal_notes && (
        <p className="mt-2 whitespace-pre-wrap">
          <span className="text-muted">ملاحظات داخلية: </span>
          {version.internal_notes}
        </p>
      )}
    </section>
  );
}

function TotalsPanel({
  t,
  preview,
  missingCost,
}: {
  t: Totals;
  preview: boolean;
  missingCost: boolean;
}) {
  const noCost = t.expectedCost <= 0n || missingCost;
  const pct = noCost ? null : marginPercentText(t.expectedMargin, t.total);
  const rows: [string, string, boolean?][] = [
    ['إجمالي البنود', formatMoney(t.subtotal)],
    ['الخصم', formatMoney(t.discountAmount)],
    ['الإجمالي', formatMoney(t.total), true],
    ['التكلفة المتوقعة', formatMoney(t.expectedCost)],
    [
      'الربح المتوقع',
      noCost
        ? 'التكلفة غير مسجلة'
        : `${formatMoney(t.expectedMargin)}${pct ? ` (${pct}%)` : ''}`,
    ],
  ];
  return (
    <section
      className="max-w-md rounded-card border border-line bg-surface p-3"
      aria-label="الإجماليات"
    >
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-lg font-bold">الإجماليات</h2>
        {preview && <StatusBadge tone="warn">معاينة قبل الحفظ</StatusBadge>}
      </div>
      <dl className="grid grid-cols-1 gap-1">
        {rows.map(([k, v, strong]) => (
          <div
            key={k}
            className="flex justify-between gap-2 border-b border-line py-1"
          >
            <dt className="text-muted">{k}</dt>
            <dd className={`tabular-nums ${strong ? 'font-bold' : ''}`}>{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function ActivityList({
  history,
  personName,
}: {
  history: Row[];
  personName: (id: string | null) => string;
}) {
  if (history.length === 0)
    return <p className="text-sm text-muted">مفيش نشاط.</p>;
  return (
    <ol className="space-y-2">
      {history.map((h) => (
        <li
          key={h.id}
          className="rounded-card border border-line bg-surface p-3 text-sm"
        >
          <div className="flex flex-wrap justify-between gap-2">
            <span>
              {h.from_state
                ? `${STATE_LABEL[h.from_state] ?? h.from_state} ← `
                : 'إنشاء ← '}
              <strong>{STATE_LABEL[h.to_state] ?? h.to_state}</strong>
              {h.version_no ? ` (نسخة ${h.version_no})` : ''}
            </span>
            <span className="text-muted">
              {formatDateTime(h.created_at)} · {personName(h.actor_id)}
            </span>
          </div>
          {h.note && <div className="mt-1 text-muted">{h.note}</div>}
        </li>
      ))}
    </ol>
  );
}

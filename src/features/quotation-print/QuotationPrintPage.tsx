/** A4 Arabic quotation. Prints client_notes only: never internal notes, expected cost, margins or warnings. */
import { Link, useParams, useSearchParams } from 'react-router';
import { supabase } from '../../lib/supabase';
import { unwrap } from '../../lib/rpc';
import { useQuery } from '../../lib/useQuery';
import { formatDate } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { Button } from '../../components/Button';
import { ErrorState, LoadingState } from '../../components/States';
import { FileImage } from '../../components/files/FileImage';
import { WhatsAppButton } from './WhatsAppButton';

type Num = number | string;
type Version = {
  id: string;
  version_no: number;
  title: string;
  description: string | null;
  valid_until: string | null;
  client_notes: string | null;
  subtotal: Num;
  discount_amount: Num;
  total: Num;
  frozen_at: string | null;
  created_at: string;
};
type Line = {
  id: string;
  line_no: number;
  description: string;
  pricing_mode: 'unit' | 'area';
  unit_label: string | null;
  quantity: Num;
  width_m: Num | null;
  height_m: Num | null;
  waste_percent: Num | null;
  unit_price: Num;
  line_total: Num;
};
type Quote = {
  quotation_number: string;
  request_date: string;
  clients: {
    name: string;
    contact_name: string | null;
    phone: string | null;
    address: string | null;
    client_number: string;
  };
};

type Company = Record<
  | 'name'
  | 'phone'
  | 'email'
  | 'address'
  | 'registration_no'
  | 'tax_no'
  | 'bank_details'
  | 'terms',
  string | null
> & { logo_file_id: string | null };

const money = (v: Num) => formatMoney(BigInt(String(v)));
// Decimal strings from the server are shown as given, minus trailing zeros.
const plain = (v: Num) =>
  String(v)
    .replace(/(\.\d*?)0+$/, '$1')
    .replace(/\.$/, '');

function Placeholder({ label, tall }: { label: string; tall?: boolean }) {
  return (
    <div
      className={`flex items-center justify-center border-2 border-dashed border-danger px-2 text-center text-sm font-bold text-danger ${tall ? 'min-h-24' : 'min-h-10'}`}
    >
      [{label}]
    </div>
  );
}

function Filled({
  value,
  label,
  tall,
}: {
  value: string;
  label: string;
  tall?: boolean;
}) {
  return value.trim() ? (
    <div className="whitespace-pre-line">{value}</div>
  ) : (
    <Placeholder label={label} tall={tall} />
  );
}

export function QuotationPrintPage() {
  const { id = '' } = useParams();
  const [sp] = useSearchParams();
  const wanted = Number(sp.get('version')) || null;

  const q = useQuery(async () => {
    const quote = await unwrap<Quote>(
      supabase
        .from('quotations')
        .select(
          'quotation_number,request_date,clients(name,contact_name,phone,address,client_number)',
        )
        .eq('id', id)
        .single(),
    );
    const versions = await unwrap<Version[]>(
      supabase
        .from('quotation_versions')
        .select(
          'id,version_no,title,description,valid_until,client_notes,subtotal,discount_amount,total,frozen_at,created_at',
        )
        .eq('quotation_id', id)
        .order('version_no', { ascending: false }),
    );
    const v =
      (wanted && versions.find((x) => x.version_no === wanted)) ||
      versions.find((x) => x.frozen_at) ||
      versions[0];
    if (!v) throw new Error('not found');
    const lines = await unwrap<Line[]>(
      supabase
        .from('quotation_lines')
        .select(
          'id,line_no,description,pricing_mode,unit_label,quantity,width_m,height_m,waste_percent,unit_price,line_total',
        )
        .eq('version_id', v.id)
        .order('line_no'),
    );
    const company = await unwrap<Company>(
      supabase
        .from('company_profile')
        .select(
          'name,logo_file_id,phone,email,address,registration_no,tax_no,bank_details,terms',
        )
        .single(),
    );
    return { quote, v, lines, company };
  }, [id, wanted]);

  if (q.loading) return <LoadingState />;
  if (q.error || !q.data)
    return (
      <ErrorState
        message={q.error ?? 'تعذر تحميل عرض السعر'}
        onRetry={q.reload}
      />
    );
  const { quote, v, lines, company } = q.data;
  const contact = [company.address, company.phone, company.email]
    .filter(Boolean)
    .join('\n');
  const registration = [
    company.registration_no && `السجل التجاري: ${company.registration_no}`,
    company.tax_no && `الرقم الضريبي: ${company.tax_no}`,
  ]
    .filter(Boolean)
    .join('\n');
  const c = quote.clients;
  const draft = !v.frozen_at;
  const discount = BigInt(String(v.discount_amount));

  return (
    <div>
      <style>{`
        @page { size: A4; margin: 14mm; }
        @media print {
          html, body { background: #fff !important; }
          .qp-sheet { box-shadow: none !important; border: 0 !important; margin: 0 !important; padding: 0 !important; width: auto !important; min-height: 0 !important; }
          .qp-sheet tr, .qp-sheet .qp-keep { break-inside: avoid; }
        }
      `}</style>
      <div className="no-print mb-4 flex flex-wrap items-center gap-2">
        <Link to="/quotations" className="text-sm font-semibold text-brand">
          رجوع إلى عروض الأسعار
        </Link>
        <span className="flex-1" />
        <WhatsAppButton
          clientName={c.name}
          phone={c.phone}
          number={quote.quotation_number}
          total={BigInt(String(v.total))}
          validUntil={v.valid_until}
        />
        <Button onClick={() => window.print()}>طباعة / حفظ PDF</Button>
      </div>
      {draft && (
        <p className="no-print mb-3 rounded-ctl bg-brand-soft p-2 text-sm">
          هذه نسخة مسودة وغير مرسلة، ولن تُرسل للعميل بهذا الشكل.
        </p>
      )}

      <article
        dir="rtl"
        className="qp-sheet relative mx-auto w-full max-w-[210mm] overflow-hidden border border-line bg-white p-5 text-[13px] leading-relaxed text-black shadow-md md:min-h-[297mm] md:p-[14mm]"
      >
        {draft && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 flex items-center justify-center text-[120px] font-black text-black/10"
            style={{ transform: 'rotate(-30deg)' }}
          >
            مسودة
          </div>
        )}

        <header className="mb-5 grid grid-cols-[1fr_auto] items-start gap-4 border-b-2 border-black pb-3">
          <div>
            <h1 className="mb-1 text-2xl font-black">
              {company.name?.trim() || '[اسم الشركة]'}
            </h1>
            <Filled value={contact} label="بيانات التواصل" />
            <div className="mt-2">
              <Filled
                value={registration}
                label="السجل التجاري / الرقم الضريبي"
              />
            </div>
          </div>
          <div className="w-32">
            {company.logo_file_id ? (
              <FileImage fileId={company.logo_file_id} alt="الشعار" contain />
            ) : (
              <Placeholder label="مكان الشعار" tall />
            )}
          </div>
        </header>

        <h2 className="mb-3 text-center text-xl font-black">عرض سعر</h2>

        <section className="qp-keep mb-4 grid grid-cols-2 gap-4">
          <dl className="space-y-1">
            <div>
              <dt className="inline font-bold">رقم العرض: </dt>
              <dd className="ltr inline">{quote.quotation_number}</dd>
            </div>
            <div>
              <dt className="inline font-bold">التاريخ: </dt>
              <dd className="inline">{formatDate(quote.request_date)}</dd>
            </div>
            <div>
              <dt className="inline font-bold">صلاحية العرض حتى: </dt>
              <dd className="inline">
                {v.valid_until ? formatDate(v.valid_until) : '—'}
              </dd>
            </div>
            {v.version_no > 1 && (
              <div>
                <dt className="inline font-bold">النسخة: </dt>
                <dd className="inline">{v.version_no}</dd>
              </div>
            )}
          </dl>
          <dl className="space-y-1 rounded border border-black/30 p-2">
            <div>
              <dt className="inline font-bold">السادة: </dt>
              <dd className="inline">{c.name}</dd>
            </div>
            {c.contact_name && (
              <div>
                <dt className="inline font-bold">عناية: </dt>
                <dd className="inline">{c.contact_name}</dd>
              </div>
            )}
            {c.phone && (
              <div>
                <dt className="inline font-bold">الهاتف: </dt>
                <dd className="ltr inline">{c.phone}</dd>
              </div>
            )}
            {c.address && (
              <div>
                <dt className="inline font-bold">العنوان: </dt>
                <dd className="inline">{c.address}</dd>
              </div>
            )}
          </dl>
        </section>

        <p className="mb-2 font-bold">{v.title}</p>
        {v.description && (
          <p className="mb-3 whitespace-pre-line">{v.description}</p>
        )}

        <table className="mb-3 w-full border-collapse text-[12px]">
          <thead>
            <tr className="bg-black/10">
              {[
                '#',
                'البيان',
                'الوحدة',
                'الكمية / الأبعاد',
                'سعر الوحدة',
                'الإجمالي',
              ].map((h) => (
                <th
                  key={h}
                  className="border border-black/40 px-2 py-1 text-start"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id}>
                <td className="border border-black/40 px-2 py-1">
                  {l.line_no}
                </td>
                <td className="border border-black/40 px-2 py-1">
                  {l.description}
                </td>
                <td className="border border-black/40 px-2 py-1">
                  {l.unit_label || (l.pricing_mode === 'area' ? 'م²' : '')}
                </td>
                <td className="border border-black/40 px-2 py-1">
                  {l.pricing_mode === 'area' &&
                  l.width_m != null &&
                  l.height_m != null
                    ? `${plain(l.width_m)} × ${plain(l.height_m)} م × ${plain(l.quantity)}`
                    : plain(l.quantity)}
                </td>
                <td className="ltr border border-black/40 px-2 py-1 text-end">
                  {money(l.unit_price)}
                </td>
                <td className="ltr border border-black/40 px-2 py-1 text-end">
                  {money(l.line_total)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <table className="qp-keep mb-4 ms-auto w-72 border-collapse">
          <tbody>
            <tr>
              <td className="px-2 py-1">الإجمالي الفرعي</td>
              <td className="ltr px-2 py-1 text-end">{money(v.subtotal)}</td>
            </tr>
            {discount > 0n && (
              <tr>
                <td className="px-2 py-1">الخصم</td>
                <td className="ltr px-2 py-1 text-end">
                  -{money(v.discount_amount)}
                </td>
              </tr>
            )}
            <tr className="border-t-2 border-black text-base font-black">
              <td className="px-2 py-1">الإجمالي المطلوب</td>
              <td className="ltr px-2 py-1 text-end">{money(v.total)}</td>
            </tr>
          </tbody>
        </table>

        {v.client_notes && (
          <section className="qp-keep mb-4">
            <h3 className="font-bold">ملاحظات</h3>
            <p className="whitespace-pre-line">{v.client_notes}</p>
          </section>
        )}

        <section className="qp-keep mb-4">
          <h3 className="mb-1 font-bold">الشروط والأحكام</h3>
          <Filled value={company.terms ?? ''} label="الشروط والأحكام" tall />
        </section>

        <section className="qp-keep mb-4">
          <h3 className="mb-1 font-bold">بيانات الدفع</h3>
          <Filled
            value={company.bank_details ?? ''}
            label="بيانات الحساب البنكي"
          />
        </section>

        <section className="qp-keep mt-8 grid grid-cols-2 gap-8">
          <div>
            <p className="mb-8 font-bold">عن الشركة</p>
            <div className="border-t border-black pt-1">الاسم والتوقيع</div>
          </div>
          <div>
            <p className="mb-8 font-bold">موافقة العميل</p>
            <div className="border-t border-black pt-1">
              الاسم والتوقيع والتاريخ
            </div>
          </div>
        </section>
      </article>
    </div>
  );
}

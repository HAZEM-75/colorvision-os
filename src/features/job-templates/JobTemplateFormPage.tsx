import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { supabase } from '../../lib/supabase';
import { rpc, unwrap } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { todayCairo } from '../../lib/dates';
import {
  MONEY_ERROR_AR,
  parseMoney,
  piastersToInput,
  toLatinDigits,
} from '../../lib/money';
import { useToast } from '../../components/Toast';
import { PageHeader } from '../../components/PageHeader';
import { Button } from '../../components/Button';
import { MoneyInput } from '../../components/MoneyInput';
import { DateField, Select, TextArea, TextInput } from '../../components/Field';
import { LoadingState } from '../../components/States';
import { DIVISION_OPTIONS } from '../quotations/labels';

const KINDS = [
  { value: 'design', label: 'تصميم' },
  { value: 'printing', label: 'طباعة' },
  { value: 'execution', label: 'تنفيذ' },
  { value: 'general', label: 'عام' },
];
type Line = {
  description: string;
  quantity: string;
  unit_label: string;
  unit_price: string;
  price_date: string;
};
type Item = { kind: string; title: string; photos: string; lines: Line[] };

const newLine = (): Line => ({
  description: '',
  quantity: '1',
  unit_label: '',
  unit_price: '',
  price_date: todayCairo(),
});
const newItem = (): Item => ({
  kind: 'general',
  title: '',
  photos: '',
  lines: [],
});

export function JobTemplateFormPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const [loading, setLoading] = useState(!!id);
  const [name, setName] = useState('');
  const [division, setDivision] = useState('');
  const [description, setDescription] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) return;
    (async () => {
      try {
        const t = await unwrap<{
          name: string;
          division: string | null;
          description: string | null;
          archived_at: string | null;
        }>(supabase.from('job_templates').select('*').eq('id', id).single());
        const its = await unwrap<
          { id: string; kind: string; title: string; photo_labels: string[] }[]
        >(
          supabase
            .from('job_template_items')
            .select('*')
            .eq('template_id', id)
            .order('item_no'),
        );
        const ids = its.map((i) => i.id);
        const cls = ids.length
          ? await unwrap<
              (Line & {
                item_id: string;
                unit_price: number | string;
                quantity: number | string;
              })[]
            >(
              supabase
                .from('job_template_cost_lines')
                .select('*')
                .in('item_id', ids)
                .order('line_no'),
            )
          : [];
        setName(t.name);
        setDivision(t.division ?? '');
        setDescription(t.description ?? '');
        setItems(
          its.map((i) => ({
            kind: i.kind,
            title: i.title,
            photos: i.photo_labels.join('، '),
            lines: cls
              .filter((c) => c.item_id === i.id)
              .map((c) => ({
                description: c.description,
                quantity: String(c.quantity),
                unit_label: c.unit_label ?? '',
                unit_price: piastersToInput(BigInt(c.unit_price)),
                price_date: c.price_date,
              })),
          })),
        );
        if (t.archived_at) setErr('القالب مؤرشف. ارجّعه الأول عشان تعدّله.');
      } catch (e) {
        setErr(errorMessage(e));
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  const setItem = (i: number, patch: Partial<Item>) =>
    setItems((a) => a.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const setLine = (i: number, j: number, patch: Partial<Line>) =>
    setItem(i, {
      lines: items[i]!.lines.map((x, k) => (k === j ? { ...x, ...patch } : x)),
    });

  const save = async () => {
    setErr('');
    if (!name.trim()) return setErr('اكتب اسم القالب');
    const payload = [];
    for (const [i, it] of items.entries()) {
      if (!it.title.trim()) return setErr(`البند ${i + 1}: اكتب العنوان`);
      const cost_lines = [];
      for (const [j, l] of it.lines.entries()) {
        const at = `البند ${i + 1}، سطر التكلفة ${j + 1}`;
        if (!l.description.trim()) return setErr(`${at}: اكتب الوصف`);
        const q = toLatinDigits(l.quantity).trim();
        if (!/^\d+(\.\d{1,3})?$/.test(q) || Number(q) <= 0)
          return setErr(
            `${at}: الكمية لازم تكون رقم أكبر من صفر (3 خانات عشرية كحد أقصى)`,
          );
        const p = parseMoney(l.unit_price);
        if (!p.ok) return setErr(`${at}: ${MONEY_ERROR_AR[p.reason]}`);
        if (!l.price_date) return setErr(`${at}: لازم تاريخ السعر`);
        cost_lines.push({
          description: l.description.trim(),
          quantity: q,
          unit_label: l.unit_label.trim() || null,
          unit_price: p.piasters.toString(),
          price_date: l.price_date,
        });
      }
      payload.push({
        kind: it.kind,
        title: it.title.trim(),
        photo_labels: it.photos
          .split(/[,،\n]/)
          .map((s) => s.trim())
          .filter(Boolean),
        cost_lines,
      });
    }
    const args = {
      p_name: name.trim(),
      p_items: payload,
      p_division: division || null,
      p_description: description.trim() || null,
    };
    setBusy(true);
    try {
      if (id) await rpc('update_job_template', { p_template_id: id, ...args });
      else await rpc('create_job_template', args);
      toast('تم الحفظ');
      nav('/settings/job-templates');
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingState />;
  return (
    <>
      <PageHeader title={id ? 'تعديل قالب' : 'قالب جديد'} />
      <section className="mb-4 rounded-card border border-line bg-surface p-4">
        <TextInput
          label="اسم القالب"
          value={name}
          onChange={setName}
          required
        />
        <Select
          label="القسم"
          value={division}
          onChange={setDivision}
          options={DIVISION_OPTIONS}
          placeholder="أي قسم"
        />
        <TextArea label="الوصف" value={description} onChange={setDescription} />
      </section>

      {items.map((it, i) => (
        <section
          key={i}
          className="mb-4 rounded-card border border-line bg-surface p-4"
        >
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-bold">بند {i + 1}</h2>
            <Button
              variant="ghost"
              onClick={() => setItems((a) => a.filter((_, k) => k !== i))}
            >
              حذف البند
            </Button>
          </div>
          <Select
            label="النوع"
            value={it.kind}
            onChange={(v) => setItem(i, { kind: v })}
            options={KINDS}
          />
          <TextInput
            label="العنوان"
            value={it.title}
            onChange={(v) => setItem(i, { title: v })}
            required
          />
          <TextArea
            label="أسماء الصور المطلوبة (اختياري)"
            value={it.photos}
            onChange={(v) => setItem(i, { photos: v })}
            rows={2}
            hint="افصل بينهم بفاصلة، مثال: قبل، بعد، تفصيلة"
          />
          <h3 className="mb-2 mt-3 text-sm font-bold">التكلفة المتوقعة</h3>
          {it.lines.map((l, j) => (
            <div key={j} className="mb-3 rounded-ctl border border-line p-3">
              <TextInput
                label="الوصف"
                value={l.description}
                onChange={(v) => setLine(i, j, { description: v })}
                required
              />
              <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
                <TextInput
                  label="الكمية"
                  value={l.quantity}
                  onChange={(v) => setLine(i, j, { quantity: v })}
                  ltr
                  inputMode="decimal"
                  required
                />
                <TextInput
                  label="الوحدة"
                  value={l.unit_label}
                  onChange={(v) => setLine(i, j, { unit_label: v })}
                />
                <MoneyInput
                  label="سعر الوحدة"
                  value={l.unit_price}
                  onChange={(t) => setLine(i, j, { unit_price: t })}
                  required
                />
                <DateField
                  label="تاريخ السعر"
                  value={l.price_date}
                  onChange={(v) => setLine(i, j, { price_date: v })}
                  required
                  hint="اليوم اللي السعر ده كان صحيح فيه"
                />
              </div>
              <Button
                variant="ghost"
                onClick={() =>
                  setItem(i, { lines: it.lines.filter((_, k) => k !== j) })
                }
              >
                حذف السطر
              </Button>
            </div>
          ))}
          <Button
            variant="secondary"
            onClick={() => setItem(i, { lines: [...it.lines, newLine()] })}
          >
            إضافة سطر تكلفة
          </Button>
        </section>
      ))}
      <div className="mb-4">
        <Button
          variant="secondary"
          onClick={() => setItems((a) => [...a, newItem()])}
        >
          إضافة بند
        </Button>
      </div>
      {err && (
        <p role="alert" className="mb-3 text-sm text-danger">
          {err}
        </p>
      )}
      <div className="flex gap-2">
        <Button disabled={busy} onClick={save}>
          حفظ
        </Button>
        <Button
          variant="secondary"
          onClick={() => nav('/settings/job-templates')}
        >
          إلغاء
        </Button>
      </div>
    </>
  );
}

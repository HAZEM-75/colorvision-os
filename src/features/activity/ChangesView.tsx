/** Readable before/after table of an audit `changes` object: { field: { old?, new? } }. */
import { FIELD_AR } from './labels';

const show = (v: unknown) =>
  v === undefined
    ? ''
    : v === null
      ? 'فاضي'
      : v === true
        ? 'نعم'
        : v === false
          ? 'لا'
          : typeof v === 'object'
            ? JSON.stringify(v)
            : String(v);

export function ChangesView({
  changes,
}: {
  changes: Record<string, { old?: unknown; new?: unknown }> | null;
}) {
  const entries = Object.entries(changes ?? {});
  if (entries.length === 0)
    return <p className="text-sm text-muted">مفيش تفاصيل متسجلة.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-muted">
          <tr>
            <th className="py-1 text-start">الحقل</th>
            <th className="py-1 text-start">قبل</th>
            <th className="py-1 text-start">بعد</th>
          </tr>
        </thead>
        <tbody>
          {entries.map(([k, v]) => (
            <tr key={k} className="border-t border-line align-top">
              <td className="py-1.5 pe-2 font-semibold">{FIELD_AR[k] ?? k}</td>
              <td className="py-1.5 pe-2 break-all">{show(v?.old)}</td>
              <td className="py-1.5 break-all">{show(v?.new)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

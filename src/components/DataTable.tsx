/**
 * DataTable with server-side pagination.
 * Props: columns [{key, header, render(row), className?, numeric?}], rows, rowKey(row), loading?, error?, onRetry?,
 *   emptyTitle, emptyHint?, page (0-based), pageSize, total, onPageChange(page), onRowClick?(row).
 * Query the server with `.range(page*pageSize, page*pageSize+pageSize-1)` and `{count:'exact'}`. Scrolls inside its own box on phones.
 */
import type { ReactNode } from 'react';
import { Button } from './Button';
import { EmptyState, ErrorState, LoadingState } from './States';

export type Column<T> = {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  className?: string;
  numeric?: boolean;
};

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading,
  error,
  onRetry,
  emptyTitle,
  emptyHint,
  page,
  pageSize,
  total,
  onPageChange,
  onRowClick,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (r: T) => string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  emptyTitle: string;
  emptyHint?: string;
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (p: number) => void;
  onRowClick?: (r: T) => void;
}) {
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  if (loading && rows.length === 0) return <LoadingState />;
  if (rows.length === 0)
    return <EmptyState title={emptyTitle} hint={emptyHint} />;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div>
      <div className="max-w-full overflow-x-auto rounded-card border border-line bg-surface">
        <table className="w-full min-w-max text-sm">
          <thead className="bg-bg text-muted">
            <tr>
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={`px-3 py-2.5 text-start font-semibold ${c.className ?? ''}`}
                >
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className={loading ? 'opacity-60' : ''}>
            {rows.map((r) => (
              <tr
                key={rowKey(r)}
                className={`border-t border-line ${onRowClick ? 'cursor-pointer hover:bg-bg' : ''}`}
                onClick={onRowClick ? () => onRowClick(r) : undefined}
              >
                {columns.map((c) => (
                  <td
                    key={c.key}
                    className={`px-3 py-2.5 align-top ${c.numeric ? 'tabular-nums' : ''} ${c.className ?? ''}`}
                  >
                    {c.render(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <nav
          aria-label="الصفحات"
          className="mt-3 flex items-center justify-between gap-2 text-sm"
        >
          <Button
            variant="secondary"
            disabled={page <= 0}
            onClick={() => onPageChange(page - 1)}
          >
            السابق
          </Button>
          <span>
            صفحة {page + 1} من {pages} ({total})
          </span>
          <Button
            variant="secondary"
            disabled={page + 1 >= pages}
            onClick={() => onPageChange(page + 1)}
          >
            التالي
          </Button>
        </nav>
      )}
    </div>
  );
}

/**
 * "Excel" button with progress and cancel. `build` returns the page's query WITHOUT range, with the page's current
 * filters; the button pages through it 500 rows at a time. Keys in `columns` are fields of the returned rows.
 */
import { useRef, useState } from 'react';
import { Button } from '../../components/Button';
import { useToast } from '../../components/Toast';
import { exportRows } from '../../lib/export/exportRows';
import type { ExportColumn, Row } from '../../lib/export/pure';
import { toAppError } from '../../lib/errors';

type Rangeable = {
  range(
    from: number,
    to: number,
  ): PromiseLike<{ data: unknown[] | null; error: unknown }>;
};

export function ExportButton({
  title,
  columns,
  build,
  map,
}: {
  title: string;
  columns: ExportColumn[];
  build: () => Rangeable;
  /** Optional: turn a fetched row into the export row (labels, joins). */
  map?: (r: Row) => Row;
}) {
  const toast = useToast();
  const [state, setState] = useState<{ done: number } | null>(null);
  const ctl = useRef<AbortController | null>(null);

  async function run() {
    ctl.current = new AbortController();
    setState({ done: 0 });
    try {
      await exportRows({
        title,
        columns,
        signal: ctl.current.signal,
        fetchPage: async (off, limit) => {
          const { data, error } = await build().range(off, off + limit - 1);
          if (error) throw error;
          const rows = (data ?? []) as Row[];
          return map ? rows.map(map) : rows;
        },
        onProgress: (done) => setState({ done }),
      });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError'))
        toast(toAppError(e).message, 'error');
    } finally {
      setState(null);
    }
  }

  return state ? (
    <Button variant="secondary" onClick={() => ctl.current?.abort()}>
      إلغاء التصدير {state.done > 0 ? `(${state.done})` : ''}
    </Button>
  ) : (
    <Button variant="secondary" onClick={run}>
      Excel
    </Button>
  );
}

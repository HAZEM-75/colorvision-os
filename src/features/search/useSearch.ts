import { useEffect, useState } from 'react';
import { rpc } from '../../lib/rpc';
import { useQuery } from '../../lib/useQuery';
import type { Hit } from './logic';

/** Debounced search. The server normalises Arabic letters and digits. */
export function useSearch(text: string, limit: number, delay = 250) {
  const [q, setQ] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), delay);
    return () => clearTimeout(t);
  }, [text, delay]);
  const res = useQuery(
    () =>
      q
        ? rpc<Hit[]>('global_search', { p_query: q, p_limit: limit })
        : Promise.resolve([] as Hit[]),
    [q, limit],
  );
  // Still waiting for the debounce or the answer.
  const pending = text.trim() !== q || res.loading;
  return {
    q,
    pending,
    hits: res.data ?? [],
    error: res.error,
    reload: res.reload,
  };
}

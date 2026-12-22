/** useQuery(fn, deps): {data, error (Arabic), loading, reload}. `fn` runs again whenever deps change or reload() is called. */
import { useCallback, useEffect, useState } from 'react';
import { errorMessage } from './errors';

export function useQuery<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [tick, setTick] = useState(0);
  const key = `${tick}|${JSON.stringify(deps)}`;
  const [res, setRes] = useState<{ key: string; data?: T; error?: string }>({
    key: '',
  });
  useEffect(() => {
    let live = true;
    fn().then(
      (data) => live && setRes({ key, data }),
      (e) => live && setRes({ key, error: errorMessage(e) }),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` already encodes deps and tick
  }, [key]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return {
    data: res.error ? undefined : res.data,
    error: res.key === key ? (res.error ?? null) : null,
    loading: res.key !== key,
    reload,
  };
}

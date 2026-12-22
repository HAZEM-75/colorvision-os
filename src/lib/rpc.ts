/** Typed wrappers: every failure becomes an AppError with an Arabic message. */
import type { PostgrestError } from '@supabase/supabase-js';
import { supabase, functionsUrl } from './supabase';
import { toAppError } from './errors';

/** Unwrap a supabase-js result: `const rows = await unwrap(supabase.from('x').select())`. */
export async function unwrap<T>(
  q: PromiseLike<{ data: T | null; error: PostgrestError | null }>,
): Promise<T> {
  let res;
  try {
    res = await q;
  } catch (e) {
    throw toAppError(e);
  }
  if (res.error) throw toAppError(res.error);
  return res.data as T;
}

/** Call a database function (RPC). */
export function rpc<T = void>(
  name: string,
  args?: Record<string, unknown>,
): Promise<T> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- names are checked by the contract, not generated types
  return unwrap<T>((supabase.rpc as any)(name, args ?? {}));
}

/** Call an Edge Function with the caller's access token. Returns the `ok:true` body. */
export async function callFunction<T extends object = Record<string, never>>(
  name: string,
  body: Record<string, unknown>,
): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  let res: Response;
  try {
    res = await fetch(`${functionsUrl}/${name}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: import.meta.env.VITE_SUPABASE_ANON_KEY as string,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });
  } catch (e) {
    throw toAppError(e);
  }
  let json: { ok?: boolean; code?: string; message?: string } | null = null;
  try {
    json = await res.json();
  } catch {
    /* non-JSON body */
  }
  if (!res.ok || !json || json.ok === false) {
    const code =
      json?.code ??
      (res.status === 401
        ? 'unauthorized'
        : res.status === 403
          ? 'forbidden'
          : 'unknown');
    throw toAppError({ code, message: json?.message });
  }
  return json as T;
}

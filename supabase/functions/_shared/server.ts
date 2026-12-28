// Shared by all functions: CORS, response shape, clients, caller verification.
// Never log request bodies, tokens or caught error objects: they can carry passwords.
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';
import postgres from 'npm:postgres@3.4.7';
import { allowedOrigins, corsHeaders, isAllowed } from './cors.ts';

const env = (name: string): string => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`missing environment variable ${name}`);
  return value;
};

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };
const url = env('SUPABASE_URL');
const service = createClient(url, env('SUPABASE_SERVICE_ROLE_KEY'), noSession);
export const admin = service.auth.admin;
export const storage = service.storage;
// A new client per use: a sign-in must never leave a session behind for the next request.
export const publicClient = () => createClient(url, env('SUPABASE_ANON_KEY'), noSession);

// Direct connection, because the REST API can neither revoke another user's sessions
// nor write several rows in one transaction with the real caller as audit actor.
const sql = postgres(env('SUPABASE_DB_URL'), { max: 3, idle_timeout: 20, prepare: false });
export type Tx = postgres.TransactionSql;

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}
export const invalid = (message: string) => new HttpError(400, 'validation', message);

const allowed = allowedOrigins(Deno.env.get('APP_ORIGIN'));
const respond = (cors: Record<string, string>, status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

export type Caller = { id: string; email: string; mustChangePassword: boolean };
type Body = Record<string, unknown>;

// Runs work in one transaction. The verified caller is the audit actor (auth.uid()).
export const asCaller = <T>(caller: Pick<Caller, 'id'>, work: (tx: Tx) => Promise<T>) =>
  sql.begin(async (tx) => {
    const claims = JSON.stringify({ sub: caller.id, role: 'service_role' });
    await tx`select set_config('request.jwt.claims', ${claims}, true)`;
    return await work(tx);
  });

export const revokeSessions = (tx: Tx, userId: string) =>
  tx`delete from auth.sessions where user_id = ${userId}`;

// The caller is whoever Auth says owns the token, never an id from the body.
// getUser also refuses tokens whose session was revoked.
async function verifyCaller(req: Request, options: { manager: boolean }): Promise<Caller> {
  const token = req.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  const unauthorized = new HttpError(401, 'unauthorized', 'sign in again');
  if (!token) throw unauthorized;
  const { data, error } = await publicClient().auth.getUser(token);
  if (error || !data.user?.email) throw unauthorized;
  const caller = { id: data.user.id, email: data.user.email };

  const [row] = await asCaller(caller, (tx) =>
    tx`select p.is_active, p.must_change_password,
              public.has_capability('users.manage') as manager
       from public.profiles p where p.id = ${caller.id}`);
  if (!row?.is_active) throw new HttpError(403, 'forbidden', 'account is not active');
  if (options.manager) {
    if (row.must_change_password) {
      throw new HttpError(403, 'must_change_password', 'change the password first');
    }
    if (!row.manager) throw new HttpError(403, 'forbidden', 'users.manage is required');
  }
  return { ...caller, mustChangePassword: row.must_change_password };
}

export function serve(
  name: string,
  options: { manager: boolean },
  handler: (caller: Caller, body: Body) => Promise<Body>,
) {
  Deno.serve(async (req) => {
    const origin = req.headers.get('Origin');
    const cors = corsHeaders(origin, allowed);
    const json = (status: number, body: unknown) => respond(cors, status, body);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    try {
      if (!isAllowed(origin, allowed)) throw new HttpError(403, 'origin_not_allowed', 'unknown app address');
      if (req.method !== 'POST') throw invalid('POST only');
      const caller = await verifyCaller(req, options);
      const body = await req.json().catch(() => null);
      if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid('JSON object expected');
      return json(200, { ok: true, ...(await handler(caller, body as Body)) });
    } catch (e) {
      if (e instanceof HttpError) {
        return json(e.status, { ok: false, code: e.code, message: e.message });
      }
      const code = String((e as { code?: unknown } | null)?.code ?? 'unknown');
      console.error(`${name} failed, code ${code}`);
      return json(500, { ok: false, code: 'internal', message: 'unexpected error' });
    }
  });
}

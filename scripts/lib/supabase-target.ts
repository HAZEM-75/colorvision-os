// Reads which Supabase project a maintenance script works on, and refuses anything unexpected.
// Keys and passwords are never printed, never put on a command line and never written to a file.
import { spawnSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';

export const BUCKET = 'files';
const LOCAL = ['127.0.0.1', 'localhost'];
// The image of the local stack: its pg_dump and psql match the server version (17).
const PG_IMAGE = 'public.ecr.aws/supabase/postgres:17.12.0.009';

export const maskHost = (host: string) =>
  LOCAL.includes(host) ? host : `${host.slice(0, 4)}***`;

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}.`);
  return value;
}

/** Throws unless the API address is the expected host and the database belongs to the same project. */
export function checkHosts(
  apiUrl: string,
  expectedHost: string,
  dbUrl?: string,
): void {
  const api = new URL(apiUrl).hostname;
  if (api !== expectedHost)
    throw new Error(
      `Refused: the address is ${maskHost(api)}, not the expected host.`,
    );
  if (dbUrl === undefined) return;
  const db = new URL(dbUrl);
  const ref = api.split('.')[0]!;
  const sameProject = LOCAL.includes(api)
    ? LOCAL.includes(db.hostname)
    : db.hostname === `db.${ref}.supabase.co` ||
      (db.hostname.endsWith('.pooler.supabase.com') &&
        decodeURIComponent(db.username).endsWith(`.${ref}`));
  if (!sameProject)
    throw new Error('Refused: the database is not of the expected project.');
}

/** prefix BACKUP or RESTORE: <prefix>_SUPABASE_URL, _SERVICE_ROLE_KEY, _EXPECTED_HOST and, with database, _DB_URL. */
export function target(
  prefix: 'BACKUP' | 'RESTORE',
  { database }: { database: boolean },
) {
  const url = required(`${prefix}_SUPABASE_URL`);
  const key = required(`${prefix}_SERVICE_ROLE_KEY`);
  const expected = required(`${prefix}_EXPECTED_HOST`);
  const dbUrl = database ? required(`${prefix}_DB_URL`) : undefined;
  checkHosts(url, expected, dbUrl);
  const api = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return {
    api,
    host: maskHost(expected),
    pg: (args: string[], input?: string | Uint8Array) => {
      if (!dbUrl) throw new Error('no database connection was asked for');
      return runPg(dbUrl, args, input);
    },
  };
}

// The connection travels as environment variables: a command line is visible to other programs.
function runPg(
  dbUrl: string,
  args: string[],
  input?: string | Uint8Array,
): Buffer {
  const db = new URL(dbUrl);
  const local = LOCAL.includes(db.hostname);
  const env = {
    PGHOST: local ? 'host.docker.internal' : db.hostname,
    PGPORT: db.port || '5432',
    PGUSER: decodeURIComponent(db.username),
    PGPASSWORD: decodeURIComponent(db.password),
    PGDATABASE: db.pathname.slice(1) || 'postgres',
    // shortcut: encrypted but the certificate is not checked, use verify-full with the Supabase CA file if needed.
    PGSSLMODE: local ? 'disable' : 'require',
  };
  const run = spawnSync(
    'docker',
    [
      'run',
      '--rm',
      '-i',
      '--add-host=host.docker.internal:host-gateway',
      '--entrypoint',
      args[0]!,
      ...Object.keys(env).flatMap((name) => ['-e', name]),
      PG_IMAGE,
      ...args.slice(1),
    ],
    { input, env: { ...process.env, ...env }, maxBuffer: 2 ** 30 },
  );
  if (run.error)
    throw new Error(
      `Docker could not start: ${(run.error as NodeJS.ErrnoException).code}`,
    );
  if (run.status !== 0)
    throw new Error(
      `${args[0]} failed:\n${run.stderr.toString().trim().split('\n').slice(-6).join('\n')}`,
    );
  return run.stdout;
}

export const psql = (
  pg: ReturnType<typeof target>['pg'],
  sql: string | Uint8Array,
) =>
  pg(
    ['psql', '-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-f', '-'],
    sql,
  ).toString('utf8');

/** Runs main and reports one line on failure, without a stack that could quote a value. */
export async function runMain(main: () => Promise<void>): Promise<void> {
  try {
    await main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'unexpected error');
    process.exitCode = 1;
  }
}

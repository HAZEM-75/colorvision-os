// The only door to the private bucket. Type, size and usage rules are in the database (trigger files_guard).
import { asCaller, type Caller, HttpError, invalid, serve, storage } from '../_shared/server.ts';

type Body = Record<string, unknown>;
type FileRow = { id: string; kind: string; mime: string; size_bytes: number; state: string; storage_path: string };

const BUCKET = 'files';
const URL_SECONDS = 300;
const bucket = storage.from(BUCKET);

function uuid(value: unknown, field: string): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)) {
    throw invalid(`${field} must be a uuid`);
  }
  return value;
}

// Runs work as the caller and turns a refused rule into its hint, for example file_too_large.
async function inDb<T>(caller: Caller, work: Parameters<typeof asCaller<T>>[1]): Promise<T> {
  try {
    return await asCaller(caller, work);
  } catch (e) {
    const { code, message = '', constraint_name: constraint } = e as {
      code?: string;
      message?: string;
      constraint_name?: string;
    };
    if (code === 'P0002') throw new HttpError(404, code, message);
    if (code === '23514') throw invalid(constraint ?? message);
    const hint = message.match(/^([a-z_]+): /)?.[1];
    if (hint && code === '22023') throw new HttpError(400, hint, message);
    if (hint && code === '55006') throw new HttpError(409, hint, message);
    throw e;
  }
}

const publicRow = ({ id, kind, mime, size_bytes, state }: FileRow) => ({ id, kind, mime, size_bytes, state });

async function find(caller: Caller, body: Body): Promise<FileRow> {
  const id = uuid(body.file_id, 'file_id');
  const [row] = await asCaller(caller, (tx) =>
    tx<FileRow[]>`select id, kind, mime, size_bytes::float8 as size_bytes, state, storage_path
                  from public.files where id = ${id}`);
  if (!row) throw new HttpError(404, 'P0002', 'file not found');
  return row;
}

// Relative to the Supabase host: inside the function that host has an internal name.
const pathOf = (url: string) => {
  const { pathname, search } = new URL(url);
  return pathname + search;
};

async function signUpload(path: string): Promise<string> {
  let signed = await bucket.createSignedUploadUrl(path);
  if (signed.error) {
    // First upload of this environment. If the bucket exists, this fails and the second attempt reports the real error.
    await storage.createBucket(BUCKET, {
      public: false,
      fileSizeLimit: 52428800,
      allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    });
    signed = await bucket.createSignedUploadUrl(path);
  }
  if (signed.error) throw signed.error;
  return pathOf(signed.data.signedUrl);
}

async function requestUpload(caller: Caller, body: Body): Promise<Body> {
  const { kind, mime, size_bytes: size, name = null } = body;
  if (typeof kind !== 'string' || typeof mime !== 'string') throw invalid('kind and mime are required');
  if (!Number.isSafeInteger(size) || (size as number) <= 0) throw invalid('size_bytes must be a positive integer');
  if (name !== null && (typeof name !== 'string' || name.length > 255)) throw invalid('name: up to 255 characters');
  const parent = body.parent_file_id == null ? null : uuid(body.parent_file_id, 'parent_file_id');
  const id = crypto.randomUUID();
  return await inDb(caller, async (tx) => {
    await tx`insert into public.files (id, kind, parent_file_id, name, storage_path, mime, size_bytes, uploaded_by)
             values (${id}, ${kind}, ${parent}, ${name as string | null}, ${id}, ${mime}, ${size as number}, ${caller.id})`;
    const [usage] = await tx`select level from public.files_usage`;
    // Last, so a storage failure leaves no row behind.
    return { file_id: id, upload_url: await signUpload(id), usage_level: usage.level };
  });
}

function realType(b: Uint8Array): string | null {
  const text = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (text(0, 8) === '\x89PNG\r\n\x1a\n') return 'image/png';
  if (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') return 'image/webp';
  if (text(0, 5) === '%PDF-') return 'application/pdf';
  return null;
}

async function confirmUpload(caller: Caller, body: Body): Promise<Body> {
  const row = await find(caller, body);
  // A repeated confirm after a lost answer.
  if (row.state === 'confirmed') return { file: publicRow(row) };
  if (row.state !== 'pending') throw new HttpError(409, 'file_archived', 'this upload was archived');

  const { data, error } = await bucket.download(row.storage_path);
  if (error) throw new HttpError(409, 'upload_missing', 'the file has not arrived yet');
  const bytes = new Uint8Array(await data.arrayBuffer());
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const sha256 = [...digest].map((x) => x.toString(16).padStart(2, '0')).join('');

  const problem = bytes.length !== row.size_bytes
    ? 'size_mismatch'
    : realType(bytes) !== row.mime
    ? 'file_type_mismatch'
    : body.sha256 != null && body.sha256 !== sha256
    ? 'hash_mismatch'
    : null;
  if (problem) {
    await bucket.remove([row.storage_path]);
    await asCaller(caller, (tx) =>
      tx`update public.files set state = 'archived', archived_at = now(), archive_reason = ${problem}
         where id = ${row.id} and state = 'pending' and not private.file_in_use(id)`);
    throw new HttpError(400, problem, 'the stored bytes do not match the request, upload again');
  }
  await inDb(caller, (tx) =>
    tx`update public.files set state = 'confirmed', sha256 = ${sha256}, confirmed_at = now()
       where id = ${row.id} and state = 'pending'`);
  return { file: publicRow(await find(caller, body)) };
}

async function signedUrl(caller: Caller, body: Body): Promise<Body> {
  const row = await find(caller, body);
  if (row.state !== 'confirmed') throw new HttpError(409, 'file_not_ready', 'only a confirmed file can be opened');
  const { data, error } = await bucket.createSignedUrl(row.storage_path, URL_SECONDS);
  if (error) throw error;
  return { url: pathOf(data.signedUrl), expires_in: URL_SECONDS };
}

// A confirmed file keeps its bytes. An upload that was never confirmed loses them.
async function archive(caller: Caller, body: Body): Promise<Body> {
  const row = await find(caller, body);
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  if (!reason || reason.length > 500) throw new HttpError(400, 'reason_required', 'reason_required: up to 500 characters');
  await inDb(caller, async (tx) => {
    await tx`select set_config('app.audit_reason', ${reason}, true)`;
    await tx`update public.files set state = 'archived', archived_at = now(), archive_reason = ${reason}
             where (id = ${row.id} or parent_file_id = ${row.id}) and state <> 'archived'`;
  });
  if (row.state === 'pending') await bucket.remove([row.storage_path]);
  return {};
}

serve('files', { manager: false }, (caller, body) => {
  if (caller.mustChangePassword) {
    throw new HttpError(403, 'must_change_password', 'change the password first');
  }
  switch (body.action) {
    case 'request_upload':
      return requestUpload(caller, body);
    case 'confirm_upload':
      return confirmUpload(caller, body);
    case 'signed_url':
      return signedUrl(caller, body);
    case 'archive':
      return archive(caller, body);
    default:
      throw invalid('unknown action');
  }
});

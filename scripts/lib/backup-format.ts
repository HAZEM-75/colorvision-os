// The encrypted backup archive. Pure functions, tested in tests/unit/backup-format.test.ts.
// Layout: magic | salt 16 | iv 12 | tag 16 | AES-256-GCM(zip). The zip holds manifest.json and the entries it lists.
// shortcut: everything is built in memory, stream it when files.limit_bytes goes above 1 GB.
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  scryptSync,
} from 'node:crypto';
import { unzipSync, zipSync } from 'fflate';

type Entries = Record<string, Uint8Array>;
export type BackupInfo = {
  created_at: string;
  schema_version: string;
  row_counts: Record<string, number>;
  missing_files: string[];
};
export type Manifest = BackupInfo & {
  format: number;
  entries: { name: string; size: number; sha256: string }[];
};

const MAGIC = Buffer.from('CVBACKUP1\n');
const HEADER = MAGIC.length + 16 + 12;
const TAG = 16;
const MANIFEST = 'manifest.json';

export const sha256 = (bytes: Uint8Array): string =>
  createHash('sha256').update(bytes).digest('hex');

const deriveKey = (passphrase: string, salt: Uint8Array) =>
  scryptSync(passphrase, salt, 32, {
    N: 2 ** 17,
    r: 8,
    p: 1,
    maxmem: 2 ** 28,
  });

export function assertPassphrase(
  passphrase: string | undefined,
): asserts passphrase is string {
  if (!passphrase || passphrase.length < 16)
    throw new Error('BACKUP_PASSPHRASE is missing or shorter than 16 letters.');
}

export function encrypt(
  plain: Uint8Array,
  passphrase: string | undefined,
): Buffer {
  assertPassphrase(passphrase);
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const header = Buffer.concat([MAGIC, salt, iv]);
  const cipher = createCipheriv(
    'aes-256-gcm',
    deriveKey(passphrase, salt),
    iv,
    { authTagLength: TAG },
  );
  cipher.setAAD(header);
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([header, cipher.getAuthTag(), body]);
}

export function decrypt(
  archive: Buffer,
  passphrase: string | undefined,
): Buffer {
  assertPassphrase(passphrase);
  if (
    archive.length < HEADER + TAG ||
    !archive.subarray(0, MAGIC.length).equals(MAGIC)
  )
    throw new Error('This is not a Colorvision backup file.');
  const header = archive.subarray(0, HEADER);
  const salt = header.subarray(MAGIC.length, MAGIC.length + 16);
  const decipher = createDecipheriv(
    'aes-256-gcm',
    deriveKey(passphrase, salt),
    header.subarray(MAGIC.length + 16),
    { authTagLength: TAG },
  );
  decipher.setAAD(header);
  decipher.setAuthTag(archive.subarray(HEADER, HEADER + TAG));
  try {
    return Buffer.concat([
      decipher.update(archive.subarray(HEADER + TAG)),
      decipher.final(),
    ]);
  } catch {
    throw new Error('Wrong passphrase, or the backup file is damaged.');
  }
}

export function pack(
  entries: Entries,
  info: BackupInfo,
  passphrase: string | undefined,
) {
  const manifest = Buffer.from(
    JSON.stringify(
      {
        format: 1,
        ...info,
        entries: Object.entries(entries).map(([name, bytes]) => ({
          name,
          size: bytes.length,
          sha256: sha256(bytes),
        })),
      },
      null,
      2,
    ),
  );
  const zip = zipSync({ ...entries, [MANIFEST]: manifest }, { level: 6 });
  return {
    archive: encrypt(zip, passphrase),
    manifestSha256: sha256(manifest),
  };
}

/** Decrypts and checks every size and hash. Throws on any difference, missing or unlisted entry. */
export function unpack(archive: Buffer, passphrase: string | undefined) {
  const { [MANIFEST]: raw, ...entries } = unzipSync(
    decrypt(archive, passphrase),
  );
  if (!raw) throw new Error('The backup has no manifest.');
  const manifest = JSON.parse(Buffer.from(raw).toString('utf8')) as Manifest;
  verifyManifest(manifest, entries);
  return { manifest, entries, manifestSha256: sha256(raw) };
}

export function verifyManifest(manifest: Manifest, entries: Entries): void {
  if (manifest.format !== 1) throw new Error('Unknown backup format.');
  for (const { name, size, sha256: hash } of manifest.entries) {
    const bytes = entries[name];
    if (!bytes) throw new Error(`Missing from the backup: ${name}`);
    if (bytes.length !== size || sha256(bytes) !== hash)
      throw new Error(`Damaged in the backup: ${name}`);
  }
  if (Object.keys(entries).length !== manifest.entries.length)
    throw new Error('The backup holds entries its manifest does not list.');
}

/** Rows per table, read from the dump itself so they always match it. COPY writes one line per row. */
export function countRows(dump: Buffer): Record<string, number> {
  const counts: Record<string, number> = {};
  let table: string | null = null;
  let from = 0;
  while (from < dump.length) {
    let to = dump.indexOf(10, from);
    if (to < 0) to = dump.length;
    if (table === null) {
      const line = dump.toString('utf8', from, Math.min(to, from + 400));
      const match = line.match(/^COPY ("?\w+"?\."?\w+"?) /);
      if (match) {
        table = match[1]!.replaceAll('"', '');
        counts[table] = 0;
      }
    } else if (to - from === 2 && dump[from] === 92 && dump[from + 1] === 46) {
      table = null; // the end marker \.
    } else counts[table]!++;
    from = to + 1;
  }
  return counts;
}

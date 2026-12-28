import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  countRows,
  decrypt,
  encrypt,
  pack,
  unpack,
  verifyManifest,
} from '../../scripts/lib/backup-format';
import { checkHosts } from '../../scripts/lib/supabase-target';

const pass = 'correct horse battery';
const info = {
  created_at: '2026-12-26T00:00:00.000Z',
  schema_version: '1',
  row_counts: {},
  missing_files: [],
};
const entries = () => ({
  'data.sql': Buffer.from('بيانات'),
  'files/a': randomBytes(5000),
});

describe('backup archive', () => {
  it('opens with the same passphrase and gives the same bytes', () => {
    const e = entries();
    const { archive, manifestSha256 } = pack(e, info, pass);
    const back = unpack(archive, pass);
    expect(back.manifestSha256).toBe(manifestSha256);
    for (const [name, bytes] of Object.entries(e))
      expect(Buffer.from(back.entries[name]!).equals(bytes)).toBe(true);
    expect(archive.includes(Buffer.from('بيانات'))).toBe(false);
  });

  it('refuses a wrong or short passphrase, a changed byte and another file', () => {
    const archive = encrypt(Buffer.from('secret'), pass);
    expect(() => decrypt(archive, 'wrong horse battery')).toThrow(/passphrase/);
    expect(() => encrypt(Buffer.from('x'), 'short')).toThrow(/16/);
    for (const at of [12, 30, archive.length - 1]) {
      const bad = Buffer.from(archive);
      bad[at]! ^= 1; // salt, iv, content
      expect(() => decrypt(bad, pass)).toThrow(/damaged/);
    }
    expect(() => decrypt(Buffer.alloc(100), pass)).toThrow(/not a Colorvision/);
  });

  it('refuses entries that differ from the manifest', () => {
    const e = entries();
    const { manifest } = unpack(pack(e, info, pass).archive, pass);
    expect(() => verifyManifest(manifest, e)).not.toThrow();
    expect(() =>
      verifyManifest(manifest, { ...e, 'files/a': randomBytes(5000) }),
    ).toThrow(/Damaged/);
    expect(() =>
      verifyManifest(manifest, { 'data.sql': e['data.sql'] }),
    ).toThrow(/Missing/);
    expect(() =>
      verifyManifest(manifest, { ...e, extra: Buffer.from('x') }),
    ).toThrow(/does not list/);
  });
});

it('counts the rows of each COPY block', () => {
  const dump = Buffer.from(
    'SET x;\nCOPY public.clients (id, name) FROM stdin;\n1\tأحمد\n2\tCOPY public.fake (a) FROM stdin;\n\\.\n\nCOPY auth.users (id) FROM stdin;\n\\.\n',
  );
  expect(countRows(dump)).toEqual({ 'public.clients': 2, 'auth.users': 0 });
});

it('refuses an address or a database of another project', () => {
  const api = 'https://abc.supabase.co';
  const host = 'abc.supabase.co';
  const pooler = (user: string) =>
    `postgresql://${user}:x@aws-0-eu.pooler.supabase.com:5432/postgres`;
  expect(() =>
    checkHosts(
      api,
      host,
      'postgresql://postgres:x@db.abc.supabase.co/postgres',
    ),
  ).not.toThrow();
  expect(() => checkHosts(api, host, pooler('postgres.abc'))).not.toThrow();
  expect(() => checkHosts(api, 'other.supabase.co')).toThrow(/expected host/);
  expect(() => checkHosts(api, host, pooler('postgres.other'))).toThrow(
    /expected project/,
  );
  expect(() =>
    checkHosts(api, host, 'postgresql://postgres:x@127.0.0.1:54322/postgres'),
  ).toThrow(/expected project/);
  expect(() =>
    checkHosts(
      'http://127.0.0.1:54321',
      '127.0.0.1',
      'postgresql://postgres:x@db.abc.supabase.co/postgres',
    ),
  ).toThrow(/expected project/);
});

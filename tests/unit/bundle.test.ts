import { execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

function localServiceKey(): string | null {
  try {
    const out = execSync('npx supabase status -o json', {
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 60000,
    }).toString();
    const j = JSON.parse(out.slice(out.indexOf('{')));
    return j.SERVICE_ROLE_KEY ?? j.SECRET_KEY ?? null;
  } catch {
    return null;
  }
}

describe('built bundle', () => {
  it('contains no service-role key or secret marker', () => {
    if (!existsSync('dist')) {
      console.warn('SKIPPED: dist/ is missing, run `npm run build` first');
      return;
    }
    // supabase-js itself contains the bare text 'sb_secret_' (it refuses such keys in browsers), so look for a real key shape.
    const markers = ['service_role', 'SERVICE_ROLE'];
    const key = localServiceKey();
    if (key) markers.push(key);
    else
      console.warn(
        'local service key unavailable: only marker strings were checked',
      );
    for (const f of files('dist').filter(
      (f) => !/\.(png|ico|woff2?)$/.test(f),
    )) {
      const text = readFileSync(f, 'utf8');
      expect(
        /sb_secret_[A-Za-z0-9_-]{16,}/.test(text),
        `secret key shape in ${f}`,
      ).toBe(false);
      for (const m of markers)
        expect(text.includes(m), `${m.slice(0, 12)} found in ${f}`).toBe(false);
    }
  }, 90000);
});

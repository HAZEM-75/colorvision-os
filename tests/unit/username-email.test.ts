import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { isValidUsername, usernameToEmail } from '../../src/lib/username-email';

test('the browser and Edge Function copies are byte-identical', () => {
  const browser = readFileSync('src/lib/username-email.ts');
  const edge = readFileSync('supabase/functions/_shared/username-email.ts');
  expect(browser.equals(edge)).toBe(true);
});

// Fixed values on purpose: a changed mapping would lock existing users out.
test.each([
  ['ahmed', 'ahmed@users.invalid'],
  ['  AHMED ', 'ahmed@users.invalid'],
  ['ali-2', 'ali-2@users.invalid'],
  ['ahmed.ali', 'ahmed_002e_ali@users.invalid'],
  ['ahmed_ali', 'ahmed_005f_ali@users.invalid'],
  ['محمد', '_0645062d0645062f_@users.invalid'],
  ['a@b', 'a_0040_b@users.invalid'],
  ['a😀', 'a_d83dde00_@users.invalid'],
])('maps %s', (username, email) => {
  expect(usernameToEmail(username)).toBe(email);
});

test('composed and decomposed Arabic give the same email', () => {
  expect(usernameToEmail('\u0623حمد')).toBe(usernameToEmail('\u0627\u0654حمد'));
});

test('a username that imitates an encoded one does not collide', () => {
  expect(usernameToEmail('_0645_')).not.toBe(usernameToEmail('م'));
});

test('username validation', () => {
  for (const ok of ['ahmed', 'محمد', 'ahmed.ali_2-x'])
    expect(isValidUsername(ok)).toBe(true);
  for (const bad of ['', 'a', 'a b', 'a\u200fb', 'a@b', 'x'.repeat(41)])
    expect(isValidUsername(bad)).toBe(false);
});

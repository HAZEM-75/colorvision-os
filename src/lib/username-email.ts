// Username to synthetic Supabase Auth email. Pure, no imports.
// Two identical copies exist: src/lib/ and supabase/functions/_shared/ (a unit test compares them).
// Changing the mapping locks existing users out: their Auth email is derived from it.

const DOMAIN = 'users.invalid';

export const normalizeUsername = (username: string): string =>
  username.normalize('NFC').trim().toLowerCase();

// Letters (any script), marks, digits, dot, underscore, hyphen. No spaces or invisible characters.
export const isValidUsername = (username: string): boolean =>
  /^[\p{L}\p{M}\p{N}._-]{2,40}$/u.test(normalizeUsername(username));

// Each run of characters outside a-z, 0-9 and "-" becomes _<4 hex digits per UTF-16 unit>_.
// "_" itself is encoded, so two different usernames never share an email.
export function usernameToEmail(username: string): string {
  const local = normalizeUsername(username).replace(
    /[^a-z0-9-]+/g,
    (run) =>
      `_${Array.from({ length: run.length }, (_, i) =>
        run.charCodeAt(i).toString(16).padStart(4, '0'),
      ).join('')}_`,
  );
  return `${local}@${DOMAIN}`;
}

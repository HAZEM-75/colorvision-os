// No look-alikes (0 O o 1 l I i).
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
const LENGTH = 16;

export function temporaryPassword(): string {
  const limit = 256 - (256 % ALPHABET.length); // reject the tail, otherwise early letters are likelier
  let out = '';
  while (out.length < LENGTH) {
    const [byte] = crypto.getRandomValues(new Uint8Array(1));
    if (byte < limit) out += ALPHABET[byte % ALPHABET.length];
  }
  return out;
}

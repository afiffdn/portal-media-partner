/**
 * Generates a cryptographically random strong password in the browser
 * for editable initial form defaults (never uses hardcoded credentials).
 */
export function generateStrongDefaultPassword(length = 14): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%&*';
  const all = upper + lower + digits + symbols;

  const pick = (charset: string, byte: number) => charset[byte % charset.length];
  const bytes = new Uint8Array(Math.max(length, 12));
  window.crypto.getRandomValues(bytes);

  const chars: string[] = [
    pick(upper, bytes[0]),
    pick(lower, bytes[1]),
    pick(digits, bytes[2]),
    pick(symbols, bytes[3]),
  ];

  for (let i = 4; i < bytes.length; i += 1) {
    chars.push(pick(all, bytes[i]));
  }

  // Fisher-Yates shuffle using crypto bytes
  const shuffleBytes = new Uint8Array(chars.length);
  window.crypto.getRandomValues(shuffleBytes);
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = shuffleBytes[i] % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join('');
}

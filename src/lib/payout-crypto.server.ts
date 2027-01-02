// Bank account numbers are stored scrambled with AES-GCM, using a key that lives only in Cloudflare (PAYOUT_ENCRYPTION_KEY).
// Anyone who sees the database alone sees only "enc:v1:..." text. Old plain values still read fine and are scrambled the next time they are saved.
const PREFIX = 'enc:v1:';
export class PayoutKeyError extends Error { constructor() { super('PAYOUT_KEY_MISSING'); } }

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (text: string) => Uint8Array.from(atob(text), c => c.charCodeAt(0));

async function key(secret = process.env['PAYOUT_ENCRYPTION_KEY']): Promise<CryptoKey> {
  if (!secret || secret.length < 24) throw new PayoutKeyError();
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new TextEncoder().encode('indrobe-payout-v1'), info: new TextEncoder().encode('account-number') }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export const isProtected = (stored: string) => stored.startsWith(PREFIX);

export async function protectAccountNumber(plain: string, secret?: string): Promise<string> {
  if (isProtected(plain)) return plain;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(secret), new TextEncoder().encode(plain)));
  return `${PREFIX}${b64(iv)}:${b64(cipher)}`;
}

export async function revealAccountNumber(stored: string, secret?: string): Promise<string> {
  if (!isProtected(stored)) return stored;
  const [iv, cipher] = stored.slice(PREFIX.length).split(':');
  if (!iv || !cipher) throw new Error('PAYOUT_DATA_INVALID');
  try {
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await key(secret), unb64(cipher)));
  } catch (error) {
    if (error instanceof PayoutKeyError) throw error;
    throw new Error('PAYOUT_DATA_INVALID');
  }
}

/** For screens: the readable number, or null when it cannot be read (key missing or changed). */
export async function tryRevealAccountNumber(stored: string | null): Promise<string | null> {
  if (!stored) return null;
  try { return await revealAccountNumber(stored); } catch { return null; }
}

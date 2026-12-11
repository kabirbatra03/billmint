import { verifyPassword as verifyScryptPassword } from 'better-auth/crypto';

// Workers Free allows 10 ms of CPU per request, which Better Auth's pure-JS
// scrypt exceeds. PBKDF2 runs natively through Web Crypto instead.
const ALGORITHM = 'pbkdf2-sha256';
const ITERATIONS = 10_000;
const encoder = new TextEncoder();

function toHex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex: string) {
  if (!/^(?:[0-9a-f]{2})+$/.test(hex)) return null;
  return Uint8Array.from(hex.match(/../g)!, (byte) => parseInt(byte, 16));
}

async function derive(password: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, key, 256,
  ));
}

export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `${ALGORITHM}$${ITERATIONS}$${toHex(salt)}$${toHex(await derive(password, salt, ITERATIONS))}`;
}

export async function verifyPassword({ hash, password }: { hash: string; password: string }) {
  const [algorithm, rounds, saltHex, keyHex, ...rest] = hash.split('$');
  if (algorithm !== ALGORITHM) return verifyScryptPassword({ hash, password });
  const iterations = Number(rounds);
  const salt = fromHex(saltHex ?? '');
  const expected = fromHex(keyHex ?? '');
  if (rest.length || !Number.isSafeInteger(iterations) || iterations < 1 || !salt || !expected) return false;
  const actual = await derive(password, salt, iterations);
  let difference = actual.length ^ expected.length;
  for (let index = 0; index < actual.length; index++) difference |= actual[index] ^ (expected[index] ?? 0);
  return difference === 0;
}

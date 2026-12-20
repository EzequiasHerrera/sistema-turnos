import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const options = { N: 2 ** 16, r: 8, p: 2, maxmem: 96 * 1024 * 1024 };
export const usernamePattern = /^[a-z0-9][a-z0-9_.-]{2,63}$/;

export async function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  const key = await derive(password, salt, 64, options);
  return salt + ':' + key.toString('hex');
}

export async function matchesPassword(password, stored) {
  const fallback = '0'.repeat(32) + ':' + '0'.repeat(128);
  const reference = stored || fallback;
  const candidate = await hashPassword(password, reference.split(':')[0]);
  return timingSafeEqual(Buffer.from(candidate), Buffer.from(reference)) && Boolean(stored);
}

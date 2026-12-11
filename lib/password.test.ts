import assert from 'node:assert/strict';
import test from 'node:test';
import { hashPassword as hashScryptPassword } from 'better-auth/crypto';
import { hashPassword, verifyPassword } from './password';

test('hashes with salted PBKDF2 and verifies only the matching password', async () => {
  const hash = await hashPassword('dukaan-secret-1');
  assert.match(hash, /^pbkdf2-sha256\$10000\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
  assert.notEqual(hash, await hashPassword('dukaan-secret-1'));
  assert.equal(await verifyPassword({ hash, password: 'dukaan-secret-1' }), true);
  assert.equal(await verifyPassword({ hash, password: 'dukaan-secret-2' }), false);
  assert.equal(await verifyPassword({ hash: `${hash}$extra`, password: 'dukaan-secret-1' }), false);
  assert.equal(await verifyPassword({ hash: hash.replace(/\$[0-9a-f]{64}$/, '$zz'), password: 'dukaan-secret-1' }), false);
});

test('still accepts passwords saved with Better Auth scrypt', async () => {
  const hash = await hashScryptPassword('older-shop-password');
  assert.equal(await verifyPassword({ hash, password: 'older-shop-password' }), true);
  assert.equal(await verifyPassword({ hash, password: 'wrong-password' }), false);
});

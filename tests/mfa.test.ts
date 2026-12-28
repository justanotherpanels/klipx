import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createRecoveryCodes,
  createTotpSecret,
  createTotpUri,
  hashRecoveryCode,
  isRecoveryCodeFormat,
  verifyTotp,
} from '../src/lib/mfa.ts';

test('TOTP verifier accepts the RFC 6238 SHA-1 test vector and rejects invalid codes', () => {
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  assert.equal(verifyTotp(secret, '287082', 59_000), true);
  assert.equal(verifyTotp(secret, '287083', 59_000), false);
  assert.equal(verifyTotp(secret, '287082x', 59_000), false);
});

test('TOTP setup secret and provisioning URI are valid and encode account details', () => {
  const secret = createTotpSecret();
  assert.match(secret, /^[A-Z2-7]{32}$/);
  const uri = createTotpUri(secret, 'admin@example.test');
  assert.match(uri, /^otpauth:\/\/totp\/KlipX%3Aadmin%40example\.test\?/);
  assert.ok(uri.includes(`secret=${secret}`));
});

test('recovery codes are random-format, hashable, and only hashes are intended for storage', () => {
  const codes = createRecoveryCodes();
  assert.equal(codes.length, 10);
  assert.equal(new Set(codes).size, codes.length);
  for (const code of codes) {
    assert.equal(isRecoveryCodeFormat(code), true);
    assert.match(hashRecoveryCode(code), /^[a-f0-9]{64}$/);
    assert.equal(hashRecoveryCode(code), hashRecoveryCode(code.replaceAll('-', '').toLowerCase()));
  }
  assert.equal(isRecoveryCodeFormat('not-a-recovery-code'), false);
});

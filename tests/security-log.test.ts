import assert from 'node:assert/strict';
import test from 'node:test';
import { logAppError, logSecurityEvent } from '../src/lib/security-log.ts';

test('security logger emits only allowlisted fields', () => {
  const originalInfo = console.info;
  const records: string[] = [];
  console.info = (value?: unknown) => records.push(String(value));
  try {
    logSecurityEvent('auth.login.success', {
      route: '/auth/login?email=private@example.test',
      actorId: 12,
      status: 303,
      reason: 'valid',
      ...({
        email: 'private@example.test',
        password: 'never-log-this',
        token: 'secret-token',
      } as object),
    } as Parameters<typeof logSecurityEvent>[1]);
  } finally {
    console.info = originalInfo;
  }
  assert.equal(records.length, 1);
  assert.match(records[0]!, /"event":"auth\.login\.success"/);
  assert.match(records[0]!, /"route":"\/auth\/login"/);
  assert.doesNotMatch(records[0]!, /private@example\.test|never-log-this|secret-token/);
});

test('application error logger omits raw error messages', () => {
  const originalError = console.error;
  const records: string[] = [];
  console.error = (value?: unknown) => records.push(String(value));
  try {
    logAppError('db.failure', new Error('password=never-log-this'));
  } finally {
    console.error = originalError;
  }
  assert.equal(records.length, 1);
  assert.match(records[0]!, /"errorType":"Error"/);
  assert.doesNotMatch(records[0]!, /never-log-this/);
});

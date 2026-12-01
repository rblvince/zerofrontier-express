import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loginTarget } from '../middlewares/rateLimits.js';
import { parseLogin } from '../lib/validate.js';
import ApiError from '../lib/ApiError.js';

test('the per-nickname limit counts a nickname however it is typed', () => {
  assert.equal(loginTarget({ body: { nickname: ' Anna ' } }), loginTarget({ body: { nickname: 'anna' } }));
  assert.notEqual(loginTarget({ body: { nickname: 'anna' } }), loginTarget({ body: { nickname: 'bruno' } }));
});

test('the per-nickname limit survives a body without a nickname', () => {
  assert.equal(loginTarget({}), 'nickname:');
  assert.equal(loginTarget({ body: { nickname: { contains: 'a' } } }), 'nickname:');
});

test('a login password that is not text is a bad request', () => {
  assert.throws(() => parseLogin({ nickname: 'anna', password: 12345678 }), (err) => err instanceof ApiError && err.status === 400);
  assert.throws(() => parseLogin({ nickname: ['anna'], password: 'keeper-of-the-light' }), (err) => err.status === 400);
});

test('an overlong login password gets the same answer as a wrong one, before any hashing', () => {
  assert.throws(
    () => parseLogin({ nickname: 'anna', password: 'x'.repeat(257) }),
    (err) => err instanceof ApiError && err.status === 401 && err.code === 'INVALID_LOGIN',
  );
  assert.equal(parseLogin({ nickname: 'Anna', password: 'x'.repeat(256) }).nicknameKey, 'anna');
});

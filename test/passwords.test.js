import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, checkPassword } from '../lib/passwords.js';
import { parsePassword } from '../lib/validate.js';
import ApiError from '../lib/ApiError.js';

const isInvalidPassword = (err) => err instanceof ApiError && err.status === 400 && err.code === 'INVALID_PASSWORD';

test('hashPassword keeps a bcrypt hash, never the password', async () => {
  const hash = await hashPassword('lighthouse-keeper');
  assert.match(hash, /^\$2[aby]\$\d{2}\$/);
  assert.ok(!hash.includes('lighthouse-keeper'));
});

test('checkPassword accepts the right password and refuses a wrong one', async () => {
  const hash = await hashPassword('lighthouse-keeper');
  assert.equal(await checkPassword('lighthouse-keeper', hash), true);
  assert.equal(await checkPassword('lighthouse-keeper!', hash), false);
});

test('checkPassword without a hash still does the work, then refuses', async () => {
  assert.equal(await checkPassword('lighthouse-keeper', null), false);
});

test('parsePassword keeps the password as typed, spaces included', () => {
  assert.equal(parsePassword(' eight ch '), ' eight ch ');
});

test('parsePassword refuses short, missing and over-long passwords', () => {
  assert.throws(() => parsePassword('seven77'), isInvalidPassword);
  assert.throws(() => parsePassword(undefined), isInvalidPassword);
  assert.throws(() => parsePassword(12345678), isInvalidPassword);
  assert.throws(() => parsePassword('a'.repeat(73)), isInvalidPassword);
  // bcrypt reads 72 bytes: accented letters take two, so the limit counts bytes.
  assert.throws(() => parsePassword('é'.repeat(37)), isInvalidPassword);
  assert.equal(parsePassword('a'.repeat(72)).length, 72);
});

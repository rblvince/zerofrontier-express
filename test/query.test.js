import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseId, parsePage } from '../lib/query.js';
import ApiError from '../lib/ApiError.js';

const isApiError = (status, code) => (err) => err instanceof ApiError && err.status === status && err.code === code;

test('parseId accepts positive integers', () => {
  assert.equal(parseId('7'), 7);
});

test('parseId rejects anything else with 400 INVALID_ID', () => {
  for (const raw of ['abc', '0', '-3', '1.5', '', '7abc']) {
    assert.throws(() => parseId(raw), isApiError(400, 'INVALID_ID'), raw);
  }
});

test('parsePage defaults to page 1 of 20', () => {
  assert.deepEqual(parsePage({}), { page: 1, limit: 20, skip: 0 });
});

test('parsePage computes skip and caps the limit at 50', () => {
  assert.deepEqual(parsePage({ page: '3', limit: '10' }), { page: 3, limit: 10, skip: 20 });
  assert.equal(parsePage({ limit: '500' }).limit, 50);
});

test('parsePage rejects non-positive or non-numeric values with 400 INVALID_PAGE', () => {
  for (const query of [{ page: '0' }, { page: 'x' }, { limit: '-1' }, { limit: '2.5' }]) {
    assert.throws(() => parsePage(query), isApiError(400, 'INVALID_PAGE'), JSON.stringify(query));
  }
});

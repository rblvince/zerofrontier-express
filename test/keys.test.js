import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createKey, hashKey } from '../lib/keys.js';

test('createKey returns a long random url-safe key', () => {
  const a = createKey();
  const b = createKey();
  assert.match(a, /^[A-Za-z0-9_-]{32,}$/);
  assert.notEqual(a, b);
});

test('hashKey is a stable sha256 hex digest that never equals the key', () => {
  const key = createKey();
  assert.equal(hashKey(key), hashKey(key));
  assert.match(hashKey(key), /^[a-f0-9]{64}$/);
  assert.notEqual(hashKey(key), key);
});

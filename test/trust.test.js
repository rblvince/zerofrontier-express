import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canTake, maxActive } from '../lib/trust.js';

test('what each trust level can take (SPEC §2)', () => {
  const table = [0, 1, 2, 3].map((level) => ['S', 'M', 'L'].filter((size) => canTake(level, size)));
  assert.deepEqual(table, [['S'], ['S', 'M'], ['S', 'M', 'L'], ['S', 'M', 'L']]);
});

test('how many active missions each level may hold', () => {
  assert.deepEqual([0, 1, 2, 3].map(maxActive), [1, 2, 2, 3]);
});

test('an unknown level gets the newcomer limits', () => {
  assert.equal(canTake(99, 'M'), false);
  assert.equal(maxActive(-1), 1);
});

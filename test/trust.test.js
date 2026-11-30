import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canTake, maxActive, levelAfterApprovals } from '../lib/trust.js';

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

test('approvals raise the level: 1 → member, 3 → trusted, founders stay founders', () => {
  assert.deepEqual([0, 1, 2, 3, 5].map((n) => levelAfterApprovals(0, n)), [0, 1, 1, 2, 2]);
  assert.equal(levelAfterApprovals(3, 1), 3);
  assert.equal(levelAfterApprovals(2, 1), 2);
});

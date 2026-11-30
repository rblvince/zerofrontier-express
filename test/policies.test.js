import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canReview } from '../lib/policies.js';

const DAY = 24 * 60 * 60 * 1000;
const now = new Date('2026-12-10T12:00:00Z');
const daysAgo = (n) => new Date(now.getTime() - n * DAY);

const CAPTAIN = 1;
const TAKER = 2;
const OTHER = 3;

const me = (id, extra = {}) => ({ id, trustLevel: 0, isCurator: false, ...extra });
const review = (who, { approvedHere = 0, submittedAt = daysAgo(1), volunteerId = TAKER } = {}) => canReview({
  me: who, mission: { volunteerId, submittedAt }, captainId: CAPTAIN, approvedHere, now,
});

test('nobody reviews their own mission, not even the curator', () => {
  assert.equal(review(me(TAKER, { isCurator: true, trustLevel: 3 })), false);
  assert.equal(review(me(CAPTAIN), { volunteerId: CAPTAIN }), false);
});

test('the captain reviews the missions of others', () => {
  assert.equal(review(me(CAPTAIN)), true);
});

test('a volunteer trusted here reviews after 7 days, or at once when the taker is the captain', () => {
  const trusted = me(OTHER, { trustLevel: 2 });
  assert.equal(review(trusted, { approvedHere: 1, submittedAt: daysAgo(3) }), false);
  assert.equal(review(trusted, { approvedHere: 1, submittedAt: daysAgo(8) }), true);
  assert.equal(review(trusted, { approvedHere: 1, volunteerId: CAPTAIN }), true);
});

test('trusted means level 2 and an approved mission in this project', () => {
  assert.equal(review(me(OTHER, { trustLevel: 2 }), { submittedAt: daysAgo(8) }), false);
  assert.equal(review(me(OTHER, { trustLevel: 1 }), { approvedHere: 4, submittedAt: daysAgo(8) }), false);
});

test('the curator is the last fallback', () => {
  assert.equal(review(me(OTHER, { isCurator: true })), true);
  assert.equal(review(me(OTHER)), false);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  publicStatus, openMissionWhere, countByStatus, groupCredits, oldestWaiting,
} from '../lib/missionView.js';

const NOW = new Date('2026-12-01T12:00:00Z');
const PAST = new Date('2026-11-30T12:00:00Z');
const FUTURE = new Date('2026-12-02T12:00:00Z');

test('a taken mission past its due date is shown as open', () => {
  assert.equal(publicStatus({ status: 'TAKEN', dueAt: PAST }, NOW), 'OPEN');
});

test('a taken mission still in time stays taken', () => {
  assert.equal(publicStatus({ status: 'TAKEN', dueAt: FUTURE }, NOW), 'TAKEN');
});

test('other statuses are shown as they are, even when overdue', () => {
  for (const status of ['DRAFT', 'OPEN', 'IN_REVIEW', 'DONE']) {
    assert.equal(publicStatus({ status, dueAt: PAST }, NOW), status);
  }
});

test('the open-mission filter also matches overdue taken missions', () => {
  assert.deepEqual(openMissionWhere(NOW), {
    OR: [{ status: 'OPEN' }, { status: 'TAKEN', dueAt: { lt: NOW } }],
  });
});

test('counts by public status leave drafts out and count overdue as open', () => {
  const missions = [
    { status: 'DRAFT', dueAt: null },
    { status: 'OPEN', dueAt: null },
    { status: 'TAKEN', dueAt: PAST },
    { status: 'TAKEN', dueAt: FUTURE },
    { status: 'IN_REVIEW', dueAt: PAST },
    { status: 'DONE', dueAt: PAST },
  ];
  assert.deepEqual(countByStatus(missions, NOW), { OPEN: 2, TAKEN: 1, IN_REVIEW: 1, DONE: 1 });
});

test('credits group nicknames by role, once each, in a stable order', () => {
  const done = [
    { role: 'code', volunteer: { nickname: 'tomas' } },
    { role: 'art', volunteer: { nickname: 'mara' } },
    { role: 'code', volunteer: { nickname: 'ines' } },
    { role: 'code', volunteer: { nickname: 'tomas' } },
  ];
  assert.deepEqual(groupCredits(done), { art: ['mara'], code: ['ines', 'tomas'] });
});

test('oldest waiting review is the earliest submission among missions in review', () => {
  const missions = [
    { status: 'IN_REVIEW', submittedAt: FUTURE },
    { status: 'IN_REVIEW', submittedAt: PAST },
    { status: 'DONE', submittedAt: new Date('2026-01-01T00:00:00Z') },
  ];
  assert.equal(oldestWaiting(missions), PAST);
  assert.equal(oldestWaiting([{ status: 'OPEN', submittedAt: null }]), null);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseNickname, parseMission, parseProposal, hasEnoughSmall,
  isInsideHome, parseDelivery, parseReview, parseProjectEdit, parseModeration,
} from '../lib/validate.js';
import ApiError from '../lib/ApiError.js';

const isApiError = (status, code) => (err) => err instanceof ApiError && err.status === status && err.code === code;

const mission = (size = 'S') => ({ title: ' Legend ', brief: ' Twelve symbols. ', role: 'art', size });

const proposal = (overrides = {}) => ({
  title: '  Tide Tables  ',
  pitch: 'Tide tables for an imaginary coast.',
  description: 'A shared almanac.',
  license: 'CC_BY_4',
  homeUrl: 'https://example.org/tide-tables',
  categoryId: 1,
  missions: [mission(), mission(), mission('M')],
  ...overrides,
});

test('parseNickname trims and returns the nickname with its lowercase key', () => {
  assert.deepEqual(parseNickname('  Anna_K-2 '), { nickname: 'Anna_K-2', nicknameKey: 'anna_k-2' });
});

test('parseNickname rejects wrong length or characters with 400 INVALID_NICKNAME', () => {
  for (const raw of [undefined, 42, 'a', 'x'.repeat(25), 'anna k', 'anna!', 'ànna']) {
    assert.throws(() => parseNickname(raw), isApiError(400, 'INVALID_NICKNAME'), String(raw));
  }
});

test('parseMission trims strings and keeps only the four mission fields', () => {
  const parsed = parseMission({ ...mission(), status: 'DONE', volunteerId: 9 });
  assert.deepEqual(parsed, { title: 'Legend', brief: 'Twelve symbols.', role: 'art', size: 'S' });
});

test('parseMission rejects blank strings, unknown roles and sizes', () => {
  for (const bad of [{ title: '   ' }, { brief: '' }, { role: 'hacking' }, { size: 'XL' }]) {
    assert.throws(() => parseMission({ ...mission(), ...bad }), isApiError(400, 'INVALID_FIELD'), JSON.stringify(bad));
  }
});

test('hasEnoughSmall wants at least half of the missions S', () => {
  assert.equal(hasEnoughSmall(['S', 'M']), true);
  assert.equal(hasEnoughSmall(['S', 'M', 'L']), false);
});

test('parseProposal picks fields one by one and ignores protected ones', () => {
  const { project, missions } = parseProposal(proposal({
    isPublished: true, captainId: 1, isPinned: true, demoVerified: true, isCurator: true,
  }));
  assert.equal(project.title, 'Tide Tables');
  assert.equal(project.language, 'en');
  assert.equal(project.handlesPersonalData, false);
  for (const field of ['isPublished', 'captainId', 'isPinned', 'demoVerified', 'isCurator']) {
    assert.ok(!(field in project), field);
  }
  assert.equal(missions.length, 3);
});

test('parseProposal enforces pitch length, fixed lists and https urls', () => {
  const bad = [
    { pitch: 'x'.repeat(161) },
    { language: 'klingon' },
    { license: 'GPL' },
    { homeUrl: 'http://example.org' },
    { communityUrl: 'javascript:alert(1)' },
    { categoryId: 'one' },
    { missions: 'none' },
  ];
  for (const overrides of bad) {
    assert.throws(() => parseProposal(proposal(overrides)), isApiError(400, 'INVALID_FIELD'), JSON.stringify(overrides));
  }
});

test('parseProposal wants at least 3 missions, half of them S', () => {
  const tooFew = proposal({ missions: [mission(), mission()] });
  const tooBig = proposal({ missions: [mission(), mission('M'), mission('L')] });
  for (const body of [tooFew, tooBig]) {
    assert.throws(() => parseProposal(body), isApiError(400, 'TOO_FEW_SMALL'));
  }
});

test('parseProposal wants a data policy when the project handles personal data', () => {
  assert.throws(
    () => parseProposal(proposal({ handlesPersonalData: true })),
    isApiError(400, 'DATA_POLICY_REQUIRED'),
  );
  const { project } = parseProposal(proposal({ handlesPersonalData: true, dataPolicy: ' Nicknames only. ' }));
  assert.equal(project.dataPolicy, 'Nicknames only.');
});

const HOME = 'https://github.com/zero-frontier/tide-tables';
const delivery = (overrides = {}) => ({
  deliveryUrl: `${HOME}/pull/4`, toolsUsed: ' Aseprite, Claude ', original: true, ...overrides,
});

test('isInsideHome accepts the home and paths under it, not look-alikes', () => {
  assert.equal(isInsideHome(HOME, HOME), true);
  assert.equal(isInsideHome(`${HOME}/pull/4`, HOME), true);
  assert.equal(isInsideHome(`${HOME}/pull/4`, `${HOME}/`), true);
  assert.equal(isInsideHome(`${HOME}-fork/pull/4`, HOME), false);
  assert.equal(isInsideHome('https://evil.example/zero-frontier/tide-tables', HOME), false);
});

test('parseDelivery keeps the link and the trimmed tools', () => {
  assert.deepEqual(parseDelivery(delivery(), HOME), { deliveryUrl: `${HOME}/pull/4`, toolsUsed: 'Aseprite, Claude' });
});

test('parseDelivery: outside the home, no tools, originality not ticked', () => {
  assert.throws(() => parseDelivery(delivery({ deliveryUrl: 'https://example.org/x' }), HOME), isApiError(400, 'OUTSIDE_HOME'));
  assert.throws(() => parseDelivery(delivery({ deliveryUrl: 'http://github.com/x' }), HOME), isApiError(400, 'INVALID_FIELD'));
  assert.throws(() => parseDelivery(delivery({ toolsUsed: 'x'.repeat(201) }), HOME), isApiError(400, 'INVALID_FIELD'));
  assert.throws(() => parseDelivery(delivery({ original: 'yes' }), HOME), isApiError(400, 'ORIGINALITY_REQUIRED'));
});

test('parseReview: approve with an optional note, reopen only with one', () => {
  assert.deepEqual(parseReview({ decision: 'approve' }), { decision: 'approve', note: null });
  assert.deepEqual(parseReview({ decision: 'reopen', note: ' Legend missing. ' }), { decision: 'reopen', note: 'Legend missing.' });
  assert.throws(() => parseReview({ decision: 'reopen', note: '  ' }), isApiError(400, 'NOTE_REQUIRED'));
  assert.throws(() => parseReview({ decision: 'merge' }), isApiError(400, 'INVALID_FIELD'));
  assert.throws(() => parseReview({ decision: 'approve', note: 'x'.repeat(281) }), isApiError(400, 'INVALID_FIELD'));
});

const current = { handlesPersonalData: false, dataPolicy: null, demoUrl: null };

test('parseProjectEdit returns only the fields that were sent, validated', () => {
  assert.deepEqual(parseProjectEdit({ pitch: ' Shorter. ', isPublished: true, captainId: 9 }, current), { pitch: 'Shorter.' });
  assert.deepEqual(parseProjectEdit({ communityUrl: null }, current), { communityUrl: null });
  assert.throws(() => parseProjectEdit({ title: '  ' }, current), isApiError(400, 'INVALID_FIELD'));
  assert.throws(() => parseProjectEdit({ license: 'GPL' }, current), isApiError(400, 'INVALID_FIELD'));
});

test('parseProjectEdit checks personal data against the merged project', () => {
  assert.throws(() => parseProjectEdit({ handlesPersonalData: true }, current), isApiError(400, 'DATA_POLICY_REQUIRED'));
  const withPolicy = { ...current, handlesPersonalData: true, dataPolicy: 'Nicknames only.' };
  assert.throws(() => parseProjectEdit({ dataPolicy: '' }, withPolicy), isApiError(400, 'DATA_POLICY_REQUIRED'));
  assert.deepEqual(parseProjectEdit({ handlesPersonalData: false }, withPolicy), { handlesPersonalData: false, dataPolicy: null });
});

test('a new demo url needs a new verification', () => {
  const edit = parseProjectEdit({ demoUrl: 'https://example.org/demo-2' }, { ...current, demoUrl: 'https://example.org/demo' });
  assert.deepEqual(edit, { demoUrl: 'https://example.org/demo-2', demoVerified: false });
});

test('parseModeration accepts only booleans, and only the three flags', () => {
  assert.deepEqual(parseModeration({ isPublished: true, isPinned: false, title: 'x' }), { isPublished: true, isPinned: false });
  assert.throws(() => parseModeration({ isPublished: 'yes' }), isApiError(400, 'INVALID_FIELD'));
  assert.throws(() => parseModeration({}), isApiError(400, 'INVALID_FIELD'));
});

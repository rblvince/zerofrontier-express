import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseNickname, parseMission, parseProposal, hasEnoughSmall,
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

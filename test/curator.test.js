// f8 on real data: the captain edits, the curator moderates and hands over, everyone has /me.
// Needs the Season 1 categories: run `pnpm prisma db seed` first.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import prisma from '../lib/prismaClient.js';
import {
  startServer, request, createVolunteer, createProject, cleanup,
} from './helpers.js';

let server;
let call;
let captain;
let curator;
let newcomer;
let heir;
let project;
let other;
let pinnedBefore;

before(async () => {
  let baseUrl;
  ({ server, baseUrl } = await startServer());
  call = request(baseUrl);
  captain = await createVolunteer('captain', 2);
  curator = await createVolunteer('curator', 0, { isCurator: true });
  newcomer = await createVolunteer('newcomer', 0);
  heir = await createVolunteer('heir', 2);
  project = await createProject(captain, 'atlas', {
    isPublished: false,
    missions: [{ volunteer: newcomer, status: 'DONE' }, { volunteer: newcomer, status: 'IN_REVIEW' }, {}],
  });
  other = await createProject(captain, 'other', { missions: [{}, {}, {}] });
  // Pinning one project unpins the others: remember Season 1's pin to put it back.
  pinnedBefore = await prisma.project.findMany({ where: { isPinned: true }, select: { id: true } });
});

after(async () => {
  await prisma.project.updateMany({ where: { id: { in: pinnedBefore.map((p) => p.id) } }, data: { isPinned: true } });
  await cleanup();
  await prisma.$disconnect();
  server.close();
});

const edit = (who, body, id = project.id) => call('PUT', `/projects/${id}`, { key: who.key, body });
const moderate = (who, body) => call('PATCH', `/projects/${project.id}/moderate`, { key: who.key, body });

test('only the captain edits, and only the fields sent change', async () => {
  assert.equal((await edit(newcomer, { pitch: 'Mine now.' })).body.code, 'NOT_ALLOWED');
  const res = await edit(captain, { pitch: '  A sharper pitch.  ', isPublished: true, captainId: newcomer.id });
  assert.equal(res.status, 200);
  assert.equal(res.body.pitch, 'A sharper pitch.');
  assert.equal(res.body.description, 'Made by the test suite.');
  assert.equal(res.body.isPublished, false);
  assert.equal(res.body.captain.id, captain.id);
});

test('the licence is locked after the first DONE mission; title stays unique', async () => {
  const locked = await edit(captain, { license: 'CC_BY_4' });
  assert.equal(locked.status, 409);
  assert.equal(locked.body.code, 'LICENSE_LOCKED');
  assert.equal((await edit(captain, { license: 'MIT' })).status, 200);
  assert.equal((await edit(captain, { license: 'CC_BY_4' }, other.id)).status, 200);
  assert.equal((await edit(captain, { title: other.title })).body.code, 'TITLE_TAKEN');
});

test('moderation is for the curator only', async () => {
  const hidden = await moderate(curator, { isPinned: true });
  assert.equal(hidden.status, 400);
  assert.equal(hidden.body.code, 'NOT_PUBLISHED');
  const byCaptain = await moderate(captain, { isPublished: true });
  assert.equal(byCaptain.status, 403);
  assert.equal(byCaptain.body.code, 'NOT_ALLOWED');
  const published = await moderate(curator, { isPublished: true });
  assert.equal(published.status, 200);
  assert.equal(published.body.isPublished, true);
});

test('pinning a project unpins every other one', async () => {
  await prisma.project.update({ where: { id: other.id }, data: { isPinned: true } });
  assert.equal((await moderate(curator, { isPinned: true })).body.isPinned, true);
  const pinned = await prisma.project.findMany({ where: { isPinned: true }, select: { id: true } });
  assert.deepEqual(pinned, [{ id: project.id }]);
});

test('a demo can be verified only when there is one', async () => {
  assert.equal((await moderate(curator, { demoVerified: true })).body.code, 'DEMO_REQUIRED');
  await edit(captain, { demoUrl: 'https://example.org/atlas-demo' });
  assert.equal((await moderate(curator, { demoVerified: true })).body.demoVerified, true);
});

test('the curator hands a project to a trusted volunteer', async () => {
  const path = `/projects/${project.id}/captain`;
  assert.equal((await call('PATCH', path, { key: captain.key, body: { volunteerId: heir.id } })).body.code, 'NOT_ALLOWED');
  assert.equal((await call('PATCH', path, { key: curator.key, body: { volunteerId: newcomer.id } })).body.code, 'NOT_TRUSTED');
  assert.equal((await call('PATCH', path, { key: curator.key, body: { volunteerId: 999999 } })).body.code, 'INVALID_VOLUNTEER');
  const handed = await call('PATCH', path, { key: curator.key, body: { volunteerId: heir.id } });
  assert.equal(handed.status, 200);
  assert.equal(handed.body.captain.nickname, heir.nickname);
});

test('GET /me: my level, my missions, my projects, my review queue', async () => {
  assert.equal((await call('GET', '/me')).status, 401);
  const mine = await call('GET', '/me', { key: newcomer.key });
  assert.equal(mine.body.volunteer.nickname, newcomer.nickname);
  assert.equal(mine.body.volunteer.approved, 1);
  assert.deepEqual(mine.body.missions.map((m) => m.status).sort(), ['DONE', 'IN_REVIEW']);
  assert.equal(mine.body.missions[0].project.title, project.title);

  const heirs = await call('GET', '/me', { key: heir.key });
  assert.deepEqual(heirs.body.projects.map((p) => p.id), [project.id]);
  assert.deepEqual(heirs.body.reviewQueue.map((m) => m.id), [project.missions[1].id]);
  assert.deepEqual((await call('GET', '/me', { key: captain.key })).body.reviewQueue, []);
});

test('rotating the key retires the old one', async () => {
  const rotated = await call('POST', '/me/rotate-key', { key: newcomer.key });
  assert.equal(rotated.status, 200);
  assert.notEqual(rotated.body.key, newcomer.key);
  assert.equal((await call('GET', '/me', { key: newcomer.key })).body.code, 'INVALID_KEY');
  assert.equal((await call('GET', '/me', { key: rotated.body.key })).status, 200);
});

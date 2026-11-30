// The f7 loop on real data: propose → add a draft → open → take.
// Needs the Season 1 categories: run `pnpm prisma db seed` first.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import prisma from '../lib/prismaClient.js';
import { RUN, startServer, request, createVolunteer, cleanup } from './helpers.js';

let server;
let call;
let captain;
let newcomer;
let member;
let project;

const HOUR = 60 * 60 * 1000;
const mission = (title, size = 'S') => ({ title, brief: 'Done when it is in the repo.', role: 'code', size });

before(async () => {
  let baseUrl;
  ({ server, baseUrl } = await startServer());
  call = request(baseUrl);
  captain = await createVolunteer('captain', 2);
  newcomer = await createVolunteer('newcomer', 0);
  member = await createVolunteer('member', 1);
});

after(async () => {
  await cleanup();
  await prisma.$disconnect();
  server.close();
});

const missionsOf = (id) => prisma.mission.findMany({ where: { projectId: id }, orderBy: { id: 'asc' } });

test('writes without a key are 401, with a wrong key 403', async () => {
  assert.equal((await call('POST', '/projects', { body: {} })).body.code, 'KEY_REQUIRED');
  const wrong = await call('POST', '/projects', { body: {}, key: 'not-a-key' });
  assert.equal(wrong.status, 403);
  assert.equal(wrong.body.code, 'INVALID_KEY');
});

test('POST /projects creates an unpublished project with draft missions; the caller is captain', async () => {
  const category = await prisma.category.findFirst({ where: { name: 'Tools' } });
  const { status, body } = await call('POST', '/projects', {
    key: captain.key,
    body: {
      title: `${RUN} Tide Tables`,
      pitch: 'Tide tables for the Atlas coast.',
      description: 'A shared almanac of imaginary tides.',
      license: 'MIT',
      homeUrl: 'https://example.org/zero-frontier/tide-tables',
      categoryId: category.id,
      isPublished: true,
      captainId: newcomer.id,
      missions: [mission('Tide format'), mission('Moon phases'), mission('Tide chart', 'M')],
    },
  });
  assert.equal(status, 201);
  assert.equal(body.isPublished, false);
  assert.equal(body.captain.nickname, captain.nickname);
  assert.deepEqual(body.missions.map((m) => m.status), ['DRAFT', 'DRAFT', 'DRAFT']);
  project = body;
});

test('a duplicate title is 409, an unknown category 400', async () => {
  const base = { pitch: 'p', description: 'd', license: 'MIT', homeUrl: 'https://example.org/x',
    missions: [mission('a'), mission('b'), mission('c')] };
  const dup = await call('POST', '/projects', { key: captain.key, body: { ...base, title: project.title, categoryId: project.category.id } });
  assert.equal(dup.body.code, 'TITLE_TAKEN');
  const cat = await call('POST', '/projects', { key: captain.key, body: { ...base, title: `${RUN} other`, categoryId: 999999 } });
  assert.equal(cat.status, 400);
  assert.equal(cat.body.code, 'INVALID_CATEGORY');
});

test('only the captain adds missions, and never below half S', async () => {
  const path = `/projects/${project.id}/missions`;
  const stranger = await call('POST', path, { key: newcomer.key, body: mission('Sneaky') });
  assert.equal(stranger.status, 403);
  assert.equal(stranger.body.code, 'NOT_ALLOWED');

  const added = await call('POST', path, { key: captain.key, body: mission('Harbour list') });
  assert.equal(added.status, 201);
  assert.equal(added.body.status, 'DRAFT');

  // 3 S + 1 M now: exactly half S is still fine, one more big mission is not.
  for (const [title, size] of [['Big one', 'M'], ['Bigger one', 'L']]) {
    assert.equal((await call('POST', path, { key: captain.key, body: mission(title, size) })).status, 201);
  }
  const tooBig = await call('POST', path, { key: captain.key, body: mission('Too big', 'L') });
  assert.equal(tooBig.body.code, 'TOO_FEW_SMALL');
});

test('the captain sees drafts on the board, everyone else does not', async () => {
  await prisma.project.update({ where: { id: project.id }, data: { isPublished: true } }); // curator, f8
  const publicBoard = await call('GET', `/projects/${project.id}/missions`);
  assert.equal(publicBoard.body.length, 0);
  const captainBoard = await call('GET', `/projects/${project.id}/missions`, { key: captain.key });
  assert.equal(captainBoard.body.length, 6);
});

test('PATCH /missions/:id/open: captain only, drafts only', async () => {
  const [first] = await missionsOf(project.id);
  const stranger = await call('PATCH', `/missions/${first.id}/open`, { key: newcomer.key });
  assert.equal(stranger.body.code, 'NOT_ALLOWED');
  const opened = await call('PATCH', `/missions/${first.id}/open`, { key: captain.key });
  assert.equal(opened.status, 200);
  assert.equal(opened.body.status, 'OPEN');
  const again = await call('PATCH', `/missions/${first.id}/open`, { key: captain.key });
  assert.equal(again.status, 409);
  assert.equal(again.body.code, 'NOT_DRAFT');
  assert.equal((await call('PATCH', '/missions/999999/open', { key: captain.key })).body.code, 'MISSION_NOT_FOUND');
});

test('take needs the licence accepted and a size within the trust level', async () => {
  const all = await missionsOf(project.id);
  await prisma.mission.updateMany({ where: { projectId: project.id }, data: { status: 'OPEN' } });
  const small = all.find((m) => m.size === 'S');
  const medium = all.find((m) => m.size === 'M');

  const noLicense = await call('PATCH', `/missions/${small.id}/take`, { key: newcomer.key, body: {} });
  assert.equal(noLicense.body.code, 'LICENSE_NOT_ACCEPTED');
  const locked = await call('PATCH', `/missions/${medium.id}/take`, { key: newcomer.key, body: { acceptLicense: true } });
  assert.equal(locked.status, 403);
  assert.equal(locked.body.code, 'SIZE_LOCKED');
});

test('a newcomer takes one S mission, due in 48 hours, and no second one', async () => {
  const [first, second] = (await missionsOf(project.id)).filter((m) => m.size === 'S');
  const before = Date.now();
  const taken = await call('PATCH', `/missions/${first.id}/take`, { key: newcomer.key, body: { acceptLicense: true } });
  assert.equal(taken.status, 200);
  assert.equal(taken.body.status, 'TAKEN');
  assert.equal(taken.body.volunteer, newcomer.nickname);
  const hours = (new Date(taken.body.dueAt) - before) / HOUR;
  assert.ok(hours > 47.9 && hours < 48.1, String(hours));

  const another = await call('PATCH', `/missions/${second.id}/take`, { key: newcomer.key, body: { acceptLicense: true } });
  assert.equal(another.status, 409);
  assert.equal(another.body.code, 'TOO_MANY_ACTIVE');
});

test('a taken mission is 409 MISSION_TAKEN, until it is overdue', async () => {
  const taken = (await missionsOf(project.id)).find((m) => m.status === 'TAKEN');
  const busy = await call('PATCH', `/missions/${taken.id}/take`, { key: member.key, body: { acceptLicense: true } });
  assert.equal(busy.body.code, 'MISSION_TAKEN');

  await prisma.mission.update({ where: { id: taken.id }, data: { dueAt: new Date(Date.now() - HOUR) } });
  const rescued = await call('PATCH', `/missions/${taken.id}/take`, { key: member.key, body: { acceptLicense: true } });
  assert.equal(rescued.status, 200);
  assert.equal(rescued.body.volunteer, member.nickname);
});

test('two takes at the same instant cannot break the active limit', async () => {
  // member (level 1, max 2) already holds one mission: only one of these two may pass.
  const free = (await missionsOf(project.id)).filter((m) => m.status === 'OPEN').slice(0, 2);
  const results = await Promise.all(free.map((m) => (
    call('PATCH', `/missions/${m.id}/take`, { key: member.key, body: { acceptLicense: true } })
  )));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const active = await prisma.mission.count({ where: { volunteerId: member.id, status: 'TAKEN' } });
  assert.equal(active, 2);
});

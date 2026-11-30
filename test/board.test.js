// GET /missions: the board of open missions across every published project (SPEC §6, Missions).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, request, createVolunteer, createProject, cleanup } from './helpers.js';
import prisma from '../lib/prismaClient.js';

const DAY = 24 * 60 * 60 * 1000;
let server;
let call;
let project;
let hidden;

before(async () => {
  ({ server, baseUrl: call } = await startServer());
  call = request(call);
  const captain = await createVolunteer('board-captain', 3);
  const taker = await createVolunteer('board-taker', 1);
  project = await createProject(captain, 'board', {
    missions: [
      { size: 'S', role: 'art' }, //                                                     0 open
      { size: 'S', status: 'DRAFT' }, //                                                 1 draft
      { size: 'M', status: 'TAKEN', volunteer: taker }, //                               2 taken
      { size: 'S', status: 'TAKEN', volunteer: taker, dueAt: new Date(Date.now() - DAY) }, // 3 overdue
    ],
  });
  hidden = await createProject(captain, 'board-hidden', { isPublished: false, missions: [{ size: 'S' }] });
});

after(async () => {
  await cleanup();
  await prisma.$disconnect();
  server.close();
});

const ids = (body) => body.data.map((m) => m.id);

test('the board shows open and overdue missions of published projects only', async () => {
  const { status, body } = await call('GET', '/missions?limit=50');
  assert.equal(status, 200);
  const [open, draft, taken, overdue] = project.missions.map((m) => m.id);
  assert.ok(ids(body).includes(open));
  assert.ok(ids(body).includes(overdue));
  assert.ok(!ids(body).includes(draft));
  assert.ok(!ids(body).includes(taken));
  assert.ok(!ids(body).includes(hidden.missions[0].id));
  assert.ok(body.data.every((m) => m.status === 'OPEN'));
});

test('each mission says what it is and where it lives, never who held it', async () => {
  const { body } = await call('GET', '/missions?limit=50');
  const overdue = body.data.find((m) => m.id === project.missions[3].id);
  assert.deepEqual(Object.keys(overdue).sort(), ['brief', 'id', 'project', 'role', 'size', 'status', 'title']);
  assert.deepEqual(overdue.project, { id: project.id, title: project.title, license: 'MIT' });
});

test('filters by role and size, and counts what it filtered', async () => {
  const art = await call('GET', '/missions?role=art&limit=50');
  assert.ok(art.body.data.length > 0);
  assert.ok(art.body.data.every((m) => m.role === 'art'));
  assert.ok(ids(art.body).includes(project.missions[0].id));

  const small = await call('GET', '/missions?size=S&limit=2');
  assert.ok(small.body.data.every((m) => m.size === 'S'));
  assert.equal(small.body.meta.limit, 2);
  assert.ok(small.body.meta.total >= small.body.data.length);
});

test('an unknown role or size is a 400, not an empty board', async () => {
  for (const query of ['size=XL', 'role=juggling']) {
    const { status, body } = await call('GET', `/missions?${query}`);
    assert.equal(status, 400, query);
    assert.equal(body.code, 'INVALID_FILTER');
  }
});

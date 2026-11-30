// Integration tests on the Season 1 data: run `pnpm prisma db seed` first.
// The only row they write is one unpublished project, removed at the end.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import app from '../app.js';
import prisma from '../lib/prismaClient.js';

let server;
let baseUrl;
let atlasId;
let hiddenId;

const get = async (path) => {
  const res = await fetch(`${baseUrl}${path}`);
  return { status: res.status, body: await res.json() };
};

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://localhost:${server.address().port}`;

  const atlas = await prisma.project.findUnique({ where: { title: 'Atlas of Tomorrow' } });
  assert.ok(atlas, 'Season 1 data missing: run pnpm prisma db seed');
  atlasId = atlas.id;

  const hidden = await prisma.project.create({
    data: {
      title: `Unpublished test ${Date.now()}`,
      pitch: 'Not visible yet.',
      description: 'Waiting for the curator.',
      license: 'MIT',
      homeUrl: 'https://example.org/zero-frontier/hidden',
      captainId: atlas.captainId,
      categoryId: atlas.categoryId,
    },
  });
  hiddenId = hidden.id;
});

after(async () => {
  await prisma.project.delete({ where: { id: hiddenId } });
  await prisma.$disconnect();
  server.close();
});

test('GET /categories lists the 4 categories with their published project count', async () => {
  const { status, body } = await get('/categories');
  assert.equal(status, 200);
  const counts = Object.fromEntries(body.map((c) => [c.name, c.projectCount]));
  assert.deepEqual(counts, { Creativity: 1, Games: 1, Social: 1, Tools: 0 });
});

test('GET /projects lists only published projects, paginated, with open missions', async () => {
  const { status, body } = await get('/projects');
  assert.equal(status, 200);
  assert.deepEqual(body.meta, { page: 1, limit: 20, total: 3 });
  assert.ok(body.data.every((p) => p.id !== hiddenId));
  const atlas = body.data.find((p) => p.id === atlasId);
  assert.equal(atlas.openMissions, 4);
  assert.equal(atlas.category, 'Creativity');
  assert.equal(atlas.captain, 'mara');
});

test('GET /projects filters by category and language and honours ?limit', async () => {
  const games = await get('/projects?category=Games');
  assert.deepEqual(games.body.data.map((p) => p.title), ['First Footprints']);
  assert.equal((await get('/projects?language=it')).body.meta.total, 0);
  const firstTwo = await get('/projects?limit=2');
  assert.equal(firstTwo.body.data.length, 2);
  assert.equal(firstTwo.body.meta.total, 3);
});

test('GET /projects rejects a bad page with 400', async () => {
  const { status, body } = await get('/projects?page=x');
  assert.equal(status, 400);
  assert.equal(body.code, 'INVALID_PAGE');
});

test('GET /projects/:id shows the detail with counts and no internal ids', async () => {
  const { status, body } = await get(`/projects/${atlasId}`);
  assert.equal(status, 200);
  assert.equal(body.title, 'Atlas of Tomorrow');
  assert.equal(body.category.name, 'Creativity');
  assert.equal(body.captain.nickname, 'mara');
  assert.deepEqual(body.counts, { OPEN: 4, TAKEN: 1, IN_REVIEW: 0, DONE: 0 });
  assert.equal(body.waitingSince, null);
  for (const field of ['captainId', 'categoryId', 'keyHash']) {
    assert.ok(!JSON.stringify(body).includes(field), field);
  }
});

test('GET /projects/:id answers 400 for a bad id, 404 for missing or unpublished', async () => {
  assert.equal((await get('/projects/abc')).body.code, 'INVALID_ID');
  const missing = await get('/projects/999999');
  assert.equal(missing.status, 404);
  assert.equal(missing.body.code, 'PROJECT_NOT_FOUND');
  assert.equal((await get(`/projects/${hiddenId}`)).status, 404);
});

test('GET /projects/:id/missions hides drafts and shows who took a mission', async () => {
  const { status, body } = await get(`/projects/${atlasId}/missions`);
  assert.equal(status, 200);
  assert.equal(body.length, 5);
  assert.ok(body.every((m) => m.status !== 'DRAFT'));
  const taken = body.find((m) => m.status === 'TAKEN');
  assert.equal(taken.volunteer, 'mara');
  assert.ok(!JSON.stringify(body).includes('keyHash'));
});

test('GET /projects/:id/missions and /credits are 404 for an unpublished project', async () => {
  assert.equal((await get(`/projects/${hiddenId}/missions`)).status, 404);
  assert.equal((await get(`/projects/${hiddenId}/credits`)).status, 404);
});

test('GET /projects/:id/credits is empty until a mission is done', async () => {
  const { status, body } = await get(`/projects/${atlasId}/credits`);
  assert.equal(status, 200);
  assert.deepEqual(body, {});
});

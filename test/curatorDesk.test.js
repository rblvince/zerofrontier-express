// f11: GET /curator, the curator's desk — projects to publish, orphaned reviews, who can inherit a project.
// Needs the Season 1 categories: run `pnpm prisma db seed` first.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import prisma from '../lib/prismaClient.js';
import {
  RUN, startServer, request, createVolunteer, createProject, cleanup,
} from './helpers.js';

const DAY = 24 * 60 * 60 * 1000;

let server;
let call;
let captain;
let curator;
let newcomer;
let heir;
let hidden;
let shown;

before(async () => {
  let baseUrl;
  ({ server, baseUrl } = await startServer());
  call = request(baseUrl);
  captain = await createVolunteer('captain', 2);
  curator = await createVolunteer('curator', 0, { isCurator: true });
  newcomer = await createVolunteer('newcomer', 0);
  heir = await createVolunteer('heir', 2);
  hidden = await createProject(captain, 'hidden', { isPublished: false, missions: [{}, {}, { size: 'M' }] });
  shown = await createProject(captain, 'shown', {
    missions: [
      { volunteer: newcomer, status: 'IN_REVIEW', submittedAt: new Date(Date.now() - 8 * DAY) },
      { volunteer: heir, status: 'IN_REVIEW' },
      {},
    ],
  });
});

after(async () => {
  await cleanup();
  await prisma.$disconnect();
  server.close();
});

const desk = (who) => call('GET', '/curator', { key: who?.key });
const mine = (list, field = 'title') => list.filter((item) => item[field].startsWith(RUN));

test('only a curator opens the desk', async () => {
  assert.equal((await desk()).status, 401);
  const refused = await desk(captain);
  assert.equal(refused.status, 403);
  assert.equal(refused.body.code, 'NOT_ALLOWED');
  assert.equal((await desk(curator)).status, 200);
});

test('projects to publish: only the unpublished, with captain and mission count', async () => {
  const { body } = await desk(curator);
  const titles = mine(body.unpublished).map((p) => p.title);
  assert.deepEqual(titles, [hidden.title]);
  const [project] = mine(body.unpublished);
  assert.deepEqual(project.captain, { id: captain.id, nickname: captain.nickname });
  assert.equal(project.missionCount, 3);
  assert.equal(project.pitch, 'A test project.');
});

test('orphaned reviews: in review for more than seven days, with their project and captain', async () => {
  const { body } = await desk(curator);
  const orphans = body.orphanedReviews.filter((m) => m.project.id === shown.id);
  assert.equal(orphans.length, 1);
  const [orphan] = orphans;
  assert.equal(orphan.id, shown.missions[0].id);
  assert.equal(orphan.deliveryUrl, shown.missions[0].deliveryUrl);
  assert.deepEqual(orphan.project.captain, { id: captain.id, nickname: captain.nickname });
  assert.equal(orphan.volunteerId, undefined);
});

test('trusted volunteers can inherit a project; nothing secret leaves the desk', async () => {
  const { body } = await desk(curator);
  const names = mine(body.trusted, 'nickname').map((v) => v.nickname);
  assert.ok(names.includes(heir.nickname));
  assert.ok(!names.includes(newcomer.nickname));
  assert.ok(!JSON.stringify(body).includes('keyHash'));
});

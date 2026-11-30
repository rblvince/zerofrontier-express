// The f8 loop on real data: deliver → review (reopen, approve) → credits, release, and the fallbacks.
// Needs the Season 1 categories: run `pnpm prisma db seed` first.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import prisma from '../lib/prismaClient.js';
import {
  startServer, request, createVolunteer, createProject, cleanup,
} from './helpers.js';

const DAY = 24 * 60 * 60 * 1000;

let server;
let call;
let captain;
let taker;
let trusted;
let curator;
let stranger;
let project;

before(async () => {
  let baseUrl;
  ({ server, baseUrl } = await startServer());
  call = request(baseUrl);
  captain = await createVolunteer('captain', 2);
  taker = await createVolunteer('taker', 0);
  trusted = await createVolunteer('trusted', 2);
  curator = await createVolunteer('curator', 0, { isCurator: true });
  stranger = await createVolunteer('stranger', 0);
  project = await createProject(captain, 'loop', {
    missions: [
      { volunteer: taker, status: 'TAKEN' }, //                          0: the main loop
      { volunteer: taker, status: 'TAKEN' }, //                          1: released by the taker
      { volunteer: stranger, status: 'TAKEN' }, //                       2: released by the captain
      { volunteer: trusted, status: 'DONE' }, //                         3: makes `trusted` trusted here
      { volunteer: captain, status: 'IN_REVIEW' }, //                    4: the captain's own mission
      { volunteer: stranger, status: 'IN_REVIEW', submittedAt: new Date(Date.now() - 8 * DAY) }, // 5: waited a week
      { //                                                                6: reopened, then overdue
        volunteer: stranger, status: 'TAKEN', dueAt: new Date(Date.now() - DAY),
        deliveryUrl: 'https://github.com/old/pull/1', reviewNote: 'Old note.', reviewedById: 1,
      },
    ],
  });
});

after(async () => {
  await cleanup();
  await prisma.$disconnect();
  server.close();
});

const missionId = (i) => project.missions[i].id;
const patch = (i, action, who, body) => call('PATCH', `/missions/${missionId(i)}/${action}`, { key: who.key, body });
const deliverBody = (i) => ({ deliveryUrl: `${project.homeUrl}/pull/${i + 1}`, toolsUsed: 'VS Code, Claude', original: true });

test('only the taker delivers, inside the home, with the originality box ticked', async () => {
  assert.equal((await patch(0, 'deliver', stranger, deliverBody(0))).body.code, 'NOT_ALLOWED');
  const outside = await patch(0, 'deliver', taker, { ...deliverBody(0), deliveryUrl: 'https://example.org/mine' });
  assert.equal(outside.body.code, 'OUTSIDE_HOME');
  const noBox = await patch(0, 'deliver', taker, { ...deliverBody(0), original: false });
  assert.equal(noBox.body.code, 'ORIGINALITY_REQUIRED');

  const delivered = await patch(0, 'deliver', taker, deliverBody(0));
  assert.equal(delivered.status, 200);
  assert.equal(delivered.body.status, 'IN_REVIEW');
  assert.equal(delivered.body.deliveryUrl, deliverBody(0).deliveryUrl);
  const again = await patch(0, 'deliver', taker, deliverBody(0));
  assert.equal(again.status, 409);
  assert.equal(again.body.code, 'NOT_TAKEN');
});

test('nobody reviews their own delivery, and a stranger reviews nothing', async () => {
  assert.equal((await patch(0, 'review', taker, { decision: 'approve' })).body.code, 'NOT_REVIEWER');
  const byStranger = await patch(0, 'review', stranger, { decision: 'approve' });
  assert.equal(byStranger.status, 403);
  assert.equal(byStranger.body.code, 'NOT_REVIEWER');
});

test('reopen needs a note and gives the mission back to its taker with a fresh due date', async () => {
  assert.equal((await patch(0, 'review', captain, { decision: 'reopen' })).body.code, 'NOTE_REQUIRED');
  const reopened = await patch(0, 'review', captain, { decision: 'reopen', note: 'The legend is missing.' });
  assert.equal(reopened.status, 200);
  assert.equal(reopened.body.status, 'TAKEN');
  assert.equal(reopened.body.volunteer, taker.nickname);
  assert.equal(reopened.body.reviewNote, 'The legend is missing.');
  assert.ok(new Date(reopened.body.dueAt) > new Date());
  // Only an approval is signed: reviewedById means "who approved".
  assert.equal((await prisma.mission.findUnique({ where: { id: missionId(0) } })).reviewedById, null);
});

test('approve closes the mission, signs it and raises the taker to member', async () => {
  assert.equal((await patch(0, 'deliver', taker, deliverBody(0))).status, 200);
  const approved = await patch(0, 'review', captain, { decision: 'approve' });
  assert.equal(approved.status, 200);
  assert.equal(approved.body.status, 'DONE');

  const stored = await prisma.mission.findUnique({ where: { id: missionId(0) } });
  assert.equal(stored.reviewedById, captain.id);
  assert.ok(stored.reviewedAt);
  assert.equal((await prisma.volunteer.findUnique({ where: { id: taker.id } })).trustLevel, 1);

  const twice = await patch(0, 'review', captain, { decision: 'approve' });
  assert.equal(twice.status, 409);
  assert.equal(twice.body.code, 'NOT_IN_REVIEW');

  const credits = await call('GET', `/projects/${project.id}/credits`);
  assert.ok(JSON.stringify(credits.body).includes(taker.nickname));
});

test('the taker or the captain release a mission back to OPEN; nobody else does', async () => {
  assert.equal((await patch(1, 'release', stranger)).body.code, 'NOT_ALLOWED');
  const byTaker = await patch(1, 'release', taker);
  assert.equal(byTaker.status, 200);
  assert.equal(byTaker.body.status, 'OPEN');
  assert.equal(byTaker.body.volunteer, null);
  assert.equal(byTaker.body.dueAt, null);
  assert.equal((await patch(1, 'release', taker)).body.code, 'NOT_TAKEN');

  const byCaptain = await patch(2, 'release', captain);
  assert.equal(byCaptain.body.status, 'OPEN');
});

test("the captain's own mission goes to a volunteer trusted in the project", async () => {
  assert.equal((await patch(4, 'review', captain, { decision: 'approve' })).body.code, 'NOT_REVIEWER');
  const byTrusted = await patch(4, 'review', trusted, { decision: 'approve' });
  assert.equal(byTrusted.status, 200);
  assert.equal(byTrusted.body.status, 'DONE');
});

test('after a week the trusted volunteer may review; the curator is the last fallback', async () => {
  assert.equal((await patch(5, 'review', trusted, { decision: 'reopen', note: 'Tests fail.' })).status, 200);
  await prisma.mission.update({
    where: { id: missionId(5) },
    data: { status: 'IN_REVIEW', submittedAt: new Date() },
  });
  assert.equal((await patch(5, 'review', trusted, { decision: 'approve' })).body.code, 'NOT_REVIEWER');
  const byCurator = await patch(5, 'review', curator, { decision: 'approve' });
  assert.equal(byCurator.status, 200);
  assert.equal(byCurator.body.status, 'DONE');
});

test('whoever takes an overdue mission starts clean, with nothing of the previous taker', async () => {
  const taken = await patch(6, 'take', curator, { acceptLicense: true });
  assert.equal(taken.status, 200);
  assert.equal(taken.body.volunteer, curator.nickname);
  assert.equal(taken.body.deliveryUrl, null);
  assert.equal(taken.body.reviewNote, null);
  const stored = await prisma.mission.findUnique({ where: { id: missionId(6) } });
  assert.equal(stored.reviewedById, null);
});

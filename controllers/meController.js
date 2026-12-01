// The volunteer's own desk (SPEC §5): what I hold, what I captain, what waits for my review.
import prisma from '../lib/prismaClient.js';
import { createKey, hashKey } from '../lib/keys.js';
import { canReview } from '../lib/policies.js';
import { hashPassword } from '../lib/passwords.js';
import { parsePassword } from '../lib/validate.js';

const MY_MISSION = {
  id: true, title: true, size: true, status: true, dueAt: true, reviewNote: true, projectId: true,
  project: { select: { id: true, title: true } },
};

const QUEUE_MISSION = {
  id: true, title: true, size: true, volunteerId: true, submittedAt: true, deliveryUrl: true,
  project: { select: { id: true, title: true, captainId: true } },
};

// Missions in review that may be mine to review: a curator may see them all,
// anyone else only those of projects they captain or already finished a mission in.
function queueCandidates(me, doneProjectIds) {
  const where = {
    status: 'IN_REVIEW',
    volunteerId: { not: me.id },
    ...(!me.isCurator && {
      project: { OR: [{ captainId: me.id }, { id: { in: doneProjectIds } }] },
    }),
  };
  return prisma.mission.findMany({ where, orderBy: { submittedAt: 'asc' }, select: QUEUE_MISSION });
}

function reviewQueue(me, candidates, approvedByProject, now) {
  return candidates
    .filter((mission) => canReview({
      me,
      mission,
      captainId: mission.project.captainId,
      approvedHere: approvedByProject.get(mission.project.id) ?? 0,
      now,
    }))
    .map(({ volunteerId, project, ...mission }) => ({ ...mission, project: { id: project.id, title: project.title } }));
}

/** GET /me */
export async function show(req, res) {
  const me = req.volunteer;
  const [missions, projects, secrets] = await Promise.all([
    prisma.mission.findMany({ where: { volunteerId: me.id }, orderBy: { id: 'asc' }, select: MY_MISSION }),
    prisma.project.findMany({
      where: { captainId: me.id },
      orderBy: { id: 'asc' },
      select: { id: true, title: true, isPublished: true },
    }),
    // Only whether a password exists leaves this function, never the hash.
    prisma.volunteer.findUnique({ where: { id: me.id }, select: { passwordHash: true } }),
  ]);
  const done = missions.filter((m) => m.status === 'DONE');
  const approvedByProject = done.reduce(
    (counts, m) => new Map(counts).set(m.projectId, (counts.get(m.projectId) ?? 0) + 1),
    new Map(),
  );
  const candidates = await queueCandidates(me, [...approvedByProject.keys()]);

  res.json({
    volunteer: { ...me, approved: done.length, hasPassword: Boolean(secrets?.passwordHash) },
    missions: missions.map(({ projectId, ...mission }) => mission),
    projects,
    reviewQueue: reviewQueue(me, candidates, approvedByProject, new Date()),
  });
}

/**
 * POST /me/rotate-key: a new key, shown once; the old one stops working at once.
 * Rotating is a reset: the recovery password goes too, so a stolen key cannot leave one behind.
 */
export async function rotateKey(req, res) {
  const key = createKey();
  await prisma.volunteer.update({ where: { id: req.volunteer.id }, data: { keyHash: hashKey(key), passwordHash: null } });
  res.json({ key });
}

/** POST /me/password: set or replace the recovery password; 204, nothing to show */
export async function setPassword(req, res) {
  const password = parsePassword(req.body?.password);
  await prisma.volunteer.update({ where: { id: req.volunteer.id }, data: { passwordHash: await hashPassword(password) } });
  res.status(204).end();
}

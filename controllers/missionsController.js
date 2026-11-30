// A mission moves DRAFT → OPEN → TAKEN → IN_REVIEW → DONE (SPEC §3); each step is its own action.
// Every status change puts the expected status in the `where`: two clicks at once change it only once.
import prisma from '../lib/prismaClient.js';
import ApiError from '../lib/ApiError.js';
import { parseId, parsePage } from '../lib/query.js';
import { DUE_HOURS, ROLES, SIZES } from '../lib/constants.js';
import { canTake, maxActive, levelAfterApprovals } from '../lib/trust.js';
import { canReview } from '../lib/policies.js';
import { parseDelivery, parseReview } from '../lib/validate.js';
import { openMissionWhere } from '../lib/missionView.js';

const HOUR = 60 * 60 * 1000;

const SELECT = {
  id: true, title: true, brief: true, role: true, size: true, status: true, dueAt: true,
  deliveryUrl: true, reviewNote: true, volunteer: { select: { nickname: true } },
};
const toView = ({ volunteer, ...mission }) => ({ ...mission, volunteer: volunteer?.nickname ?? null });
const findView = async (db, id) => toView(await db.mission.findUnique({ where: { id }, select: SELECT }));

const dueFrom = (now, size) => new Date(now.getTime() + DUE_HOURS[size] * HOUR);

// A mission that changes hands keeps nothing of the previous volunteer's work or review.
const CLEAN_SLATE = {
  deliveryUrl: null, toolsUsed: null, deliveredAt: null, submittedAt: null,
  reviewNote: null, reviewedAt: null, reviewedById: null,
};

const notAllowed = (message) => new ApiError(403, 'NOT_ALLOWED', message);
const notTaken = () => new ApiError(409, 'NOT_TAKEN', 'This mission is not taken.');

async function findMission(rawId, select) {
  const id = parseId(rawId);
  const mission = await prisma.mission.findUnique({ where: { id }, select: { id: true, ...select } });
  if (!mission) throw new ApiError(404, 'MISSION_NOT_FOUND', 'No mission with this id.');
  return mission;
}

// A filter must be one of the known values: an unknown one would only hide a typo behind an empty board.
function boardFilter(name, raw, allowed) {
  if (raw === undefined) return {};
  if (!allowed.includes(raw)) {
    throw new ApiError(400, 'INVALID_FILTER', `${name} must be one of: ${allowed.join(', ')}.`);
  }
  return { [name]: raw };
}

/** GET /missions: open (or overdue) missions of published projects; ?role, ?size, paginated */
export async function board(req, res) {
  const { page, limit, skip } = parsePage(req.query);
  const where = {
    ...openMissionWhere(new Date()),
    project: { isPublished: true },
    ...boardFilter('role', req.query.role, ROLES),
    ...boardFilter('size', req.query.size, SIZES),
  };
  const [missions, total] = await Promise.all([
    prisma.mission.findMany({
      where,
      skip,
      take: limit,
      orderBy: { id: 'asc' },
      select: {
        id: true, title: true, brief: true, role: true, size: true,
        project: { select: { id: true, title: true, license: true } },
      },
    }),
    prisma.mission.count({ where }),
  ]);
  res.json({ data: missions.map((m) => ({ ...m, status: 'OPEN' })), meta: { page, limit, total } });
}

/** PATCH /missions/:id/open: the captain puts a draft on the board */
export async function open(req, res) {
  const mission = await findMission(req.params.id, { project: { select: { captainId: true } } });
  if (mission.project.captainId !== req.volunteer.id) throw notAllowed('Only the captain can do this.');

  const { count } = await prisma.mission.updateMany({ where: { id: mission.id, status: 'DRAFT' }, data: { status: 'OPEN' } });
  if (count === 0) throw new ApiError(409, 'NOT_DRAFT', 'Only a draft can be opened.');
  res.json(await findView(prisma, mission.id));
}

/** PATCH /missions/:id/take: an open (or overdue) mission of a published project, within the trust level */
export async function take(req, res) {
  const id = parseId(req.params.id);
  const me = req.volunteer;
  if (req.body?.acceptLicense !== true) {
    throw new ApiError(400, 'LICENSE_NOT_ACCEPTED', "Accept the project's licence to take a mission.");
  }
  const mission = await prisma.mission.findFirst({
    where: { id, status: { not: 'DRAFT' }, project: { isPublished: true } },
    select: { size: true },
  });
  if (!mission) throw new ApiError(404, 'MISSION_NOT_FOUND', 'No mission with this id.');
  if (!canTake(me.trustLevel, mission.size)) {
    throw new ApiError(403, 'SIZE_LOCKED', `Size ${mission.size} unlocks at a higher trust level.`);
  }

  const now = new Date();
  const taken = await prisma.$transaction(async (tx) => {
    // Lock the volunteer's row: two takes by the same person wait for each other,
    // so the active count below cannot be read twice before either update lands.
    await tx.$queryRaw`SELECT id FROM Volunteer WHERE id = ${me.id} FOR UPDATE`;
    const active = await tx.mission.count({ where: { volunteerId: me.id, status: 'TAKEN', dueAt: { gt: now } } });
    if (active >= maxActive(me.trustLevel)) {
      throw new ApiError(409, 'TOO_MANY_ACTIVE', 'Deliver or release a mission before taking another.');
    }
    const { count } = await tx.mission.updateMany({
      where: { id, ...openMissionWhere(now) },
      data: {
        ...CLEAN_SLATE,
        status: 'TAKEN',
        volunteerId: me.id,
        takenAt: now,
        dueAt: dueFrom(now, mission.size),
        licenseAcceptedAt: now,
      },
    });
    if (count === 0) throw new ApiError(409, 'MISSION_TAKEN', 'Someone else is on this mission.');
    return findView(tx, id);
  });
  res.json(taken);
}

/** PATCH /missions/:id/deliver: the taker hands in a link inside the project's home. Late is fine if nobody took it again. */
export async function deliver(req, res) {
  const me = req.volunteer;
  const mission = await findMission(req.params.id, { volunteerId: true, project: { select: { homeUrl: true } } });
  if (mission.volunteerId !== me.id) throw notAllowed('Only the volunteer on this mission can deliver it.');

  const delivery = parseDelivery(req.body, mission.project.homeUrl);
  const now = new Date();
  const { count } = await prisma.mission.updateMany({
    where: { id: mission.id, status: 'TAKEN', volunteerId: me.id },
    data: { ...delivery, status: 'IN_REVIEW', deliveredAt: now, submittedAt: now },
  });
  if (count === 0) throw notTaken();
  res.json(await findView(prisma, mission.id));
}

/** PATCH /missions/:id/release: the taker gives it up, or the captain frees it; back to OPEN */
export async function release(req, res) {
  const me = req.volunteer;
  const mission = await findMission(req.params.id, {
    status: true, volunteerId: true, project: { select: { captainId: true } },
  });
  if (mission.status !== 'TAKEN') throw notTaken();
  if (mission.volunteerId !== me.id && mission.project.captainId !== me.id) {
    throw notAllowed('Only the volunteer on this mission or the captain can release it.');
  }
  const { count } = await prisma.mission.updateMany({
    where: { id: mission.id, status: 'TAKEN', volunteerId: mission.volunteerId },
    data: { ...CLEAN_SLATE, status: 'OPEN', volunteerId: null, takenAt: null, dueAt: null, licenseAcceptedAt: null },
  });
  if (count === 0) throw notTaken();
  res.json(await findView(prisma, mission.id));
}

// approve: DONE and signed by the reviewer (reviewedById means "who approved"); the taker
// climbs the trust ladder in the same transaction.
// reopen: back to the same volunteer with the note and a fresh due date, unsigned.
function reviewData(decision, note, mission, me, now) {
  if (decision === 'approve') return { status: 'DONE', reviewNote: note, reviewedAt: now, reviewedById: me.id };
  return { status: 'TAKEN', reviewNote: note, dueAt: dueFrom(now, mission.size), submittedAt: null };
}

/** PATCH /missions/:id/review: approve or reopen, by whoever canReview allows */
export async function review(req, res) {
  const me = req.volunteer;
  const { decision, note } = parseReview(req.body);
  const mission = await findMission(req.params.id, {
    status: true, size: true, volunteerId: true, submittedAt: true, projectId: true,
    project: { select: { captainId: true } },
  });
  if (mission.status !== 'IN_REVIEW') throw new ApiError(409, 'NOT_IN_REVIEW', 'This mission is not waiting for a review.');

  const now = new Date();
  const approvedHere = await prisma.mission.count({
    where: { projectId: mission.projectId, volunteerId: me.id, status: 'DONE' },
  });
  if (!canReview({ me, mission, captainId: mission.project.captainId, approvedHere, now })) {
    throw new ApiError(403, 'NOT_REVIEWER', 'You cannot review this delivery.');
  }

  const reviewed = await prisma.$transaction(async (tx) => {
    // Lock the taker's row: two approvals at once are counted one after the other,
    // so neither misses the other's DONE when the trust level is computed.
    await tx.$queryRaw`SELECT id FROM Volunteer WHERE id = ${mission.volunteerId} FOR UPDATE`;
    // submittedAt in the where: the decision applies to the delivery that was checked, not a newer one.
    const { count } = await tx.mission.updateMany({
      where: { id: mission.id, status: 'IN_REVIEW', submittedAt: mission.submittedAt },
      data: reviewData(decision, note, mission, me, now),
    });
    if (count === 0) throw new ApiError(409, 'NOT_IN_REVIEW', 'This mission is not waiting for a review.');
    if (decision === 'approve') await promote(tx, mission.volunteerId);
    return findView(tx, mission.id);
  });
  res.json(reviewed);
}

async function promote(tx, volunteerId) {
  const taker = await tx.volunteer.findUnique({ where: { id: volunteerId }, select: { trustLevel: true } });
  const approved = await tx.mission.count({ where: { volunteerId, status: 'DONE' } });
  const level = levelAfterApprovals(taker.trustLevel, approved);
  if (level !== taker.trustLevel) {
    await tx.volunteer.update({ where: { id: volunteerId }, data: { trustLevel: level } });
  }
}

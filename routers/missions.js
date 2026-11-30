import express from 'express';
import prisma from '../lib/prismaClient.js';
import ApiError from '../lib/ApiError.js';
import { parseId } from '../lib/query.js';
import { DUE_HOURS } from '../lib/constants.js';
import { canTake, maxActive } from '../lib/trust.js';
import { openMissionWhere } from '../lib/missionView.js';
import { requireVolunteer } from '../middlewares/volunteer.js';

const router = express.Router();

const HOUR = 60 * 60 * 1000;

const SELECT = {
  id: true, title: true, brief: true, role: true, size: true, status: true, dueAt: true,
  volunteer: { select: { nickname: true } },
};
const toView = ({ volunteer, ...mission }) => ({ ...mission, volunteer: volunteer?.nickname ?? null });

const notFound = () => new ApiError(404, 'MISSION_NOT_FOUND', 'No mission with this id.');

// A mission moves DRAFT → OPEN → TAKEN → IN_REVIEW → DONE; each step is its own action.

// open: the captain puts a draft on the board
router.patch('/:id/open', requireVolunteer, async (req, res) => {
  const id = parseId(req.params.id);
  const mission = await prisma.mission.findUnique({
    where: { id },
    select: { status: true, project: { select: { captainId: true } } },
  });
  if (!mission) throw notFound();
  if (mission.project.captainId !== req.volunteer.id) throw new ApiError(403, 'NOT_ALLOWED', 'Only the captain can do this.');

  // The status is in the where: two clicks at once open the mission only once.
  const { count } = await prisma.mission.updateMany({ where: { id, status: 'DRAFT' }, data: { status: 'OPEN' } });
  if (count === 0) throw new ApiError(409, 'NOT_DRAFT', 'Only a draft can be opened.');
  res.json(toView(await prisma.mission.findUnique({ where: { id }, select: SELECT })));
});

// take: an open (or overdue) mission of a published project, within the volunteer's trust level
router.patch('/:id/take', requireVolunteer, async (req, res) => {
  const id = parseId(req.params.id);
  const me = req.volunteer;
  if (req.body?.acceptLicense !== true) {
    throw new ApiError(400, 'LICENSE_NOT_ACCEPTED', "Accept the project's licence to take a mission.");
  }
  const mission = await prisma.mission.findFirst({
    where: { id, status: { not: 'DRAFT' }, project: { isPublished: true } },
    select: { size: true },
  });
  if (!mission) throw notFound();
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
    // The open-or-overdue check is in the where: of two volunteers, only one gets it.
    const { count } = await tx.mission.updateMany({
      where: { id, ...openMissionWhere(now) },
      data: {
        status: 'TAKEN',
        volunteerId: me.id,
        takenAt: now,
        dueAt: new Date(now.getTime() + DUE_HOURS[mission.size] * HOUR),
        licenseAcceptedAt: now,
      },
    });
    if (count === 0) throw new ApiError(409, 'MISSION_TAKEN', 'Someone else is on this mission.');
    return tx.mission.findUnique({ where: { id }, select: SELECT });
  });
  res.json(toView(taken));
});

router.patch('/:id/deliver', (req, res) => res.send(`Deliver mission ${req.params.id}`));
router.patch('/:id/release', (req, res) => res.send(`Release mission ${req.params.id}`));
router.patch('/:id/review', (req, res) => res.send(`Review mission ${req.params.id}`));

export default router;

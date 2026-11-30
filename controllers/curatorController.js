// The curator's desk (SPEC §6, /curator): what waits to be published, what waits too long in review,
// and who may inherit a project whose captain vanished.
import prisma from '../lib/prismaClient.js';
import { TRUSTED_LEVEL, REVIEW_FALLBACK_DAYS } from '../lib/constants.js';

const DAY = 24 * 60 * 60 * 1000;
// The desk is a working list, not an archive: enough rows for one sitting.
const DESK_LIMIT = 100;

const CAPTAIN = { select: { id: true, nickname: true } };

const unpublishedProjects = () => prisma.project.findMany({
  where: { isPublished: false },
  orderBy: { createdAt: 'asc' },
  take: DESK_LIMIT,
  select: {
    id: true, title: true, pitch: true, createdAt: true, captain: CAPTAIN,
    _count: { select: { missions: true } },
  },
});

const orphanedReviews = (now) => prisma.mission.findMany({
  where: { status: 'IN_REVIEW', submittedAt: { lt: new Date(now - REVIEW_FALLBACK_DAYS * DAY) } },
  orderBy: { submittedAt: 'asc' },
  take: DESK_LIMIT,
  select: {
    id: true, title: true, size: true, submittedAt: true, deliveryUrl: true,
    project: { select: { id: true, title: true, captain: CAPTAIN } },
  },
});

const trustedVolunteers = () => prisma.volunteer.findMany({
  where: { trustLevel: { gte: TRUSTED_LEVEL } },
  orderBy: { nickname: 'asc' },
  take: DESK_LIMIT,
  select: { id: true, nickname: true, trustLevel: true },
});

/** GET /curator */
export async function show(req, res) {
  const [projects, orphans, trusted] = await Promise.all([
    unpublishedProjects(), orphanedReviews(Date.now()), trustedVolunteers(),
  ]);
  const unpublished = projects.map(({ _count, ...project }) => ({ ...project, missionCount: _count.missions }));
  res.json({ unpublished, orphanedReviews: orphans, trusted });
}

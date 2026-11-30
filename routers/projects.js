import express from 'express';
import prisma from '../lib/prismaClient.js';
import ApiError from '../lib/ApiError.js';
import { parseId, parsePage } from '../lib/query.js';
import {
  publicStatus, openMissionWhere, countByStatus, groupCredits, oldestWaiting,
} from '../lib/missionView.js';

const router = express.Router();

// Fields anyone may see on a project page: no internal ids, no moderation flags.
const PUBLIC_FIELDS = {
  id: true, title: true, pitch: true, description: true, language: true, license: true,
  homeUrl: true, communityUrl: true, demoUrl: true, demoVerified: true,
  handlesPersonalData: true, dataPolicy: true, isPinned: true, createdAt: true,
};

// An unpublished project does not exist for the public.
async function findPublished(rawId, select) {
  const project = await prisma.project.findFirst({
    where: { id: parseId(rawId), isPublished: true },
    select,
  });
  if (!project) throw new ApiError(404, 'PROJECT_NOT_FOUND', 'No published project with this id.');
  return project;
}

// index: published projects, filtered by ?category and ?language, paginated
router.get('/', async (req, res) => {
  const { page, limit, skip } = parsePage(req.query);
  const { category, language } = req.query;
  const where = {
    isPublished: true,
    ...(category && { category: { name: category } }),
    ...(language && { language }),
  };
  const [projects, total] = await Promise.all([
    prisma.project.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ isPinned: 'desc' }, { createdAt: 'asc' }],
      select: {
        id: true, title: true, pitch: true, language: true, license: true,
        category: { select: { name: true } },
        captain: { select: { nickname: true } },
        _count: { select: { missions: { where: openMissionWhere(new Date()) } } },
      },
    }),
    prisma.project.count({ where }),
  ]);
  const data = projects.map(({ category: cat, captain, _count, ...fields }) => ({
    ...fields, category: cat.name, captain: captain.nickname, openMissions: _count.missions,
  }));
  res.json({ data, meta: { page, limit, total } });
});

// show: detail with mission counts and the oldest review still waiting
router.get('/:id', async (req, res) => {
  const { missions, ...project } = await findPublished(req.params.id, {
    ...PUBLIC_FIELDS,
    category: { select: { id: true, name: true } },
    captain: { select: { id: true, nickname: true } },
    missions: { select: { status: true, dueAt: true, submittedAt: true } },
  });
  res.json({ ...project, counts: countByStatus(missions, new Date()), waitingSince: oldestWaiting(missions) });
});

// the board: everything but drafts (the captain sees drafts from f7, with the key)
router.get('/:id/missions', async (req, res) => {
  const { missions } = await findPublished(req.params.id, {
    missions: {
      where: { status: { not: 'DRAFT' } },
      orderBy: { id: 'asc' },
      select: {
        id: true, title: true, brief: true, role: true, size: true, status: true,
        dueAt: true, deliveryUrl: true, volunteer: { select: { nickname: true } },
      },
    },
  });
  const now = new Date();
  res.json(missions.map(({ volunteer, deliveryUrl, ...mission }) => {
    const status = publicStatus(mission, now);
    const isOpen = status === 'OPEN';
    return {
      ...mission,
      status,
      dueAt: isOpen ? null : mission.dueAt,
      volunteer: isOpen ? null : volunteer?.nickname ?? null,
      deliveryUrl: status === 'DONE' ? deliveryUrl : null,
    };
  }));
});

// credits: who finished what, grouped by role
router.get('/:id/credits', async (req, res) => {
  const { missions } = await findPublished(req.params.id, {
    missions: {
      where: { status: 'DONE' },
      select: { role: true, volunteer: { select: { nickname: true } } },
    },
  });
  res.json(groupCredits(missions));
});
router.post('/', (req, res) => res.send('Propose a project'));                              // store
router.post('/:id/missions', (req, res) => res.send(`New draft mission in project ${req.params.id}`));
router.put('/:id', (req, res) => res.send(`Edit project ${req.params.id}`));                // update
router.patch('/:id/moderate', (req, res) => res.send(`Moderate project ${req.params.id}`));
router.patch('/:id/captain', (req, res) => res.send(`Hand over project ${req.params.id}`));

export default router;

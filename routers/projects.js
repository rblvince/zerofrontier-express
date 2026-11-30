import express from 'express';
import prisma from '../lib/prismaClient.js';
import ApiError from '../lib/ApiError.js';
import { parseId, parsePage } from '../lib/query.js';
import { parseProposal, parseMission, hasEnoughSmall } from '../lib/validate.js';
import { requireVolunteer, identifyVolunteer } from '../middlewares/volunteer.js';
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

// the board: everything but drafts; the captain, with the key, sees the drafts too
router.get('/:id/missions', identifyVolunteer, async (req, res) => {
  const { captainId, missions: all } = await findPublished(req.params.id, {
    captainId: true,
    missions: {
      orderBy: { id: 'asc' },
      select: {
        id: true, title: true, brief: true, role: true, size: true, status: true,
        dueAt: true, deliveryUrl: true, volunteer: { select: { nickname: true } },
      },
    },
  });
  const isCaptain = req.volunteer?.id === captainId;
  const missions = isCaptain ? all : all.filter((m) => m.status !== 'DRAFT');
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
// What the captain gets back after a write: the project with every mission, drafts included.
const CAPTAIN_VIEW = {
  ...PUBLIC_FIELDS,
  isPublished: true,
  category: { select: { id: true, name: true } },
  captain: { select: { id: true, nickname: true } },
  missions: { orderBy: { id: 'asc' }, select: { id: true, title: true, brief: true, role: true, size: true, status: true } },
};

// store: the caller proposes and becomes captain; a curator publishes later (f8)
router.post('/', requireVolunteer, async (req, res) => {
  const { project, missions } = parseProposal(req.body);
  const [category, sameTitle] = await Promise.all([
    prisma.category.findUnique({ where: { id: project.categoryId } }),
    prisma.project.findUnique({ where: { title: project.title }, select: { id: true } }),
  ]);
  if (!category) throw new ApiError(400, 'INVALID_CATEGORY', 'No category with this id.');
  if (sameTitle) throw new ApiError(409, 'TITLE_TAKEN', 'A project with this title already exists.');

  const created = await prisma.project.create({
    data: { ...project, captainId: req.volunteer.id, missions: { create: missions } },
    select: CAPTAIN_VIEW,
  });
  res.status(201).json(created);
});

// a new draft mission, by the captain only, keeping at least half of the missions S
router.post('/:id/missions', requireVolunteer, async (req, res) => {
  const project = await prisma.project.findUnique({
    where: { id: parseId(req.params.id) },
    select: { id: true, captainId: true, missions: { select: { size: true } } },
  });
  if (!project) throw new ApiError(404, 'PROJECT_NOT_FOUND', 'No project with this id.');
  if (project.captainId !== req.volunteer.id) throw new ApiError(403, 'NOT_ALLOWED', 'Only the captain can do this.');

  const mission = parseMission(req.body);
  if (!hasEnoughSmall([...project.missions.map((m) => m.size), mission.size])) {
    throw new ApiError(400, 'TOO_FEW_SMALL', 'At least half of the missions must stay S.');
  }
  const created = await prisma.mission.create({
    data: { ...mission, projectId: project.id },
    select: { id: true, title: true, brief: true, role: true, size: true, status: true },
  });
  res.status(201).json(created);
});
router.put('/:id', (req, res) => res.send(`Edit project ${req.params.id}`));                // update
router.patch('/:id/moderate', (req, res) => res.send(`Moderate project ${req.params.id}`));
router.patch('/:id/captain', (req, res) => res.send(`Hand over project ${req.params.id}`));

export default router;

// Projects (SPEC §5): the public pages, the captain's writes, the curator's moderation.
import prisma from '../lib/prismaClient.js';
import ApiError from '../lib/ApiError.js';
import { parseId, parsePage } from '../lib/query.js';
import {
  parseProposal, parseMission, hasEnoughSmall, parseProjectEdit, parseModeration,
} from '../lib/validate.js';
import { TRUSTED_LEVEL } from '../lib/constants.js';
import {
  publicStatus, openMissionWhere, countByStatus, groupCredits, oldestWaiting,
} from '../lib/missionView.js';

// Fields anyone may see on a project page: no internal ids, no moderation flags.
const PUBLIC_FIELDS = {
  id: true, title: true, pitch: true, description: true, language: true, license: true,
  homeUrl: true, communityUrl: true, demoUrl: true, demoVerified: true,
  handlesPersonalData: true, dataPolicy: true, isPinned: true, createdAt: true,
};

// What the captain or the curator get back after a write: every mission, drafts included.
const CAPTAIN_VIEW = {
  ...PUBLIC_FIELDS,
  isPublished: true,
  category: { select: { id: true, name: true } },
  captain: { select: { id: true, nickname: true } },
  missions: { orderBy: { id: 'asc' }, select: { id: true, title: true, brief: true, role: true, size: true, status: true } },
};

const projectNotFound = () => new ApiError(404, 'PROJECT_NOT_FOUND', 'No project with this id.');
const titleTaken = () => new ApiError(409, 'TITLE_TAKEN', 'A project with this title already exists.');
const onlyCaptain = () => new ApiError(403, 'NOT_ALLOWED', 'Only the captain can do this.');

// An unpublished project does not exist for the public.
async function findPublished(rawId, select) {
  const project = await prisma.project.findFirst({
    where: { id: parseId(rawId), isPublished: true },
    select,
  });
  if (!project) throw new ApiError(404, 'PROJECT_NOT_FOUND', 'No published project with this id.');
  return project;
}

// Any project, published or not: for the people who run it.
async function findProject(rawId, select) {
  const project = await prisma.project.findUnique({ where: { id: parseId(rawId) }, select });
  if (!project) throw projectNotFound();
  return project;
}

/** GET /projects: published projects, filtered by ?category and ?language, paginated */
export async function index(req, res) {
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
}

/** GET /projects/:id: detail with mission counts and the oldest review still waiting */
export async function show(req, res) {
  const { missions, ...project } = await findPublished(req.params.id, {
    ...PUBLIC_FIELDS,
    category: { select: { id: true, name: true } },
    captain: { select: { id: true, nickname: true } },
    missions: { select: { status: true, dueAt: true, submittedAt: true } },
  });
  res.json({ ...project, counts: countByStatus(missions, new Date()), waitingSince: oldestWaiting(missions) });
}

/** GET /projects/:id/missions: the board without drafts; the captain, with the key, sees them too */
export async function missions(req, res) {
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
  const visible = isCaptain ? all : all.filter((m) => m.status !== 'DRAFT');
  const now = new Date();
  res.json(visible.map(({ volunteer, deliveryUrl, ...mission }) => {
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
}

/** GET /projects/:id/credits: who finished what, grouped by role */
export async function credits(req, res) {
  const { missions: done } = await findPublished(req.params.id, {
    missions: {
      where: { status: 'DONE' },
      select: { role: true, volunteer: { select: { nickname: true } } },
    },
  });
  res.json(groupCredits(done));
}

/** POST /projects: the caller proposes and becomes captain; a curator publishes later */
export async function store(req, res) {
  const { project, missions: list } = parseProposal(req.body);
  const [category, sameTitle] = await Promise.all([
    prisma.category.findUnique({ where: { id: project.categoryId } }),
    prisma.project.findUnique({ where: { title: project.title }, select: { id: true } }),
  ]);
  if (!category) throw new ApiError(400, 'INVALID_CATEGORY', 'No category with this id.');
  if (sameTitle) throw titleTaken();

  const created = await prisma.project.create({
    data: { ...project, captainId: req.volunteer.id, missions: { create: list } },
    select: CAPTAIN_VIEW,
  });
  res.status(201).json(created);
}

/** POST /projects/:id/missions: a new draft, by the captain, keeping at least half of the missions S */
export async function storeMission(req, res) {
  const project = await findProject(req.params.id, { id: true, captainId: true, missions: { select: { size: true } } });
  if (project.captainId !== req.volunteer.id) throw onlyCaptain();

  const mission = parseMission(req.body);
  if (!hasEnoughSmall([...project.missions.map((m) => m.size), mission.size])) {
    throw new ApiError(400, 'TOO_FEW_SMALL', 'At least half of the missions must stay S.');
  }
  const created = await prisma.mission.create({
    data: { ...mission, projectId: project.id },
    select: { id: true, title: true, brief: true, role: true, size: true, status: true },
  });
  res.status(201).json(created);
}

// The edit's title, category and licence against the rest of the database.
async function checkEdit(edit, project) {
  const [sameTitle, category, done] = await Promise.all([
    edit.title && prisma.project.findFirst({ where: { title: edit.title, id: { not: project.id } }, select: { id: true } }),
    edit.categoryId && prisma.category.findUnique({ where: { id: edit.categoryId } }),
    edit.license && edit.license !== project.license
      && prisma.mission.count({ where: { projectId: project.id, status: 'DONE' } }),
  ]);
  if (sameTitle) throw titleTaken();
  if (edit.categoryId && !category) throw new ApiError(400, 'INVALID_CATEGORY', 'No category with this id.');
  // Volunteers already gave their work under this licence: changing it would change their gift.
  if (done > 0) throw new ApiError(409, 'LICENSE_LOCKED', 'The licence is locked once a mission is done.');
}

/** PUT /projects/:id: the captain edits; only the fields sent change */
export async function update(req, res) {
  const project = await findProject(req.params.id, {
    id: true, captainId: true, license: true, handlesPersonalData: true, dataPolicy: true, demoUrl: true,
  });
  if (project.captainId !== req.volunteer.id) throw onlyCaptain();

  const edit = parseProjectEdit(req.body, project);
  await checkEdit(edit, project);
  res.json(await prisma.project.update({ where: { id: project.id }, data: edit, select: CAPTAIN_VIEW }));
}

/** PATCH /projects/:id/moderate: the curator publishes, pins (one at a time), verifies the demo */
export async function moderate(req, res) {
  const project = await findProject(req.params.id, { id: true, demoUrl: true, isPublished: true });
  const flags = parseModeration(req.body);
  if (flags.demoVerified && !project.demoUrl) {
    throw new ApiError(400, 'DEMO_REQUIRED', 'There is no demo to verify yet.');
  }
  // Only what the public can see goes on top of the list.
  if (flags.isPinned && !(flags.isPublished ?? project.isPublished)) {
    throw new ApiError(400, 'NOT_PUBLISHED', 'Publish the project before pinning it.');
  }
  const moderated = await prisma.$transaction(async (tx) => {
    if (flags.isPinned) {
      await tx.project.updateMany({ where: { isPinned: true, id: { not: project.id } }, data: { isPinned: false } });
    }
    return tx.project.update({ where: { id: project.id }, data: flags, select: CAPTAIN_VIEW });
  });
  res.json(moderated);
}

/** PATCH /projects/:id/captain: the curator hands a project to a trusted volunteer */
export async function handOver(req, res) {
  const project = await findProject(req.params.id, { id: true });
  const { volunteerId } = req.body ?? {};
  const heir = Number.isInteger(volunteerId)
    ? await prisma.volunteer.findUnique({ where: { id: volunteerId }, select: { id: true, trustLevel: true } })
    : null;
  if (!heir) throw new ApiError(400, 'INVALID_VOLUNTEER', 'No volunteer with this id.');
  if (heir.trustLevel < TRUSTED_LEVEL) {
    throw new ApiError(400, 'NOT_TRUSTED', 'A project goes only to a trusted volunteer.');
  }
  res.json(await prisma.project.update({ where: { id: project.id }, data: { captainId: heir.id }, select: CAPTAIN_VIEW }));
}

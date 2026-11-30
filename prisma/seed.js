import prisma from '../lib/prismaClient.js';
import { createKey, hashKey } from '../lib/keys.js';
import { DUE_HOURS, FOUNDER_TRUST_LEVEL } from '../lib/constants.js';
import { CATEGORIES, FOUNDERS, PROJECTS } from './seedData.js';

const HOUR = 60 * 60 * 1000;

// Children first: a mission points to a project, a project to a volunteer and a category.
async function clear() {
  await prisma.mission.deleteMany();
  await prisma.project.deleteMany();
  await prisma.volunteer.deleteMany();
  await prisma.category.deleteMany();
}

// Founders get a fresh key on every seed. It is printed once and only its hash is stored.
async function createFounders() {
  const keys = [];
  const ids = {};
  for (const { nickname, isCurator } of FOUNDERS) {
    const key = createKey();
    const volunteer = await prisma.volunteer.create({
      data: {
        nickname,
        nicknameKey: nickname.toLowerCase(),
        keyHash: hashKey(key),
        trustLevel: FOUNDER_TRUST_LEVEL,
        isCurator,
      },
    });
    ids[nickname] = volunteer.id;
    keys.push({ nickname, isCurator, key });
  }
  return { ids, keys };
}

// Founder missions start already taken by the captain, as in SPEC §3.
function missionData(mission, captainId, now) {
  const { title, brief, role, size, status } = mission;
  if (status !== 'TAKEN') return { title, brief, role, size, status };
  return {
    title, brief, role, size, status,
    volunteerId: captainId,
    takenAt: now,
    dueAt: new Date(now.getTime() + DUE_HOURS[size] * HOUR),
    licenseAcceptedAt: now,
  };
}

async function createProjects(categoryIds, founderIds) {
  const now = new Date();
  for (const { category, captain, missions, ...fields } of PROJECTS) {
    const captainId = founderIds[captain];
    await prisma.project.create({
      data: {
        ...fields,
        isPublished: true,
        categoryId: categoryIds[category],
        captainId,
        missions: { create: missions.map((m) => missionData(m, captainId, now)) },
      },
    });
  }
}

function printKeys(keys) {
  console.log('\nFounder keys — shown only now, copy them somewhere safe:\n');
  for (const { nickname, isCurator, key } of keys) {
    console.log(`  ${nickname.padEnd(12)} ${isCurator ? 'curator' : 'founder'}  ${key}`);
  }
  console.log('');
}

async function main() {
  await clear();

  await prisma.category.createMany({ data: CATEGORIES.map((name) => ({ name })) });
  const categories = await prisma.category.findMany();
  const categoryIds = Object.fromEntries(categories.map((c) => [c.name, c.id]));

  const { ids, keys } = await createFounders();
  await createProjects(categoryIds, ids);

  const missions = await prisma.mission.count();
  console.log(`Seeded ${categories.length} categories, ${keys.length} founders, ${PROJECTS.length} projects, ${missions} missions.`);
  printKeys(keys);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

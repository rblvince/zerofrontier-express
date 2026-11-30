import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES, FOUNDERS, PROJECTS } from '../prisma/seedData.js';
import { ROLES } from '../lib/constants.js';

const allMissions = PROJECTS.flatMap((p) => p.missions);

test('Season 1 has 4 categories, 3 projects and 18 missions, 12 of them S', () => {
  assert.equal(CATEGORIES.length, 4);
  assert.equal(PROJECTS.length, 3);
  assert.equal(allMissions.length, 18);
  assert.equal(allMissions.filter((m) => m.size === 'S').length, 12);
});

test('every project keeps at least half of its missions S', () => {
  for (const project of PROJECTS) {
    const small = project.missions.filter((m) => m.size === 'S').length;
    assert.ok(small * 2 >= project.missions.length, project.title);
  }
});

test('one curator and three founders, every captain is a founder', () => {
  assert.equal(FOUNDERS.filter((f) => f.isCurator).length, 1);
  assert.equal(FOUNDERS.filter((f) => !f.isCurator).length, 3);
  const nicknames = FOUNDERS.map((f) => f.nickname);
  for (const project of PROJECTS) assert.ok(nicknames.includes(project.captain), project.title);
});

test('projects point to a known category and an https home', () => {
  for (const project of PROJECTS) {
    assert.ok(CATEGORIES.includes(project.category), project.title);
    assert.match(project.homeUrl, /^https:\/\//);
  }
});

test('missions use fixed roles and only founder missions start taken', () => {
  for (const mission of allMissions) {
    assert.ok(ROLES.includes(mission.role), `${mission.title}: ${mission.role}`);
    assert.ok(['DRAFT', 'OPEN', 'TAKEN'].includes(mission.status), mission.title);
    assert.ok(mission.brief.length > 0, mission.title);
  }
  const taken = allMissions.filter((m) => m.status === 'TAKEN');
  assert.equal(taken.length, 3);
  assert.ok(taken.every((m) => m.size === 'M'));
});

test('a project that handles personal data has a data policy', () => {
  for (const project of PROJECTS) {
    if (project.handlesPersonalData) assert.ok(project.dataPolicy, project.title);
  }
});

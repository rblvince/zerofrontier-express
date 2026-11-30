// Shared scaffolding for the integration tests: a live server and throwaway volunteers.
// Every row a test creates carries the run's prefix, so cleanup never touches Season 1 data.
import app from '../app.js';
import prisma from '../lib/prismaClient.js';
import { createKey, hashKey } from '../lib/keys.js';

export const RUN = `t${Date.now().toString(36)}`;

export async function startServer() {
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  return { server, baseUrl: `http://localhost:${server.address().port}` };
}

/** Sends JSON and returns { status, body }; `key` goes in X-Volunteer-Key. */
export const request = (baseUrl) => async (method, path, { body, key } = {}) => {
  const headers = { 'Content-Type': 'application/json', ...(key && { 'X-Volunteer-Key': key }) };
  const res = await fetch(`${baseUrl}${path}`, { method, headers, body: body && JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
};

/** Creates a volunteer straight in the database and returns it with its clear key. */
export async function createVolunteer(name, trustLevel = 0) {
  const key = createKey();
  const nickname = `${RUN}-${name}`;
  const volunteer = await prisma.volunteer.create({
    data: { nickname, nicknameKey: nickname.toLowerCase(), keyHash: hashKey(key), trustLevel },
  });
  return { ...volunteer, key };
}

/** Removes everything this run created: projects first (missions cascade), then volunteers. */
export async function cleanup() {
  const mine = { nicknameKey: { startsWith: RUN } };
  await prisma.mission.updateMany({ where: { volunteer: mine }, data: { volunteerId: null } });
  await prisma.project.deleteMany({ where: { captain: mine } });
  await prisma.volunteer.deleteMany({ where: mine });
}

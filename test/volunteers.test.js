import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import prisma from '../lib/prismaClient.js';
import { hashKey } from '../lib/keys.js';
import { RUN, startServer, request, cleanup } from './helpers.js';

let server;
let call;

before(async () => {
  ({ server, baseUrl: call } = await startServer());
  call = request(call);
});

after(async () => {
  await cleanup();
  await prisma.$disconnect();
  server.close();
});

const signUp = (nickname) => call('POST', '/volunteers', { body: { nickname } });

test('POST /volunteers creates a newcomer and returns the key once', async () => {
  const { status, body } = await signUp(`${RUN}-Anna`);
  assert.equal(status, 201);
  assert.equal(body.nickname, `${RUN}-Anna`);
  assert.equal(body.trustLevel, 0);
  assert.match(body.key, /^[A-Za-z0-9_-]{32,}$/);

  const stored = await prisma.volunteer.findUnique({ where: { id: body.id } });
  assert.equal(stored.keyHash, hashKey(body.key));
  assert.ok(!JSON.stringify(stored).includes(body.key));
});

test('the same nickname in another case is taken: 409 NICKNAME_TAKEN', async () => {
  const { status, body } = await signUp(`${RUN}-ANNA`);
  assert.equal(status, 409);
  assert.equal(body.code, 'NICKNAME_TAKEN');
});

test('an invalid nickname is 400 INVALID_NICKNAME', async () => {
  const { status, body } = await signUp('a!');
  assert.equal(status, 400);
  assert.equal(body.code, 'INVALID_NICKNAME');
});

test('protected fields in the body are ignored', async () => {
  const { body } = await call('POST', '/volunteers', {
    body: { nickname: `${RUN}-Bold`, trustLevel: 3, isCurator: true },
  });
  const stored = await prisma.volunteer.findUnique({ where: { id: body.id } });
  assert.equal(stored.trustLevel, 0);
  assert.equal(stored.isCurator, false);
});

// Failed sign-ups do not count: two succeeded above, one more is allowed today.
test('a fourth new nickname from the same IP in a day is 429 TOO_MANY_NICKNAMES', async () => {
  assert.equal((await signUp(`${RUN}-Third`)).status, 201);
  const { status, body } = await signUp(`${RUN}-Fourth`);
  assert.equal(status, 429);
  assert.equal(body.code, 'TOO_MANY_NICKNAMES');
});

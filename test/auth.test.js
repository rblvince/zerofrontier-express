// f12: an optional password to recover a lost key (SPEC §2, "The volunteer key").
// Needs the Season 1 categories: run `pnpm prisma db seed` first.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import prisma from '../lib/prismaClient.js';
import { RUN, startServer, request, createVolunteer, cleanup } from './helpers.js';

const PASSWORD = 'keeper-of-the-light';

let server;
let call;
let anna;
let bruno;

before(async () => {
  let baseUrl;
  ({ server, baseUrl } = await startServer());
  call = request(baseUrl);
  anna = await createVolunteer('anna');
  bruno = await createVolunteer('bruno');
});

after(async () => {
  await cleanup();
  await prisma.$disconnect();
  server.close();
});

const setPassword = (who, password) => call('POST', '/me/password', { key: who.key, body: { password } });
const login = (nickname, password) => call('POST', '/login', { body: { nickname, password } });

test('setting a password needs the key and a valid password', async () => {
  assert.equal((await call('POST', '/me/password', { body: { password: PASSWORD } })).status, 401);
  const short = await setPassword(anna, 'short');
  assert.equal(short.status, 400);
  assert.equal(short.body.code, 'INVALID_PASSWORD');
});

test('/me tells whether a password is set, and never shows its hash', async () => {
  assert.equal((await call('GET', '/me', { key: anna.key })).body.volunteer.hasPassword, false);
  assert.equal((await setPassword(anna, PASSWORD)).status, 204);
  const { body } = await call('GET', '/me', { key: anna.key });
  assert.equal(body.volunteer.hasPassword, true);
  assert.ok(!JSON.stringify(body).includes('passwordHash'));
  assert.ok(!JSON.stringify(body).includes('$2'));
});

test('login with nickname and password returns a new key; the old one stops working', async () => {
  const res = await login(anna.nickname.toUpperCase(), PASSWORD);
  assert.equal(res.status, 200);
  assert.match(res.body.key, /^[A-Za-z0-9_-]{32,}$/);
  assert.notEqual(res.body.key, anna.key);
  assert.equal((await call('GET', '/me', { key: anna.key })).status, 403);
  const me = await call('GET', '/me', { key: res.body.key });
  assert.equal(me.body.volunteer.nickname, anna.nickname);
  anna = { ...anna, key: res.body.key };
});

test('a new password replaces the old one', async () => {
  assert.equal((await setPassword(anna, 'a-brand-new-light')).status, 204);
  assert.equal((await login(anna.nickname, PASSWORD)).status, 401);
  const res = await login(anna.nickname, 'a-brand-new-light');
  assert.equal(res.status, 200);
  anna = { ...anna, key: res.body.key };
});

test('a wrong password, no password set and an unknown nickname all look the same', async () => {
  const answers = await Promise.all([
    login(anna.nickname, 'not-the-password'),
    login(bruno.nickname, PASSWORD),
    login(`${RUN}-nobody`, PASSWORD),
  ]);
  for (const res of answers) {
    assert.equal(res.status, 401);
    assert.deepEqual(res.body, answers[0].body);
  }
  assert.equal(answers[0].body.code, 'INVALID_LOGIN');
  assert.equal((await call('GET', '/me', { key: bruno.key })).status, 200);
});

test('login needs both fields as text', async () => {
  const res = await call('POST', '/login', { body: { nickname: anna.nickname } });
  assert.equal(res.status, 400);
  assert.equal(res.body.code, 'INVALID_FIELD');
});

test('rotating the key removes the recovery password', async () => {
  const carla = await createVolunteer('carla');
  assert.equal((await setPassword(carla, PASSWORD)).status, 204);
  const rotated = await call('POST', '/me/rotate-key', { key: carla.key });
  assert.equal(rotated.status, 200);
  assert.equal((await call('GET', '/me', { key: rotated.body.key })).body.volunteer.hasPassword, false);
  const row = await prisma.volunteer.findUnique({ where: { id: carla.id }, select: { passwordHash: true } });
  assert.equal(row.passwordHash, null);
});

// Last: it spends what is left of the IP's five failed attempts (earlier tests used some).
test('after five failed logins the IP has to wait, even with the right password', async () => {
  const MAX_FAILURES = 5;
  let res;
  let tries = 0;
  do {
    res = await login(anna.nickname, `wrong-${tries}-password`);
    tries += 1;
  } while (res.status === 401 && tries <= MAX_FAILURES);
  assert.equal(res.status, 429);
  assert.equal(res.body.code, 'TOO_MANY_LOGINS');
  assert.ok(tries <= MAX_FAILURES, `refused only after ${tries} tries`);
  assert.equal((await login(anna.nickname, 'a-brand-new-light')).status, 429);
});

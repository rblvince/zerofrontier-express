import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import app from '../app.js';
import ApiError from '../lib/ApiError.js';
import errorHandler from '../middlewares/errorHandler.js';
import notFound from '../middlewares/notFound.js';

// A tiny app that throws on purpose, wired with the same two middlewares as app.js.
const thrower = express();
thrower.get('/api-error', () => {
  throw new ApiError(409, 'MISSION_TAKEN', 'Someone took this mission first.');
});
thrower.get('/async-api-error', async () => {
  throw new ApiError(403, 'SIZE_LOCKED');
});
thrower.get('/crash', () => {
  throw new Error('db password is hunter2');
});
thrower.use(notFound);
thrower.use(errorHandler);

const servers = [];
const urls = {};

const start = async (name, target) => {
  const server = target.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  servers.push(server);
  urls[name] = `http://localhost:${server.address().port}`;
};

before(async () => {
  await start('app', app);
  await start('thrower', thrower);
});

after(() => servers.forEach((s) => s.close()));

test('unknown routes answer JSON 404 with a code', async () => {
  const res = await fetch(`${urls.app}/movies`);
  assert.equal(res.status, 404);
  const body = await res.json();
  assert.equal(body.code, 'NOT_FOUND');
  assert.ok(body.message);
});

test('malformed JSON bodies answer 400 INVALID_JSON', async () => {
  const res = await fetch(`${urls.app}/volunteers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{ "nickname": ',
  });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).code, 'INVALID_JSON');
});

test('an ApiError keeps its status, code and message', async () => {
  const res = await fetch(`${urls.thrower}/api-error`);
  assert.equal(res.status, 409);
  assert.deepEqual(await res.json(), { code: 'MISSION_TAKEN', message: 'Someone took this mission first.' });
});

test('an ApiError thrown in an async handler is caught too, with a default message', async () => {
  const res = await fetch(`${urls.thrower}/async-api-error`);
  assert.equal(res.status, 403);
  const body = await res.json();
  assert.equal(body.code, 'SIZE_LOCKED');
  assert.ok(body.message.length > 0);
});

test('unexpected errors answer 500 without leaking details', async () => {
  const res = await fetch(`${urls.thrower}/crash`);
  assert.equal(res.status, 500);
  const body = await res.json();
  assert.equal(body.code, 'INTERNAL_ERROR');
  assert.doesNotMatch(body.message, /hunter2/);
});

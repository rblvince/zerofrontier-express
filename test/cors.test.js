// The browser only hands the answer to the page if the API names its origin (SPEC §7, traps).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

const FRONTEND = 'http://localhost:5173';
let server;
let baseUrl;

before(async () => {
  process.env.FRONTEND_URL = FRONTEND;
  const { default: app } = await import('../app.js');
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://localhost:${server.address().port}`;
});

after(() => server.close());

test('a read from the frontend gets its origin back', async () => {
  const res = await fetch(`${baseUrl}/`, { headers: { Origin: FRONTEND } });
  assert.equal(res.headers.get('access-control-allow-origin'), FRONTEND);
});

test('the preflight of a write lets the volunteer key through', async () => {
  const res = await fetch(`${baseUrl}/missions/1/take`, {
    method: 'OPTIONS',
    headers: {
      Origin: FRONTEND,
      'Access-Control-Request-Method': 'PATCH',
      'Access-Control-Request-Headers': 'content-type,x-volunteer-key',
    },
  });
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('access-control-allow-origin'), FRONTEND);
  assert.match(res.headers.get('access-control-allow-headers'), /X-Volunteer-Key/i);
  assert.match(res.headers.get('access-control-allow-methods'), /PATCH/);
});

// The header names the frontend whoever asks: another site's browser sees a different origin and drops the answer.
test('any other origin is never named', async () => {
  const res = await fetch(`${baseUrl}/`, { headers: { Origin: 'https://elsewhere.example' } });
  assert.equal(res.headers.get('access-control-allow-origin'), FRONTEND);
});

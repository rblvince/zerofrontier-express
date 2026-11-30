import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import app from '../app.js';

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://localhost:${server.address().port}`;
});

after(() => server.close());

const call = (method, path) => fetch(`${baseUrl}${path}`, { method });

test('home answers with the motto', async () => {
  const res = await call('GET', '/');
  assert.equal(res.status, 200);
  assert.match(await res.text(), /Zero Frontier/);
});

// Every EXAM route of SPEC §5 up to f8, grouped by the router that owns it.
const routes = [
  ['GET', '/categories'],
  ['GET', '/projects'],
  ['GET', '/projects/7'],
  ['GET', '/projects/7/missions'],
  ['GET', '/projects/7/credits'],
  ['POST', '/projects'],
  ['POST', '/projects/7/missions'],
  ['PUT', '/projects/7'],
  ['PATCH', '/projects/7/moderate'],
  ['PATCH', '/projects/7/captain'],
  ['PATCH', '/missions/7/open'],
  ['PATCH', '/missions/7/take'],
  ['PATCH', '/missions/7/deliver'],
  ['PATCH', '/missions/7/release'],
  ['PATCH', '/missions/7/review'],
  ['POST', '/volunteers'],
  ['GET', '/me'],
  ['POST', '/me/rotate-key'],
];

for (const [method, path] of routes) {
  test(`${method} ${path} is wired`, async () => {
    const res = await call(method, path);
    assert.equal(res.status, 200);
    assert.ok((await res.text()).length > 0);
  });
}

test('route params reach the handler', async () => {
  const res = await call('GET', '/projects/42');
  assert.match(await res.text(), /42/);
});

test('unknown routes are 404', async () => {
  const res = await call('GET', '/movies');
  assert.equal(res.status, 404);
});

test('JSON bodies are parsed', async () => {
  const res = await fetch(`${baseUrl}/volunteers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nickname: 'mara' }),
  });
  assert.match(await res.text(), /mara/);
});

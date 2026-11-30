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

// EXAM routes of SPEC §5 still waiting for their stage (f8). The routes of f6 and f7
// have their own tests on real data (projects, volunteers, flow).
const routes = [
  ['PUT', '/projects/7'],
  ['PATCH', '/projects/7/moderate'],
  ['PATCH', '/projects/7/captain'],
  ['PATCH', '/missions/7/deliver'],
  ['PATCH', '/missions/7/release'],
  ['PATCH', '/missions/7/review'],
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
  const res = await call('PUT', '/projects/42');
  assert.match(await res.text(), /42/);
});

test('unknown routes are 404', async () => {
  const res = await call('GET', '/movies');
  assert.equal(res.status, 404);
});

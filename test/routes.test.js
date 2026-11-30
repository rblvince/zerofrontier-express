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

// Every EXAM route that writes, or reads private data, asks for a volunteer key first.
// What each one does with the key is tested on real data (flow, review, curator).
const keyed = [
  ['GET', '/me'],
  ['POST', '/me/rotate-key'],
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
];

for (const [method, path] of keyed) {
  test(`${method} ${path} needs a key: 401 KEY_REQUIRED`, async () => {
    const res = await call(method, path);
    assert.equal(res.status, 401);
    assert.equal((await res.json()).code, 'KEY_REQUIRED');
  });
}

test('unknown routes are 404', async () => {
  const res = await call('GET', '/movies');
  assert.equal(res.status, 404);
});

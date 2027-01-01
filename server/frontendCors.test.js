import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import { frontendCors } from './src/config/frontendCors.js';

test('CORS requires one explicit frontend origin at startup', () => {
  for (const value of [undefined, '', '*', 'https://*.example.org', 'file:///tmp',
    'https://example.org/api', 'https://a.example.org,https://b.example.org']) {
    assert.throws(() => frontendCors(value), /CLIENT_URL/);
  }
  assert.doesNotThrow(() => frontendCors('http://localhost:3000'));
});

test('CORS permits only the configured origin and exposes Retry-After', async t => {
  const site = 'https://app.example.org';
  const app = express();
  app.use(frontendCors(site + '/'));
  app.post('/test', (req, res) => res.set('Retry-After', '900').sendStatus(429));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const endpoint = 'http://127.0.0.1:' + server.address().port + '/test';
  for (const origin of [site, site + '.other.org', 'null', 'http://localhost:3000', undefined]) {
    const headers = origin ? { Origin: origin } : {};
    const allowed = origin === site ? site : null;
    const preflight = await fetch(endpoint, {
      method: 'OPTIONS',
      headers: { ...headers, 'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'authorization,content-type' },
    });
    assert.equal(preflight.headers.get('access-control-allow-origin'), allowed);
    if (allowed) {
      assert.equal(preflight.status, 204);
      assert.match(preflight.headers.get('access-control-allow-headers'), /authorization/i);
    }
    const res = await fetch(endpoint, { method: 'POST', headers });
    assert.equal(res.status, 429);
    assert.equal(res.headers.get('access-control-allow-origin'), allowed);
    assert.match(res.headers.get('vary'), /Origin/i);
    if (allowed) {
      assert.equal(res.headers.get('access-control-expose-headers'), 'Retry-After');
      assert.equal(res.headers.get('retry-after'), '900');
    }
  }
});

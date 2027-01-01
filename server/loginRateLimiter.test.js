import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { EventEmitter, once } from 'node:events';
import express from 'express';
import mongoose from 'mongoose';
import { classifyAddress, configureRenderProxy, trustRenderProxy } from './src/config/renderProxy.js';
import { frontendCors } from './src/config/frontendCors.js';
import { checkLoginLimit, createLoginLimits } from './src/middleware/loginRateLimiter.js';
import User from './src/models/User.js';
import auth from './src/routes/authRoutes.js';

test('Render trust stops at the client and ignores extra forwarded addresses', () => {
  assert.equal(trustRenderProxy('10.0.0.1', 0), true);
  assert.equal(trustRenderProxy('8.8.8.8', 0), false);
  assert.equal(trustRenderProxy('198.41.128.1', 1), true);
  assert.equal(trustRenderProxy('2606:4700::1', 1), true);
  assert.equal(trustRenderProxy('192.0.2.2', 1), false);
  assert.equal(trustRenderProxy('10.0.0.1', 1), false);
  assert.equal(trustRenderProxy('198.41.128.1', 2), false);
});

test('Render selects the visitor only through the expected proxy chain', async t => {
  const app = express();
  configureRenderProxy(app);
  app.get('/', (req, res) => res.json({ ip: req.ip, ips: req.ips }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  async function resolve(chain, connectingIp) {
    const headers = chain ? { 'X-Forwarded-For': chain } : {};
    if (connectingIp) headers['CF-Connecting-IP'] = connectingIp;
    const result = await fetch('http://127.0.0.1:' + server.address().port, { headers });
    return result.json();
  }
  const hops = ['8.8.8.8', '198.41.128.1', '10.0.1.5'];
  assert.deepEqual(await resolve(hops.join(', ')), { ip: hops[0], ips: hops });
  assert.equal((await resolve(hops.join(', '), '::ffff:8.8.8.8')).ip, hops[0]);
  assert.equal((await resolve(hops.join(', '), '8.8.4.4')).ip, hops[2]);
  assert.deepEqual(await resolve('192.0.2.1, ' + hops.join(', ')), { ip: hops[0], ips: hops });
  const v6 = '2001:4860:4860::8888';
  assert.equal((await resolve(v6 + ', 2606:4700::1, 172.16.0.5')).ip, v6);
  assert.equal((await resolve('8.8.8.8, 198.41.128.1')).ip, '8.8.8.8');
  assert.equal((await resolve('8.8.8.8, 10.0.1.5')).ip, '10.0.1.5');
  assert.equal((await resolve('8.8.8.8, 192.0.2.2, 10.0.1.5')).ip, '10.0.1.5');
  assert.equal((await resolve('unknown, 198.41.128.1, 10.0.1.5')).ip, '10.0.1.5');
  assert.equal((await resolve('8.8.8.8, 198.41.128.1, 10.0.1.5, 10.0.1.6')).ip, '10.0.1.6');
  assert.equal((await resolve()).ip, '127.0.0.1');
});

test('login diagnostics classify forwarded network ranges without granting trust', () => {
  assert.equal(classifyAddress('198.41.128.1'), 'cloudflare');
  assert.equal(classifyAddress('2606:4700::1'), 'cloudflare');
  assert.equal(classifyAddress('::ffff:10.0.0.2'), 'private');
  assert.equal(classifyAddress('fc00::1'), 'uniqueLocal');
  assert.equal(classifyAddress('8.8.8.8'), 'unicast');
  assert.equal(classifyAddress('127.0.0.1'), 'loopback');
  assert.equal(classifyAddress('unknown'), 'invalid');
});

test('login diagnostics are opt-in and report only safe fields on completion', async t => {
  const previous = {
    LOGIN_DIAGNOSTICS: process.env.LOGIN_DIAGNOSTICS,
    JWT_SECRET: process.env.JWT_SECRET,
    RENDER_INSTANCE_ID: process.env.RENDER_INSTANCE_ID,
  };
  t.after(() => {
    for (const name of Object.keys(previous)) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  });
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  process.env.RENDER_INSTANCE_ID = 'test-instance-1';
  const limiter = { points: 5, get: async () => null };
  const requestHeaders = {
    'rndr-id': 'abc12345-6789',
    'x-forwarded-for': '::ffff:192.0.2.1, 198.41.128.1',
  };
  const req = {
    ip: '192.0.2.1', ips: ['192.0.2.1', '198.41.128.1'],
    socket: { remoteAddress: '10.0.0.1' },
    body: { email: 'sample@example.org', password: 'test-only-password' },
    app: { locals: { loginLimits: { pair: limiter, ip: limiter } } },
    get: name => requestHeaders[name],
  };
  const log = t.mock.method(console, 'log', () => {});
  async function complete(status) {
    const res = new EventEmitter();
    const headers = new Map();
    res.set = (name, value) => headers.set(name, value);
    res.getHeader = name => headers.get(name);
    res.status = code => { res.statusCode = code; return res; };
    res.json = () => {};
    limiter.get = async () => status === 429
      ? { remainingPoints: 0, consumedPoints: 6, msBeforeNext: 899500 }
      : null;
    const before = log.mock.callCount();
    let passed = false;
    await checkLoginLimit(req, res, err => {
      if (err) throw err;
      passed = true;
    });
    assert.equal(passed, status !== 429);
    assert.equal(log.mock.callCount(), before);
    if (passed) res.statusCode = status;
    res.emit('finish');
  }
  delete process.env.LOGIN_DIAGNOSTICS;
  await complete(200);
  process.env.LOGIN_DIAGNOSTICS = 'false';
  await complete(401);
  assert.equal(log.mock.callCount(), 0);
  process.env.LOGIN_DIAGNOSTICS = 'true';
  await complete(401);
  await complete(429);
  process.env.RENDER_INSTANCE_ID = 'test-instance-2';
  requestHeaders['rndr-id'] = req.body.email;
  requestHeaders['x-forwarded-for'] = '192.0.2.2, '.repeat(7) + req.body.email + ', 2001:db8::1';
  req.ip = '2001:db8::1';
  req.ips = [req.ip];
  await complete(200);
  delete process.env.RENDER_INSTANCE_ID;
  delete requestHeaders['x-forwarded-for'];
  req.ips = [];
  req.socket.remoteAddress = req.ip;
  await complete(200);
  assert.equal(log.mock.callCount(), 4);
  const entries = log.mock.calls.map(({ arguments: args }) => {
    assert.equal(args[0], 'LOGIN_DIAGNOSTIC');
    const entry = JSON.parse(args[1]);
    assert.deepEqual(Object.keys(entry).sort(),
      ['accountIpId', 'clientId', 'forwardedCount', 'forwardedIds', 'forwardedTypes', 'instanceId', 'ipVersion',
        'proxyCount', 'requestId', 'retryAfter', 'socketId', 'status', 'timestamp']);
    assert.match(entry.clientId, /^[0-9a-f]{12}$/);
    assert.match(entry.accountIpId, /^[0-9a-f]{12}$/);
    assert.match(entry.socketId, /^[0-9a-f]{12}$/);
    for (const id of [entry.instanceId, ...entry.forwardedIds]) {
      if (id !== null) assert.match(id, /^[0-9a-f]{12}$/);
    }
    assert.ok(Number.isFinite(Date.parse(entry.timestamp)));
    return entry;
  });
  assert.deepEqual(entries.map(e => e.status), [401, 429, 200, 200]);
  assert.deepEqual(entries.map(e => e.retryAfter), [null, '900', null, null]);
  assert.deepEqual(entries.map(e => e.ipVersion), ['IPv4', 'IPv4', 'IPv6', 'IPv6']);
  assert.deepEqual(entries.map(e => e.proxyCount), [2, 2, 1, 0]);
  assert.deepEqual(entries.map(e => e.forwardedCount), [2, 2, 9, 0]);
  assert.deepEqual(entries[0].forwardedTypes, ['reserved', 'cloudflare']);
  assert.deepEqual(entries[1].forwardedTypes, entries[0].forwardedTypes);
  assert.equal(entries[2].forwardedTypes.length, 8);
  assert.deepEqual(entries[2].forwardedTypes.slice(-2), ['invalid', 'reserved']);
  assert.deepEqual(entries[3].forwardedTypes, []);
  assert.equal(entries[0].forwardedIds[0], entries[0].clientId);
  assert.notEqual(entries[0].forwardedIds[1], entries[0].clientId);
  assert.equal(entries[2].forwardedIds.length, 8);
  assert.deepEqual(entries[2].forwardedIds.slice(-2), [null, entries[2].clientId]);
  assert.deepEqual(entries[3].forwardedIds, []);
  assert.equal(entries[3].socketId, entries[3].clientId);
  assert.ok(entries[0].instanceId && entries[2].instanceId);
  assert.equal(entries[0].instanceId, entries[1].instanceId);
  assert.notEqual(entries[0].instanceId, entries[2].instanceId);
  assert.equal(entries[3].instanceId, null);
  assert.equal(entries[0].requestId, 'abc12345-6789');
  assert.equal(entries[2].requestId, null);
  assert.equal(entries[0].clientId, entries[1].clientId);
  assert.equal(entries[0].accountIpId, entries[1].accountIpId);
});

const uri = process.env.MONGODB_TEST_URI;
test('login throttling with isolated MongoDB counters', { skip: !uri && 'Set MONGODB_TEST_URI' }, async t => {
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  const dbName = 'login_test_' + new mongoose.Types.ObjectId();
  await mongoose.connect(uri, { dbName });
  const db = mongoose.connection.db;
  t.after(async () => {
    try {
      if (mongoose.connection.name === dbName) await db.dropDatabase();
    } finally {
      await mongoose.disconnect();
    }
  });
  const app = express();
  configureRenderProxy(app);
  const origin = 'https://app.example.org';
  app.use(frontendCors(origin));
  app.locals.loginLimits = await createLoginLimits(db);
  app.use(express.json(), auth);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());

  const password = randomBytes(18).toString('hex');
  const email = 'sample@example.org';
  await User.create({ name: 'Local test', email, password, isDemo: true });
  const counters = db.collection('login_attempts');
  const pair = { key: /^pair:/ };
  const ip = { key: /^ip:/ };
  const login = async (body, address = '192.0.2.1') => {
    const res = await fetch('http://127.0.0.1:' + server.address().port + '/login', {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', 'X-Forwarded-For': address },
      body: JSON.stringify(body),
    });
    const result = await res.json();
    if (res.status === 429) {
      assert.equal(res.headers.get('access-control-allow-origin'), origin);
      assert.equal(res.headers.get('access-control-expose-headers'), 'Retry-After');
      assert.equal(result.code, 'LOGIN_RATE_LIMITED');
      assert.equal(res.headers.get('Retry-After'), String(result.retryAfter));
      assert.match(result.message, /Too many login attempts/);
      assert.equal(result.data, undefined);
    }
    return { status: res.status, result };
  };
  const failure = { email, password: 'wrong' };

  await t.test('15 visitors sharing a demo account retain separate limits across rotating proxies', async () => {
    const route = (visitor, alternate) => alternate
      ? '::ffff:8.8.8.' + visitor + ', 172.64.0.5, 10.0.2.2'
      : '8.8.8.' + visitor + ', 198.41.128.1, 10.0.1.5';
    for (let visitor = 1; visitor <= 15; visitor++) {
      assert.equal((await login(failure, route(visitor, false))).status, 401);
      assert.equal((await login(failure, route(visitor, true))).status, 401);
    }
    assert.equal(await counters.countDocuments({ ...ip, points: 2 }), 15);
    assert.equal(await counters.countDocuments({ ...pair, points: 2 }), 15);
    for (let i = 0; i < 3; i++) {
      assert.equal((await login(failure, route(1, i % 2))).status, 401);
    }
    const blocked = await login({ email, password }, route(1, true));
    assert.equal(blocked.status, 429);
    assert.equal(blocked.result.retryAfter, 900);
    assert.equal((await login({ email, password }, route(2, true))).status, 200);
    assert.equal((await login({ email, password }, route(1, false))).status, 429);
  });

  await t.test('malformed requests do not count, success clears only the matching pair', async () => {
    await counters.deleteMany({});
    assert.equal((await login({ email: ' ', password })).status, 400);
    assert.equal(await counters.countDocuments(), 0);
    assert.equal((await login(failure)).status, 401);
    assert.equal((await login({ ...failure, email: 'missing@example.org' })).status, 401);
    assert.equal((await login({ email: '  SAMPLE@EXAMPLE.ORG  ', password })).status, 200);
    assert.equal(await counters.countDocuments(pair), 1);
    assert.equal((await counters.findOne(ip)).points, 2);
    assert.equal((await counters.indexes()).some(i => i.expireAfterSeconds === 0), true);
  });

  await t.test('five failures then a persistent 15-minute block, isolated by IP and email', async () => {
    await counters.deleteMany({});
    for (let i = 0; i < 5; i++) {
      const address = i % 2 ? '192.0.2.1, 198.41.128.1' : '::ffff:192.0.2.1';
      assert.equal((await login(failure, address)).status, 401);
    }
    const row = await counters.findOne(pair);
    assert.equal(row.points, 5);
    assert.ok(!row.key.includes(email) && !row.key.includes('192.0.2.1'));
    // Simulate an almost expired counting window. The cooldown starts separately.
    await counters.updateOne(pair, { $set: { expire: new Date(Date.now() + 60000) } });
    const blocked = await login({ email, password });
    assert.equal(blocked.status, 429);
    assert.equal(blocked.result.retryAfter, 900);
    assert.equal((await login({ email, password }, '192.0.2.2')).status, 200);
    assert.equal((await login({ ...failure, email: 'other@example.org' })).status, 401);

    app.locals.loginLimits = await createLoginLimits(db);
    const expire = new Date(Date.now() + 45000);
    await counters.updateOne({ _id: row._id }, { $set: { expire } });
    const retry = await login({ email, password });
    assert.equal(retry.status, 429);
    assert.ok(retry.result.retryAfter > 0 && retry.result.retryAfter <= 45);
    assert.deepEqual((await counters.findOne({ _id: row._id })).expire, expire);
    await counters.updateOne({ _id: row._id }, { $set: { expire: new Date(0) } });
    assert.equal((await login({ email, password })).status, 200);
  });

  await t.test('IP limit covers different emails and expires without a successful login', async () => {
    await counters.deleteMany({});
    await login({ ...failure, email: 'missing@example.org' });
    await counters.updateOne(ip, { $set: { points: 29 } });
    assert.equal((await login({ ...failure, email: 'another@example.org' })).status, 401);
    assert.equal((await login({ email, password })).status, 429);
    assert.equal((await login({ email, password }, '192.0.2.3')).status, 200);
    await counters.updateMany({}, { $set: { expire: new Date(0) } });
    assert.equal((await login(failure)).status, 401);
    assert.equal((await counters.findOne(ip)).points, 1);
  });
});

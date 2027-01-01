import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import express from 'express';
import mongoose from 'mongoose';
import { trustRenderProxy } from './src/config/renderProxy.js';
import { createLoginLimits } from './src/middleware/loginRateLimiter.js';
import User from './src/models/User.js';
import auth from './src/routes/authRoutes.js';

test('Render trust stops at the client and ignores extra forwarded addresses', () => {
  assert.equal(trustRenderProxy('10.0.0.1', 0), true);
  assert.equal(trustRenderProxy('198.41.128.1', 1), true);
  assert.equal(trustRenderProxy('2606:4700::1', 1), true);
  assert.equal(trustRenderProxy('192.0.2.2', 1), false);
  assert.equal(trustRenderProxy('198.41.128.1', 2), false);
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
  app.set('trust proxy', trustRenderProxy);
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
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': address },
      body: JSON.stringify(body),
    });
    const result = await res.json();
    if (res.status === 429) {
      assert.equal(result.code, 'LOGIN_RATE_LIMITED');
      assert.equal(res.headers.get('Retry-After'), String(result.retryAfter));
      assert.match(result.message, /Too many login attempts/);
      assert.equal(result.data, undefined);
    }
    return { status: res.status, result };
  };
  const failure = { email, password: 'wrong' };

  await t.test('malformed requests do not count, success clears only the matching pair', async () => {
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

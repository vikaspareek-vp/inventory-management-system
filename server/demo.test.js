import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import express from 'express';
import mongoose from 'mongoose';
import User from './src/models/User.js';
import Activity from './src/models/Activity.js';
import InventoryLog from './src/models/InventoryLog.js';
import Category from './src/models/Category.js';
import { configureDemo } from './src/configureDemo.js';
import { createLoginLimits } from './src/middleware/loginRateLimiter.js';
import auth from './src/routes/authRoutes.js';
import inventory from './src/routes/inventoryRoutes.js';
import categories from './src/routes/categoryRoutes.js';

const uri = process.env.MONGODB_TEST_URI;
const demoRestriction = {
  success: false,
  code: 'DEMO_ACCOUNT_RESTRICTED',
  message: 'This action is blocked for demo accounts.',
};
test('shared accounts and private administration', { skip: !uri && 'Set MONGODB_TEST_URI' }, async t => {
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  const dbName = 'demo_test_' + new mongoose.Types.ObjectId();
  await mongoose.connect(uri, { dbName });
  t.after(async () => {
    try {
      if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
    }
  });
  const app = express();
  app.locals.loginLimits = await createLoginLimits(mongoose.connection.db);
  app.use(express.json());
  app.use('/auth', auth);
  app.use('/inventory', inventory);
  app.use('/categories', categories);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  async function request(method, path, token, body, status = 200) {
    const r = await fetch('http://127.0.0.1:' + server.address().port + path, {
      method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    assert.equal(r.status, status, method + ' ' + path);
    return r.json();
  }
  const password = randomBytes(16).toString('hex');
  const accounts = await User.create(['admin', 'admin', 'manager', 'staff'].map((role, i) => ({
    email: i + '@example.org', name: i ? 'Demo ' + i : 'Private Owner', role, password,
    mustChangePassword: i === 3,
  })));
  const [owner, admin, manager, staff] = accounts;
  const emails = accounts.map(u => u.email);
  const login = async email => (await request('POST', '/auth/login', null, { email, password })).data;
  await User.collection.updateMany({}, { $unset: { isDemo: '' } });
  await User.collection.updateOne({ _id: admin._id }, { $unset: { sessionVersion: '', status: '' } });
  const old = await login(admin.email);
  const privateToken = (await login(owner.email)).token;
  await assert.rejects(configureDemo([emails[0], emails[1], emails[3], emails[2]]));
  assert.equal(await User.countDocuments({ isDemo: { $exists: true } }), 0);
  assert.equal(await configureDemo(emails), 3);
  await request('GET', '/auth/me', old.token, undefined, 401);
  const demo = await login(admin.email);
  assert.equal(await configureDemo(emails), 0);
  assert.equal((await request('GET', '/auth/me', demo.token)).data.isDemo, true);
  assert.equal((await request('GET', '/auth/me', privateToken)).data.isDemo, false);

  await t.test('all demo roles cannot modify profiles or passwords', async () => {
    for (const user of [admin, manager, staff]) {
      const current = await login(user.email);
      assert.equal(current.isDemo, true);
      assert.equal(current.mustChangePassword, false);
      for (const path of ['/auth/profile', '/auth/change-password']) {
        const result = await request('PUT', path, current.token, {
          name: 'Changed', currentPassword: password, newPassword: 'Changed123', isDemo: false,
        }, 403);
        assert.deepEqual(result, demoRestriction);
      }
      assert.equal((await login(user.email)).name, user.name);
    }
  });

  await t.test('demo admin can read only shared users and cannot manage accounts', async () => {
    const data = (await request('GET', '/auth/users', demo.token)).data;
    assert.deepEqual(data.map(u => u.email).sort(), emails.slice(1));
    for (const action of ['create','edit','disable','enable','reset','delete']) {
      const result = await request(action === 'create' ? 'POST' : 'PATCH',
        action === 'create' ? '/auth/users' : '/auth/users/' + staff.id, demo.token,
        { action, password, isDemo: false }, 403);
      assert.deepEqual(result, demoRestriction);
    }
    assert.equal(await User.countDocuments(), 4);
    assert.equal((await User.findById(staff.id)).status, 'active');
  });

  await t.test('private admin can reset a demo password without forcing a change', async () => {
    await request('PATCH', '/auth/users/' + staff.id, privateToken, { action: 'reset', password });
    assert.equal((await login(staff.email)).mustChangePassword, false);
    const result = await request('PUT', '/auth/profile', privateToken, { name: owner.name, isDemo: true });
    assert.equal(result.data.isDemo, false);
  });

  await t.test('private actors stay hidden across history, reports, inventory and archives', async () => {
    const item = await Category.create({ name: 'Item', isArchived: true, archivedBy: owner._id });
    await Activity.create({ actorId: owner._id, actor: owner.name, action: 'Archived', detail: owner.email });
    await Activity.create({ actorId: admin._id, actor: admin.name, action: 'Added product' });
    await InventoryLog.create({ product: new mongoose.Types.ObjectId(), type: 'add', quantity: 3,
      previousQuantity: 0, newQuantity: 3, user: owner._id, actorName: owner.name, actorRole: owner.role });
    for (const path of ['/auth/users/history', '/inventory/report', '/inventory/logs',
      '/categories?archived=true', '/categories/' + item.id]) {
      const response = JSON.stringify(await request('GET', path, demo.token));
      for (const value of [owner.id, owner.email, owner.name]) assert.ok(!response.includes(value), path);
    }
    assert.equal((await request('GET', '/inventory/logs', demo.token)).data[0].actorName, 'Private user');
    assert.equal((await request('GET', '/inventory/logs', privateToken)).data[0].actorName, owner.name);
    assert.equal((await request('GET', '/auth/users/history', demo.token)).data[0].actor, admin.name);
  });
});

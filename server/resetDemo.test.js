import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { generateKeyPair, SignJWT } from 'jose';
import mongoose from 'mongoose';
import { activateDemo, resetDemo } from './src/resetDemo.js';
import { verifyWorkflow } from './src/routes/demoReset.js';
import { buildDemo } from './src/data/buildDemo.js';
import { getInventoryReport } from './src/controllers/inventoryController.js';
import User from './src/models/User.js';
import Product from './src/models/Product.js';
import InventoryLog from './src/models/InventoryLog.js';
import Category from './src/models/Category.js';
import Supplier from './src/models/Supplier.js';
import Activity from './src/models/Activity.js';

const roles = ['admin', 'manager', 'staff'];
const accounts = roles.map(role => ({ name: role, role, isDemo: true, email: role + '@example.org' }));
const counts = { categories: 10, suppliers: 12, products: 45, inventorylogs: 190, activities: 54 };

test('sample inventory and stock history reconcile', () => {
  const users = Object.fromEntries(accounts.map(u => [u.role, { ...u, _id: new mongoose.Types.ObjectId() }]));
  const now = new Date('2027-02-28T18:31:00Z');
  const data = buildDemo(users, now);
  for (const [key, count] of Object.entries(counts)) assert.equal(data[key].length, count);
  const active = data.products.filter(p => !p.isArchived);
  assert.equal(active.length, 40);
  assert.equal(active.filter(p => p.quantity > p.lowStockThreshold).length, 28);
  assert.equal(active.filter(p => p.quantity === 0).length, 4);
  assert.equal(new Set(data.products.map(p => p.sku)).size, 45);
  assert.equal(data.categories.filter(c => !c.isArchived).length, 8);
  assert.equal(data.suppliers.filter(s => !s.isArchived).length, 10);
  assert.equal(data.inventorylogs.filter(l => l.reason === 'Opening Stock').length, 40);
  assert.equal(data.inventorylogs.filter(l => l.type === 'remove').length, 80);
  for (const p of active) {
    assert.ok(data.categories.some(c => c._id.equals(p.category) && !c.isArchived));
    assert.ok(data.suppliers.some(s => s._id.equals(p.supplier) && !s.isArchived));
    const history = data.inventorylogs.filter(l => l.product.equals(p._id));
    let balance = 0;
    let last = now.getTime() - 30 * 86400000;
    for (const entry of history) {
      assert.ok(entry.createdAt > last && entry.createdAt <= now);
      last = entry.createdAt;
      assert.equal(entry.previousQuantity, balance);
      balance += entry.type === 'add' ? entry.quantity : -entry.quantity;
      assert.ok(balance >= 0 && entry.quantity > 0);
      assert.equal(entry.newQuantity, balance);
    }
    assert.equal(balance, p.quantity);
  }
});

test('only the trusted workflow, repository, branch, audience and events qualify', async () => {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const issue = changes => new SignJWT({
    repository_id: '1377529848', repository_owner_id: '197403878', ref: 'refs/heads/main',
    workflow_ref: 'vikaspareek-vp/inventory-management-system/.github/workflows/reset-demo.yml@refs/heads/main',
    event_name: 'schedule', run_id: '42', aud: 'inventory-demo-reset-1377529848', ...changes,
  }).setProtectedHeader({ alg: 'RS256' }).setIssuedAt().setExpirationTime('4m')
    .setIssuer('https://token.actions.githubusercontent.com').sign(privateKey);
  assert.deepEqual(await verifyWorkflow(await issue({}), publicKey), { event: 'schedule', runId: '42' });
  for (const mismatch of [{ repository_id: '0' }, { repository_owner_id: '0' }, { workflow_ref: 'wrong' },
    { ref: 'refs/heads/topic' }, { event_name: 'pull_request' }, { aud: 'different-service' }]) {
    await assert.rejects(verifyWorkflow(await issue(mismatch), publicKey));
  }
});

const uri = process.env.MONGODB_TEST_URI;
test('demo activation, backup, reports, rollback and daily reset', { skip: !uri && 'Set MONGODB_TEST_URI' }, async t => {
  const dbName = 'reset_test_' + new mongoose.Types.ObjectId();
  await mongoose.connect(uri, { dbName });
  const dir = await mkdtemp(join(tmpdir(), 'inventory-test-'));
  t.after(async () => {
    try {
      if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
      for (const file of await readdir(dir)) await unlink(join(dir, file));
      await rmdir(dir);
    }
  });
  const scheduled = { event: 'schedule', runId: '201' };
  await assert.rejects(resetDemo(scheduled), /not enabled/);
  const location = pathToFileURL(dir + '/');
  await assert.rejects(activateDemo(location), /demo account/);
  await Promise.all([User, Category, Supplier, Product, InventoryLog, Activity].map(Model => Model.init()));
  await User.create([...accounts, { email: 'owner@example.org', name: 'Owner', role: 'admin' }]
    .map(u => ({ ...u, password: 'OnlyForTests', history: [{ action: 'create' }] })));
  const users = () => User.collection.find().sort({ _id: 1 }).toArray();
  const original = await users();
  await Category.create({ name: 'Previous stock' });
  assert.deepEqual(await activateDemo(location), counts);
  const [file] = await readdir(dir);
  const snapshot = mongoose.mongo.BSON.EJSON.parse(await readFile(join(dir, file), 'utf8'));
  assert.equal(snapshot.categories[0].name, 'Previous stock');
  assert.equal(snapshot.users, undefined);
  await assert.rejects(activateDemo(location), /Already configured/);
  const initial = await Product.findOne({ isArchived: false });
  assert.equal(initial.__v, 0);
  assert.equal(await InventoryLog.countDocuments({ createdAt: { $lt: new Date(Date.now() - 86400000) } }) > 0, true);
  for (const period of ['day', 'week', 'month']) {
    let summary;
    await getInventoryReport({ query: { period } }, { json: result => { summary = result.data.summary; } }, err => { throw err; });
    assert.equal(summary.totalProducts, 40);
    assert.equal(summary.lowStockCount, 8);
    assert.equal(summary.outOfStockCount, 4);
    assert.ok(summary.stockAdded && summary.stockRemoved);
  }
  await Product.updateOne({ _id: initial._id }, { $set: { quantity: 999 } });
  const tomorrow = new Date(Date.now() + 86400000);
  assert.equal((await resetDemo(scheduled)).status, 'already reset');
  assert.equal((await resetDemo({ event: 'push', runId: '1' }, tomorrow)).status, 'ready');
  const failure = t.mock.method(Activity, 'insertMany', async () => { throw new Error('forced failure'); });
  await assert.rejects(resetDemo(scheduled, tomorrow), /forced failure/);
  failure.mock.restore();
  assert.equal((await Product.findById(initial._id)).quantity, 999);
  assert.deepEqual((await resetDemo(scheduled, tomorrow)).counts, counts);
  assert.equal(await Product.countDocuments({ quantity: 999 }), 0);
  assert.equal((await resetDemo(scheduled, tomorrow)).status, 'already reset');
  assert.deepEqual((await resetDemo({ event: 'workflow_dispatch', runId: '202' }, tomorrow)).counts, counts);
  assert.deepEqual(await users(), original);
});

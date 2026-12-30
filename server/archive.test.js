import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import express from 'express';
import mongoose from 'mongoose';
import User from './src/models/User.js';
import Activity from './src/models/Activity.js';
import Product from './src/models/Product.js';
import Category from './src/models/Category.js';
import Supplier from './src/models/Supplier.js';
import { generateToken } from './src/utils/generateToken.js';
import productRoutes from './src/routes/productRoutes.js';
import categoryRoutes from './src/routes/categoryRoutes.js';
import supplierRoutes from './src/routes/supplierRoutes.js';
import inventoryRoutes from './src/routes/inventoryRoutes.js';
import { errorHandler } from './src/middleware/errorHandler.js';

const uri = process.env.MONGODB_TEST_URI;
test('archive and restore through authenticated catalog routes', { skip: !uri && 'Set MONGODB_TEST_URI' }, async t => {
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  const dbName = 'archive_test_' + new mongoose.Types.ObjectId();
  await mongoose.connect(uri, { dbName });
  t.after(async () => {
    try {
      if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
    }
  });
  const tokens = {};
  for (const role of ['staff', 'manager', 'admin']) {
    const user = await User.create({ role, name: role, email: role + '@example.org', password: 'TestPass123' });
    tokens[role] = generateToken(user.id, user.sessionVersion);
  }
  const app = express();
  app.use(express.json());
  app.use('/products', productRoutes);
  app.use('/categories', categoryRoutes);
  app.use('/suppliers', supplierRoutes);
  app.use('/inventory', inventoryRoutes);
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port;
  async function request(method, path, expected, body, role = 'manager') {
    const response = await fetch(base + path, {
      method, headers: { Authorization: 'Bearer ' + tokens[role], 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    assert.equal(response.status, expected, method + ' ' + path + ' ' + result.message);
    return result.data;
  }
  const remove = (path, status) => request('DELETE', path, status, undefined, 'admin');
  const category = await Category.create({ name: 'Accessories' });
  const supplier = await Supplier.create({ name: 'Vendor' });
  const fields = { category: category.id, supplier: supplier.id };
  const item = await request('POST', '/products', 201, { ...fields, name: 'Mouse', quantity: 1, isArchived: true });
  const path = '/products/' + item._id;

  await t.test('existing stock blocks archival and existing records default to active', async () => {
    await Product.collection.updateOne({ _id: new mongoose.Types.ObjectId(item._id) }, { $unset: { isArchived: 1 } });
    assert.equal((await request('GET', '/products', 200)).length, 1);
    await request('PATCH', path + '/archive', 403, undefined, 'staff');
    await request('PATCH', path + '/archive', 409);
    await remove(path, 409);
    await request('PUT', path + '/stock', 200, { type: 'remove', quantity: 1 }, 'staff');
  });

  await t.test('archived products preserve history and leave active counts and alerts', async () => {
    await request('PATCH', path + '/archive', 200);
    await request('PATCH', path, 409, { __v: 1, name: 'Changed' });
    await request('PUT', path + '/stock', 409, { type: 'add', quantity: 1 });
    await remove(path, 409);
    assert.equal((await request('GET', '/products?lowStock=true', 200)).length, 0);
    const report = await request('GET', '/inventory/report', 200);
    assert.equal(report.summary.totalProducts, 0);
    assert.equal(report.summary.stockAdded, 1);
    assert.equal(report.recentLogs[0].product.name, 'Mouse');
    const [archived] = await request('GET', '/products?archived=true', 200);
    assert.ok(archived.archivedAt);
    assert.equal(archived.archivedBy.name, 'manager');
    assert.match(archived.deleteBlocked, /history/);
  });

  await t.test('archived references remain visible but cannot be newly assigned', async () => {
    for (const [field, url] of [['category', '/categories'], ['supplier', '/suppliers']]) {
      const ref = url + '/' + fields[field];
      await request('PATCH', ref + '/archive', 200);
      await request('PUT', ref, 409, { name: 'Changed', isArchived: false });
      assert.equal((await request('GET', url, 200)).length, 0);
      await remove(ref, 409);
      const product = await request('GET', path, 200);
      assert.equal(product[field].isArchived, true);
      await request('POST', '/products', 400, { ...fields, name: 'Invalid' });
      await request('PATCH', ref + '/restore', 200);
    }
    await request('PATCH', '/categories/' + category.id + '/archive', 200);
    await request('PATCH', path + '/restore', 200);
    const restored = await request('GET', path, 200);
    assert.equal(restored.archivedAt, null);
    assert.equal(restored.archivedBy, null);
    assert.equal(restored.category.name, category.name);
    await request('PATCH', path, 200, { __v: restored.__v, name: 'Wireless Mouse' });
    await request('PUT', path + '/stock', 200, { type: 'add', quantity: 1 });
    await remove('/categories/' + category.id, 409);
    const other = await Category.create({ name: 'Other' });
    const second = await request('POST', '/products', 201, { ...fields, name: 'Keyboard', category: other.id });
    await request('PATCH', '/products/' + second._id, 400, { __v: second.__v, category: category.id });
    assert.equal((await Product.findById(second._id)).category.toString(), other.id);
  });

  await t.test('permanent deletion requires admin, archive and no dependent records', async () => {
    const keyboard = await Product.findOne({ name: 'Keyboard' });
    const spare = await Supplier.create({ name: 'Spare' });
    for (const url of ['/products/' + keyboard.id, '/categories/' + keyboard.category, '/suppliers/' + spare.id]) {
      await remove(url, 409);
      await request('PATCH', url + '/archive', 200);
      await request('DELETE', url, 403);
      await remove(url, 200);
      await request('GET', url, 404);
    }
    const entries = await Activity.find({ detail: keyboard.id });
    assert.deepEqual(entries.map(e => e.action).sort(), ['Added product', 'Archived product', 'Deleted product']);
    assert.ok(await Activity.exists({ detail: item._id, action: 'Restored product' }));
  });

  await t.test('simultaneous stock arrival and archival cannot leave hidden stock', async () => {
    const group = await Category.create({ name: 'Deliveries' });
    const target = await Product.create({ ...fields, category: group.id, name: 'New arrival' });
    const url = base + '/products/' + target.id;
    const headers = { Authorization: 'Bearer ' + tokens.manager, 'Content-Type': 'application/json' };
    const results = await Promise.all([
      fetch(url + '/archive', { method: 'PATCH', headers }),
      fetch(url + '/stock', { method: 'PUT', headers, body: JSON.stringify({ type: 'add', quantity: 1 }) }),
    ]);
    assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
    const saved = await Product.findById(target.id);
    assert.equal(saved.isArchived, results[0].ok);
    assert.equal(saved.quantity, saved.isArchived ? 0 : 1);
  });
});

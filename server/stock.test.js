import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import mongoose from 'mongoose';
import Product from './src/models/Product.js';
import InventoryLog from './src/models/InventoryLog.js';
import Activity from './src/models/Activity.js';
import Category from './src/models/Category.js';
import Supplier from './src/models/Supplier.js';
import './src/models/User.js';
import { createProduct, updateProduct, updateStock } from './src/controllers/productController.js';
import { getInventoryReport } from './src/controllers/inventoryController.js';
import { errorHandler } from './src/middleware/errorHandler.js';

// MONGODB_TEST_URI must point to a transaction-capable test replica set.
const uri = process.env.MONGODB_TEST_URI;
test('stock movements and reports', { skip: !uri && 'Set MONGODB_TEST_URI' }, async t => {
  const id = () => new mongoose.Types.ObjectId();
  const dbName = 'stock_test_' + id();
  await mongoose.connect(uri, { dbName });
  t.after(async () => {
    try {
      if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
    }
  });

  const user = { _id: id(), name: 'Tester', role: 'staff' };
  const app = express();
  app.use(express.json());
  app.post('/products', (req, res, next) => {
    req.user = { ...user, role: 'admin' };
    return createProduct(req, res, next);
  });
  app.patch('/products/:id', (req, res, next) => {
    req.user = { ...user, role: 'admin' };
    return updateProduct(req, res, next);
  });
  app.put('/products/:id/stock', (req, res, next) => {
    req.user = user;
    return updateStock(req, res, next);
  });
  app.get('/report', getInventoryReport);
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port;
  const category = (await Category.create({ name: 'Accessories' }))._id;
  const supplier = (await Supplier.create({ name: 'Vendor' }))._id;
  const product = await Product.create({
    name: 'Widget', category, supplier, quantity: 7, price: 10,
  });

  async function change(type, quantity) {
    const response = await fetch(base + '/products/' + product.id + '/stock', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, quantity }),
    });
    const body = await response.json();
    return [response.status, body.data?.quantity];
  }

  await t.test('invalid movements leave stock and history unchanged', async () => {
    for (const quantity of [-2, 0, 1.5, '2abc', null, true, [2], Number.MAX_SAFE_INTEGER + 1]) {
      for (const type of ['add', 'remove']) {
        assert.equal((await change(type, quantity))[0], 400);
      }
    }
    assert.equal((await change('remove', 10))[0], 400);
    assert.equal((await Product.findById(product.id)).quantity, 7);
    assert.equal(await InventoryLog.countDocuments(), 0);
  });

  await t.test('numeric strings add numerically', async () => {
    assert.deepEqual(await change('add', '2'), [200, 9]);
    const log = await InventoryLog.findOne();
    assert.deepEqual([log.previousQuantity, log.quantity, log.newQuantity], [7, 2, 9]);
  });

  await t.test('a failed history insert rolls back the stock change', async t => {
    // Force MongoDB to reject a second entry for this product in the test DB.
    const index = await InventoryLog.collection.createIndex({ product: 1 }, { unique: true });
    t.after(() => InventoryLog.collection.dropIndex(index));
    const response = await fetch(base + '/products/' + product.id + '/stock', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'remove', quantity: 3 }),
    });
    assert.equal(response.status, 400);
    assert.equal((await response.json()).message, 'Duplicate field value entered');
    assert.equal((await Product.findById(product.id)).quantity, 9);
    assert.equal(await InventoryLog.countDocuments(), 1);
  });

  await t.test('detail edits preserve intervening stock and reject stale versions', async () => {
    const edit = body => fetch(base + '/products/' + product.id, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const __v = product.__v;
    for (const body of [{ __v, quantity: 7 }, { __v, $inc: { quantity: 5 } }, { price: 20 }]) {
      assert.equal((await edit(body)).status, 400);
    }
    const results = await Promise.all(['First', 'Second'].map(name => edit({ __v, name, lowStockThreshold: 0 })));
    assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
    const saved = await Product.findById(product.id);
    assert.equal(saved.name, results[0].ok ? 'First' : 'Second');
    assert.equal(saved.__v, __v + 1);
    assert.equal(saved.quantity, 9);
    assert.equal(saved.lowStockThreshold, 0);
    assert.equal(await InventoryLog.countDocuments(), 1);
    assert.equal((await edit({ __v: saved.__v, price: 20 })).status, 200);
  });

  await t.test('simultaneous additions each increment the balance once', async () => {
    const results = await Promise.all([change('add', 1), change('add', 1)]);
    assert.deepEqual(results.sort((a, b) => a[1] - b[1]), [[200, 10], [200, 11]]);
    const logs = await InventoryLog.find({ quantity: 1 }).sort({ newQuantity: 1 });
    assert.deepEqual(logs.map(l => [l.previousQuantity, l.newQuantity]), [[9, 10], [10, 11]]);
  });

  await t.test('only one competing removal can take the remaining stock', async () => {
    const results = await Promise.all([change('remove', 11), change('remove', 11)]);
    assert.deepEqual(results.map(([status]) => status).sort(), [200, 400]);
    assert.equal((await Product.findById(product.id)).quantity, 0);
    assert.equal(await InventoryLog.countDocuments(), 4);
    const { data } = await (await fetch(base + '/report')).json();
    assert.equal(data.summary.stockAdded, 4);
    assert.equal(data.summary.stockRemoved, 11);
    assert.equal(data.summary.outOfStockCount, 1);
  });

  async function create(name, quantity) {
    const response = await fetch(base + '/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, category, supplier, quantity }),
    });
    return [response.status, await response.json()];
  }

  await t.test('opening stock records the initial balance once with the creator', async () => {
    const [status, { data }] = await create('Mouse', 100);
    assert.equal(status, 201);
    assert.equal((await Product.findById(data._id)).quantity, 100);
    const logs = await InventoryLog.find({ product: data._id });
    assert.equal(logs.length, 1);
    const [log] = logs;
    assert.equal(log.type, 'add');
    assert.equal(log.reason, 'Opening Stock');
    assert.deepEqual([log.previousQuantity, log.quantity, log.newQuantity], [0, 100, 100]);
    assert.ok(log.user.equals(user._id));
    assert.equal(log.actorName, user.name);
    assert.equal(log.actorRole, 'admin');
    assert.equal(await Activity.countDocuments({ detail: data._id, action: 'Added product' }), 1);
  });

  await t.test('zero opening stock records activity without a movement', async () => {
    const [status, { data }] = await create('Keyboard', 0);
    assert.equal(status, 201);
    assert.equal(data.quantity, 0);
    assert.equal(await InventoryLog.countDocuments({ product: data._id }), 0);
    assert.equal(await Activity.countDocuments({ detail: data._id, action: 'Added product' }), 1);
  });

  for (const model of [InventoryLog, Activity]) {
    await t.test(`a failure during ${model.modelName} rolls back all creation writes`, async t => {
      const counts = () => Promise.all([Product, InventoryLog, Activity].map(m => m.countDocuments()));
      const before = await counts();
      // Fail after the actual insert so even the last write must roll back.
      const { insertOne } = model.collection;
      t.mock.method(model.collection, 'insertOne', async function (...args) {
        await insertOne.apply(this, args);
        throw new Error('Forced creation failure');
      });
      const [status, body] = await create('Rollback test', 5);
      assert.equal(status, 500);
      assert.equal(body.message, 'Forced creation failure');
      assert.deepEqual(await counts(), before);
    });
  }
});

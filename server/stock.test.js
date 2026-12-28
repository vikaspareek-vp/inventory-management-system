import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import mongoose from 'mongoose';
import Product from './src/models/Product.js';
import InventoryLog from './src/models/InventoryLog.js';
import './src/models/Category.js';
import './src/models/Supplier.js';
import './src/models/User.js';
import { updateStock } from './src/controllers/productController.js';
import { getInventoryReport } from './src/controllers/inventoryController.js';

// Run with MONGODB_TEST_URI pointing to a test server. Use a fresh DB for each run.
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
  app.put('/products/:id/stock', (req, res, next) => {
    req.user = user;
    return updateStock(req, res, next);
  });
  app.get('/report', getInventoryReport);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port;
  const product = await Product.create({
    name: 'Widget', category: id(), supplier: id(), quantity: 7, price: 10,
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
});

import mongoose from 'mongoose';
import { pathToFileURL } from 'node:url';
import { readFile, writeFile } from 'node:fs/promises';
import User from './models/User.js';
import Product from './models/Product.js';
import Category from './models/Category.js';
import Supplier from './models/Supplier.js';
import InventoryLog from './models/InventoryLog.js';
import Activity from './models/Activity.js';
import { buildDemo } from './data/buildDemo.js';

const models = { categories: Category, suppliers: Supplier, products: Product,
  inventorylogs: InventoryLog, activities: Activity };
const stateId = 'inventory';
const clock = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });

async function demoUsers(session) {
  const shared = await User.find({ isDemo: true, status: { $nin: ['disabled', 'deleted'] } })
    .select('role name').session(session);
  const users = Object.fromEntries(shared.map(user => [user.role, user]));
  if (shared.length !== 3 || !users.admin || !users.manager || !users.staff) {
    throw new Error('Expected exactly one active demo account per role');
  }
  return users;
}

// A single snapshot of the five inventory collections, never the user collection.
async function backupInventory(directory, session) {
  const snapshot = {};
  for (const [key, Model] of Object.entries(models)) {
    snapshot[key] = await Model.collection.find({}, { session }).toArray();
  }
  const { EJSON } = mongoose.mongo.BSON;
  const serialized = EJSON.stringify(snapshot, { relaxed: false });
  const file = new URL('inventory-' + Date.now() + '.json', directory);
  await writeFile(file, serialized, { flag: 'wx', mode: 0o600 });
  const saved = await readFile(file, 'utf8');
  if (saved !== serialized || !EJSON.parse(saved).products) throw new Error('Backup verification failed');
  console.log('Verified pre-reset backup', file.href);
}

async function replaceInventory(users, now, session) {
  const sample = buildDemo(users, now);
  const counts = {};
  for (const [key, Model] of Object.entries(models)) {
    if (!sample[key]?.length) throw new Error('Empty sample collection: ' + key);
    await Model.deleteMany({}, { session });
    const inserted = await Model.insertMany(sample[key], { session, timestamps: false });
    counts[key] = inserted.length;
  }
  return counts;
}

// Activation is local-only. A database without an explicit opt-in cannot be reset by HTTP.
export async function activateDemo(directory) {
  const connection = mongoose.connection;
  return connection.transaction(async session => {
    const state = connection.db.collection('demo_reset_state');
    if (await state.findOne({ _id: stateId }, { session })) throw new Error('Already configured');
    const users = await demoUsers(session);
    await backupInventory(directory, session);
    const now = new Date();
    const counts = await replaceInventory(users, now, session);
    await state.insertOne({
      _id: stateId, enabled: true, database: connection.name, demoAdmin: users.admin._id,
      lastDay: clock.format(now), lastReset: now, counts,
    }, { session });
    return counts;
  });
}

export async function resetDemo({ event, runId }, now = new Date()) {
  const connection = mongoose.connection;
  return connection.transaction(async session => {
    const state = connection.db.collection('demo_reset_state');
    const current = await state.findOne({ _id: stateId, enabled: true, database: connection.name }, { session });
    if (!current) throw new Error('Reset is not enabled on this database');
    const users = await demoUsers(session);
    if (!users.admin._id.equals(current.demoAdmin)) throw new Error('Demo admin changed');
    if (event === 'push') return { status: 'ready' };
    if (!['schedule', 'workflow_dispatch'].includes(event) || !runId) throw new Error('Invalid run');
    const lastDay = clock.format(now);
    if (current.lastRun === runId || (event === 'schedule' && current.lastDay === lastDay)) {
      return { status: 'already reset' };
    }
    await state.updateOne({ _id: stateId }, { $set: { lastDay, lastRun: runId, lastReset: now } }, { session });
    const counts = await replaceInventory(users, now, session);
    return { status: 'restored', counts };
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] !== '--activate' || !process.argv[3]) {
    throw new Error('Usage: node src/resetDemo.js --activate <existing private backup directory>');
  }
  await import('dotenv/config');
  try {
    await mongoose.connect(process.env.MONGODB_URI, { autoCreate: false, autoIndex: false });
    console.log('Restored inventory', await activateDemo(pathToFileURL(process.argv[3] + '/')));
  } finally {
    await mongoose.disconnect();
  }
}

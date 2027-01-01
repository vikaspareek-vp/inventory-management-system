import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { RateLimiterMemory } from 'rate-limiter-flexible';
import { randomBytes } from 'node:crypto';
import User from './src/models/User.js';
import routes from './src/routes/authRoutes.js';
import { protect, management } from './src/middleware/auth.js';

test('account lifecycle with isolated persistence', async t => {
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  const rows = new Map();
  t.mock.method(User.collection, 'insertOne', async row => {
    rows.set(String(row._id), row);
    return { insertedId: row._id };
  });
  t.mock.method(User.collection, 'findOne', async (filter, options) => {
    const match = [...rows.values()].find(row => filter.email ? row.email === filter.email :
      String(row._id) === String(filter._id));
    if (!match) return null;
    const result = { ...match, history: [...(match.history || [])] };
    for (const [key, include] of Object.entries(options.projection || {}))
      if (!include) delete result[key];
    return result;
  });
  t.mock.method(User.collection, 'updateOne', async (filter, change) => {
    const row = rows.get(String(filter._id));
    Object.assign(row, change.$set);
    for (const [key, n] of Object.entries(change.$inc || {})) row[key] += n;
    if (change.$push) row.history.push(...change.$push.history.$each);
    return { matchedCount: 1, modifiedCount: 1 };
  });

  const app = express();
  app.locals.loginLimits = {
    pair: new RateLimiterMemory({ points: 5, duration: 900, blockDuration: 900 }),
    ip: new RateLimiterMemory({ points: 30, duration: 900, blockDuration: 900 }),
  };
  app.use(express.json(), routes);
  app.get('/report', protect, management, (req,res) => res.json({}));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  const password = 'Temporary123';
  const owner = await User.create({ name: 'Owner', email: 'owner@example.org', role:'admin', password });
  async function request(method, path, token, body, expected = 200) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + path, {
      method, headers: { 'Content-Type':'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(body)
    });
    const result = await response.text();
    assert.equal(response.status, expected, path + ' returned ' + response.status);
    if (expected === 200) return JSON.parse(result).data;
  }
  // Existing accounts predate account status, history and session versions.
  const legacy = rows.get(owner.id);
  for (const key of ['status','history','sessionVersion','mustChangePassword']) delete legacy[key];
  const login = (email, value = password) => request('POST','/login',null,{ email,password:value });
  const admin = (await login(owner.email)).token;
  await request('POST','/register',null,{},404);
  await request('PATCH','/users/' + owner.id,admin,{action:'disable'},400);
  const info = { name:'Jordan', email:'j@example.org', role:'manager' };
  const account = await request('POST','/users',admin,{...info, action:'create', password});
  assert.equal(account.password, undefined);
  const change = action => request('PATCH','/users/' + account._id,admin,{ action, password });
  const first = await login(info.email);
  assert.ok(first.mustChangePassword);
  await request('GET','/report',first.token,undefined,403);
  const newPassword = 'Updated456';
  await request('PUT','/change-password',first.token,{ currentPassword:password, newPassword });
  await request('GET','/me',first.token,undefined,401);
  const manager = (await login(info.email,newPassword)).token;
  await request('GET','/report',manager);
  await request('GET','/users',manager,undefined,403);
  await change('disable');
  await request('GET','/me',manager,undefined,401);
  await request('POST','/login',null,{email:info.email, password:newPassword},401);
  await change('enable');
  await request('GET','/me',manager,undefined,401);
  await request('PATCH','/users/' + account._id,admin,{...info, role:'staff', action:'edit'});
  const staff = (await login(info.email,newPassword)).token;
  await request('GET','/report',staff,undefined,403);
  await change('reset');
  await request('GET','/me',staff,undefined,401);
  assert.ok((await login(info.email)).mustChangePassword);
  await change('delete');
  await request('PATCH','/users/' + account._id,admin,{action:'enable'},404);
  assert.deepEqual(rows.get(account._id).history.map(h => h.action),
    ['create','disable','enable','edit','reset','delete']);
});

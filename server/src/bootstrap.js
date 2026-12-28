import 'dotenv/config';
import mongoose from 'mongoose';
import { randomBytes } from 'node:crypto';
import User from './models/User.js';

const [email, name] = process.argv.slice(2);
if (!name?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
  throw Error('Provide an email and a quoted full name');

await mongoose.connect(process.env.MONGODB_URI);
try {
  if (await User.exists({ role: 'admin' })) throw Error('An Admin already exists');
  const password = randomBytes(18).toString('base64url');
  await User.create({ email, name, password, role: 'admin', mustChangePassword: true,
    history: [{ actor: 'Setup', action: 'Created first Admin', target: name }] });
  console.log('Temporary password (shown once)', password);
} finally {
  await mongoose.disconnect();
}

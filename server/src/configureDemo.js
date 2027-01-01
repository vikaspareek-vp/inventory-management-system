import 'dotenv/config';
import mongoose from 'mongoose';
import { pathToFileURL } from 'node:url';
import User from './models/User.js';

// Only operate on existing accounts, never create or promote an owner.
export async function configureDemo(emails) {
  const addresses = emails.map(value => value.trim().toLowerCase());
  if (addresses.length !== 4 || new Set(addresses).size !== 4 || addresses.includes('')) {
    throw new Error('Provide four distinct emails in order: owner, demo Admin, demo Manager, demo Staff.');
  }
  return mongoose.connection.transaction(async session => {
    const users = await User.find({ email: { $in: addresses } })
      .select('email role status isDemo mustChangePassword').session(session).lean();
    const roles = ['admin', 'admin', 'manager', 'staff'];
    const accounts = addresses.map((email, index) => {
      const account = users.find(u => u.email === email);
      // Accounts created before account status was introduced are active.
      if (!account || account.role !== roles[index] || (account.status ?? 'active') !== 'active') {
        throw new Error('Missing, inactive or incorrect role for account ' + (index + 1));
      }
      return account;
    });
    const [owner, ...shared] = accounts;
    if (owner.isDemo || owner.mustChangePassword) {
      throw new Error('Use an existing private Admin who has completed first sign-in.');
    }
    if (owner.isDemo !== false) {
      await User.updateOne({ _id: owner._id }, { $set: { isDemo: false }, $inc: { __v: 1 } }, { session });
    }
    const ids = shared.filter(u => u.isDemo !== true || u.mustChangePassword !== false).map(u => u._id);
    if (ids.length) {
      const result = await User.updateMany({ _id: { $in: ids } }, {
        $set: { isDemo: true, mustChangePassword: false },
        $inc: { sessionVersion: 1, __v: 1 },
      }, { session });
      if (result.modifiedCount !== ids.length) throw new Error('Account setup incomplete');
    }
    return ids.length;
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false, autoCreate: false });
    const count = await configureDemo(process.argv.slice(2));
    console.log('Verified private Admin and three demo users. Updated demo accounts:', count);
  } finally {
    await mongoose.disconnect();
  }
}

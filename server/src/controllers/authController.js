import User from '../models/User.js';
import Activity from '../models/Activity.js';
import { generateToken } from '../utils/generateToken.js';

const account = ({ _id, name, email, role, status, isDemo, mustChangePassword, createdAt }) =>
  ({ _id, name, email, role, status, isDemo, mustChangePassword, createdAt });

export async function login(req, res) {
  const { email, password } = req.body;
  if (typeof email !== 'string' || typeof password !== 'string' || !password)
    return res.status(400).json({ message: 'Enter email and password' });
  const user = await User.findOne({ email }).select('+password');
  if (!user || user.status !== 'active' || !(await user.matchPassword(password)))
    return res.status(401).json({ message: 'Invalid credentials or inactive account' });
  res.json({ success: true, data: { ...account(user), token: generateToken(user.id, user.sessionVersion) } });
}

export function getMe(req, res) {
  res.json({ success: true, data: account(req.user) });
}

function validPassword(value) {
  return typeof value === 'string' && value.trim().length >= 8 && Buffer.byteLength(value) <= 72;
}

export async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user.id).select('+password');
  if (user.sessionVersion !== req.user.sessionVersion || typeof currentPassword !== 'string' ||
      !(await user.matchPassword(currentPassword)))
    return res.status(400).json({ message: 'Current password is incorrect' });
  if (!validPassword(newPassword) || await user.matchPassword(newPassword))
    return res.status(400).json({ message: 'Choose a different password with at least 8 characters and up to 72 bytes' });
  user.password = newPassword;
  user.mustChangePassword = false;
  user.sessionVersion++;
  await user.save();
  res.json({ success: true });
}

export async function updateProfile(req, res) {
  const name = req.body.name;
  if (typeof name !== 'string' || !name.trim()) return res.status(400).json({ message: 'Name required' });
  req.user.name = name;
  await req.user.save();
  getMe(req, res);
}

export async function listUsers(req, res) {
  const filter = { status: { $ne: 'deleted' } };
  if (req.user.isDemo) filter.isDemo = true;
  const users = await User.find(filter).sort({ name: 1 });
  res.json({ data: users.map(account) });
}

export async function history(req, res) {
  // Account history contains old emails and names. Only show events where
  // both the subject and actor are public, without the free-form details.
  if (req.user.isDemo) {
    const ids = await User.distinct('_id', { isDemo: true });
    const entries = await User.aggregate([
      { $match: { isDemo: true } },
      { $unwind: '$history' },
      { $match: { 'history.actorId': { $in: ids } } },
      { $project: { _id: '$history._id', at: '$history.at', action: '$history.action',
        role: '$history.role', actor: '$history.actor', target: '$name' } }
    ]);
    const activity = await Activity.find({ actorId: { $in: ids } })
      .select('at actor role action target').lean();
    return res.json({ data: entries.concat(activity).sort((a, b) => b.at - a.at) });
  }
  const entries = await User.aggregate([
    { $unwind: '$history' }, { $replaceRoot: { newRoot: '$history' } }
  ]);
  const activity = await Activity.find().lean();
  const deleted = new Set((await User.find({ status: 'deleted' }).select('_id')).map(user => user.id));
  for (const entry of activity) {
    if (deleted.has(String(entry.actorId))) entry.actor += ' (Deleted)';
  }
  res.json({ data: entries.concat(activity).sort((a,b) => b.at - a.at) });
}

export async function manage(req, res) {
  const { action, password, name, email, role } = req.body;
  const invalid = message => res.status(400).json({ message });
  const creating = !req.params.id;
  const user = creating ? new User() : await User.findById(req.params.id).select('+history');
  if (!user || user.status === 'deleted') return res.status(404).json({ message: 'Account unavailable' });
  if (user.id === req.user.id || user.role === 'admin') return invalid('Admin accounts are protected');
  if (creating ? action !== 'create' : !['edit','disable','enable','reset','delete'].includes(action))
    return invalid('Invalid account action');

  const describe = () => [user.name, user.email, user.role, user.status].join(' / ');
  const before = creating ? '' : describe();
  if (creating || action === 'edit') {
    if (!['manager','staff'].includes(role) || typeof name !== 'string' || !name.trim() ||
        typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      return invalid('Enter a name, email and valid role');
    Object.assign(user, { name, email, role });
  }
  if (creating || action === 'reset') {
    if (!validPassword(password)) return invalid('Use at least 8 characters and up to 72 bytes');
    user.password = password;
    // A shared account cannot change a temporary password on first login.
    user.mustChangePassword = !user.isDemo;
  }
  if (!creating) user.sessionVersion++;
  if (action === 'delete') user.status = 'deleted';
  if (action === 'disable') user.status = 'disabled';
  if (action === 'enable') user.status = 'active';
  user.history.push({ actorId: req.user._id, actor: req.user.name, role: req.user.role,
    action, target: user.name, detail: [before, describe()].filter(Boolean).join(' -> ') });
  await user.save();
  res.json({ success: true, data: account(user) });
}

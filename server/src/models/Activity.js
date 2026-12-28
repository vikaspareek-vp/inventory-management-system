import mongoose from 'mongoose';

export default mongoose.model('Activity', new mongoose.Schema({
  at: { type: Date, default: Date.now },
  actorId: mongoose.Schema.Types.ObjectId, actor: String, role: String,
  action: String, target: String, detail: String
}));

export function record(user, action, item) {
  return mongoose.model('Activity').create({
    actorId: user._id, actor: user.name, role: user.role, action,
    target: item.name, detail: String(item._id)
  });
}

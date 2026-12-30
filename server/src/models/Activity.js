import mongoose from 'mongoose';

const Activity = mongoose.model('Activity', new mongoose.Schema({
  at: { type: Date, default: Date.now },
  actorId: mongoose.Schema.Types.ObjectId, actor: String, role: String,
  action: String, target: String, detail: String
}));

export default Activity;

export function record(user, action, item, session = null) {
  return new Activity({
    actorId: user._id, actor: user.name, role: user.role, action,
    target: item.name, detail: String(item._id)
  }).save({ session });
}

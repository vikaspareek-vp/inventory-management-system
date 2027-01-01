import mongoose from 'mongoose';
import Product from '../models/Product.js';
import InventoryLog from '../models/InventoryLog.js';
import { active } from '../models/archiveFields.js';
import { record } from '../models/Activity.js';

export function archiveFilter(req) {
  return req.query.archived === 'true' ? { isArchived: true } : active;
}

// Keep the list's delete eligibility and the actual delete check in sync.
async function deletionBlocks(Model, items, session = null) {
  const ids = items.map(item => item._id);
  const field = Model.modelName.toLowerCase();
  const references = Model === Product ? InventoryLog : Product;
  const used = await references.distinct(field, { [field]: { $in: ids } }).session(session);
  const message = Model === Product
    ? 'This product has inventory history.'
    : 'An active or archived product still uses this ' + field + '.';
  const blocks = new Map(used.map(id => [String(id), message]));
  if (Model === Product) {
    for (const item of items) {
      if (item.quantity !== 0) blocks.set(item.id, 'Stock must be zero.');
    }
  }
  return blocks;
}

export async function archiveDetails(Model, items, viewer) {
  if (!items.length) return [];
  await Model.populate(items, {
    path: 'archivedBy', select: 'name', match: viewer.isDemo ? { isDemo: true } : {},
  });
  const blocks = await deletionBlocks(Model, items);
  return items.map(item => ({ ...item.toJSON(), deleteBlocked: blocks.get(item.id) ?? null }));
}

export function archiveAction(Model, action) {
  const name = Model.modelName;
  const verb = { archive: 'Archived', restore: 'Restored', delete: 'Deleted' }[action];
  return async (req, res, next) => {
    try {
      const result = await mongoose.connection.transaction(async session => {
        const item = await Model.findById(req.params.id).session(session);
        if (!item) return { status: 404, message: name + ' not found' };
        const archiving = action === 'archive';
        if (archiving === item.isArchived) {
          return { status: 409, message: archiving ? 'Already archived.' : 'Archive this record first.' };
        }
        if (action === 'delete') {
          const blocks = await deletionBlocks(Model, [item], session);
          if (blocks.has(item.id)) return { status: 409, message: blocks.get(item.id) };
          await item.deleteOne({ session });
        } else {
          if (archiving && Model === Product && item.quantity !== 0) {
            return { status: 409, message: 'Stock must be zero before archiving a product.' };
          }
          item.isArchived = archiving;
          item.archivedAt = archiving ? new Date() : null;
          item.archivedBy = archiving ? req.user._id : null;
          item.increment();
          await item.save({ session });
        }
        const message = verb + ' ' + name.toLowerCase();
        await record(req.user, message, item, session);
        return { status: 200, message };
      });
      res.status(result.status).json({ success: result.status === 200, message: result.message });
    } catch (error) {
      next(error);
    }
  };
}

import mongoose from 'mongoose';

export const archiveFields = {
  isArchived: { type: Boolean, default: false },
  archivedAt: { type: Date, default: null },
  archivedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
};

// Older records have no isArchived field.
export const active = { isArchived: { $ne: true } };

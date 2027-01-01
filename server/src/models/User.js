import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

/**
 * User Schema
 * Stores user authentication and role information
 */
const UserSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Please provide a name'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Please provide an email'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      select: false,
      required: [true, 'Please provide a password'],
      minlength: [6, 'Password must be at least 6 characters'],
    },
    status: { type: String, enum: ['active','disabled','deleted'], default: 'active' },
    sessionVersion: { type: Number, default: 0 },
    isDemo: { type: Boolean, required: true, default: false },
    mustChangePassword: { type: Boolean, default: false },
    history: { type: [{
      at: { type: Date, default: Date.now },
      actorId: mongoose.Schema.Types.ObjectId, actor: String, role: String,
      action: String, target: String, detail: String
    }], select: false },
    role: {
      type: String,
      enum: ['admin', 'manager', 'staff'],
      default: 'staff',
    },
  },
  {
    timestamps: true,
    optimisticConcurrency: true,
  }
);

// Hash password before saving to database
UserSchema.pre('save', async function () {
  // Only hash if password is modified (not on other updates)
  if (!this.isModified('password')) {
     return;
  }
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Method to compare password for login
UserSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

const User = mongoose.model('User', UserSchema);

export default User;

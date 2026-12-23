import { Schema, model, type Model } from 'mongoose';
import type { UserRole } from '../types/auth';
import { isValidEmail, isValidUsername } from '../types/userValidation';

export interface IUser {
  email: string;
  username: string;
  password: string; // bcrypt hash
  role: UserRole;
  refreshTokens: string[];
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

// Strength 2 ignores letter case. Queries must use the same collation as the index.
export const USERNAME_COLLATION = { locale: 'en', strength: 2 } as const;

// Soft delete replaces the email and username and clears the password, so their rules apply only to active users.
// `this` is the document, or a query for update validators. A query has no deletedAt, so the rules apply to it.
function isActive(this: object): boolean {
  return !('deletedAt' in this && this.deletedAt);
}

const userSchema = new Schema<IUser>(
  {
    email: {
      type: String,
      required: isActive,
      trim: true,
      lowercase: true,
      validate: {
        validator(this: object, email: string): boolean {
          return !isActive.call(this) || isValidEmail(email);
        },
        message: 'Invalid email',
      },
    },
    username: {
      type: String,
      required: isActive,
      trim: true,
      validate: {
        validator(this: object, username: string): boolean {
          return !isActive.call(this) || isValidUsername(username);
        },
        message: 'Invalid username',
      },
    },
    password: { type: String, required: isActive, select: false },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    refreshTokens: { type: [String], default: [], select: false },
    deletedAt: { type: Date, select: false },
  },
  { timestamps: true },
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ username: 1 }, { unique: true, collation: USERNAME_COLLATION });

export const User: Model<IUser> = model<IUser>('User', userSchema);

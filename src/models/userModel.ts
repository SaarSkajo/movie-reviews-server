import { Schema, model, type Model } from 'mongoose';
import type { UserRole } from '../types/auth';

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

// Basic version. The model layer step (needs #8) adds the validators that are skipped for deleted users.
const userSchema = new Schema<IUser>(
  {
    email: { type: String, required: true, trim: true, lowercase: true },
    username: { type: String, required: true, trim: true },
    password: { type: String, required: true, select: false },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    refreshTokens: { type: [String], default: [], select: false },
    deletedAt: { type: Date, select: false },
  },
  { timestamps: true },
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ username: 1 }, { unique: true, collation: USERNAME_COLLATION });

export const User: Model<IUser> = model<IUser>('User', userSchema);

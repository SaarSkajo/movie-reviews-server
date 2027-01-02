import mongoose, { type Types } from 'mongoose';
import { User, type IUser } from '../models/userModel';
import type { PublicUser } from '../types/auth';
import type { Page, Paging } from '../types/pagination';

type StoredUser = Pick<IUser, 'email' | 'username' | 'role'> & { _id: Types.ObjectId };

const ACTIVE = { deletedAt: { $exists: false } };

// Copies the allowed fields one by one, so a new private field can never leak by accident.
export const toPublicUser = (user: StoredUser): PublicUser => ({
  _id: user._id.toString(),
  email: user.email,
  username: user.username,
  role: user.role,
});

// Returns null when the user is missing or soft-deleted.
export const findActiveById = async (_id: string): Promise<PublicUser | null> => {
  const user = await User.findOne({ _id, ...ACTIVE }).lean();
  return user && toPublicUser(user);
};

// Missing, or already soft-deleted.
export class UserNotFoundError extends Error {
  constructor() {
    super('User not found');
    this.name = 'UserNotFoundError';
  }
}

export class SelfDeleteError extends Error {
  constructor() {
    super("An admin can't delete their own account");
    this.name = 'SelfDeleteError';
  }
}

// Newest first. _id decides between users created at the same moment, so pages never repeat or skip anyone.
export const listActive = async ({ page, limit }: Paging): Promise<Page<PublicUser>> => {
  const [users, total] = await Promise.all([
    User.find(ACTIVE)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    User.countDocuments(ACTIVE),
  ]);
  return { items: users.map(toPublicUser), total, page, limit };
};

// Mongoose throws one of these when no document matched the save.
const isNothingSaved = (error: unknown): boolean =>
  error instanceof mongoose.Error.DocumentNotFoundError ||
  error instanceof mongoose.Error.VersionError;

// Keeps the document, because movies and reviews point to it, but removes everything personal (000, rule 3).
export const softDelete = async (id: string, adminId: string): Promise<void> => {
  const user = await User.findOne({ _id: id, ...ACTIVE });
  if (!user) throw new UserNotFoundError();
  // Compare the loaded id: the one from the URL may be in uppercase.
  const userId = user._id.toString();
  if (userId === adminId) throw new SelfDeleteError();

  // save() and not updateOne(), so the model's validators can see deletedAt.
  user.set({
    deletedAt: new Date(),
    email: `deleted-${userId}@deleted.invalid`,
    username: `deleted-${userId}`,
    password: undefined,
    refreshTokens: [],
  });
  user.$where = { ...ACTIVE }; // save only if no other request deleted the user in the meantime
  try {
    await user.save();
  } catch (error) {
    if (isNothingSaved(error)) throw new UserNotFoundError();
    throw error;
  }
};

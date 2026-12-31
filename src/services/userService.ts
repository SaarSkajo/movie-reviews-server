import type { Types } from 'mongoose';
import { User, type IUser } from '../models/userModel';
import type { PublicUser } from '../types/auth';
import type { Page, Paging } from '../types/pagination';

type StoredUser = Pick<IUser, 'email' | 'username' | 'role'> & { _id: Types.ObjectId };

// Copies the allowed fields one by one, so a new private field can never leak by accident.
export const toPublicUser = (user: StoredUser): PublicUser => ({
  _id: user._id.toString(),
  email: user.email,
  username: user.username,
  role: user.role,
});

// Returns null when the user is missing or soft-deleted.
export const findActiveById = async (_id: string): Promise<PublicUser | null> => {
  const user = await User.findOne({ _id, deletedAt: { $exists: false } }).lean();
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

// Stubs: the next commit implements them.
export const listActive = (_paging: Paging): Promise<Page<PublicUser>> =>
  Promise.reject(new Error('Not implemented'));

export const softDelete = (_id: string, _adminId: string): Promise<void> =>
  Promise.reject(new Error('Not implemented'));

import { mongo } from 'mongoose';
import { User } from '../models/userModel';
import { findActiveById } from '../services/userService';

jest.mock('../models/userModel', () => ({ User: { findOne: jest.fn() } }));

const userMock = User as unknown as Record<'findOne', jest.Mock>;
const ID = '6766f0a1c2d3e4f5a6b7c8d9';

const givenStoredUser = (user: object | null): void => {
  userMock.findOne.mockReturnValue({ lean: () => Promise.resolve(user) });
};

describe('findActiveById', () => {
  it('returns only the public fields', async () => {
    const publicUser = { email: 'dana@example.com', username: 'dana', role: 'user' };
    givenStoredUser({
      ...publicUser,
      _id: new mongo.ObjectId(ID),
      password: 'stored-hash',
      refreshTokens: ['token'],
      __v: 0,
    });
    await expect(findActiveById(ID)).resolves.toEqual({ ...publicUser, _id: ID });
  });

  it('only looks for users that are not deleted', async () => {
    givenStoredUser(null);
    await findActiveById(ID);
    expect(userMock.findOne).toHaveBeenCalledWith({ _id: ID, deletedAt: { $exists: false } });
  });

  it('returns null when there is no such user', async () => {
    givenStoredUser(null);
    await expect(findActiveById(ID)).resolves.toBeNull();
  });
});

import mongoose, { mongo } from 'mongoose';
import { User } from '../models/userModel';
import {
  findActiveById,
  listActive,
  SelfDeleteError,
  softDelete,
  UserNotFoundError,
} from '../services/userService';

jest.mock('../models/userModel', () => ({
  User: { findOne: jest.fn(), find: jest.fn(), countDocuments: jest.fn() },
}));

const userMock = User as unknown as Record<'findOne' | 'find' | 'countDocuments', jest.Mock>;
const ACTIVE = { deletedAt: { $exists: false } };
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

describe('listActive', () => {
  // Every step of a Mongoose query returns the query itself, so the calls can be chained.
  const query = { sort: jest.fn(), skip: jest.fn(), limit: jest.fn(), lean: jest.fn() };
  const stored = { email: 'dana@example.com', username: 'dana', role: 'user' };

  beforeEach(() => {
    query.sort.mockReturnValue(query);
    query.skip.mockReturnValue(query);
    query.limit.mockReturnValue(query);
    query.lean.mockResolvedValue([
      { ...stored, _id: new mongo.ObjectId(ID), password: 'stored-hash', __v: 0 },
    ]);
    userMock.find.mockReturnValue(query);
    userMock.countDocuments.mockResolvedValue(21);
  });

  it('returns the page with only public fields', async () => {
    await expect(listActive({ page: 3, limit: 10 })).resolves.toEqual({
      items: [{ ...stored, _id: ID }],
      total: 21,
      page: 3,
      limit: 10,
    });
  });

  it('asks for active users only, newest first, and skips the earlier pages', async () => {
    await listActive({ page: 3, limit: 10 });
    expect(userMock.find).toHaveBeenCalledWith(ACTIVE);
    expect(userMock.countDocuments).toHaveBeenCalledWith(ACTIVE);
    expect(query.sort).toHaveBeenCalledWith({ createdAt: -1, _id: -1 });
    expect(query.skip).toHaveBeenCalledWith(20);
    expect(query.limit).toHaveBeenCalledWith(10);
  });
});

describe('softDelete', () => {
  const ADMIN_ID = '507f1f77bcf86cd799439011';
  const user = { _id: new mongo.ObjectId(ID), set: jest.fn(), save: jest.fn(), $where: undefined };

  beforeEach(() => {
    jest.resetAllMocks();
    user.$where = undefined;
    userMock.findOne.mockResolvedValue(user);
  });

  it('replaces the personal data and saves only if the user is still active', async () => {
    await softDelete(ID, ADMIN_ID);
    expect(userMock.findOne).toHaveBeenCalledWith({ _id: ID, ...ACTIVE });
    expect(user.set).toHaveBeenCalledWith({
      deletedAt: expect.any(Date) as Date,
      email: `deleted-${ID}@deleted.invalid`,
      username: `deleted-${ID}`,
      password: undefined,
      refreshTokens: [],
    });
    expect(user.$where).toEqual(ACTIVE);
    expect(user.save).toHaveBeenCalledTimes(1);
  });

  it('refuses a missing or deleted user', async () => {
    userMock.findOne.mockResolvedValue(null);
    await expect(softDelete(ID, ADMIN_ID)).rejects.toThrow(UserNotFoundError);
  });

  it("refuses the admin's own account, also when the id is in uppercase", async () => {
    await expect(softDelete(ID.toUpperCase(), ID)).rejects.toThrow(SelfDeleteError);
    expect(user.save).not.toHaveBeenCalled();
  });

  // Mongoose reports "nothing matched the save" with either of these.
  it.each([
    ['DocumentNotFoundError', mongoose.Error.DocumentNotFoundError],
    ['VersionError', mongoose.Error.VersionError],
  ])('reports a user that another request deleted first (%s)', async (_name, ErrorClass) => {
    user.save.mockRejectedValue(Object.create(ErrorClass.prototype) as Error);
    await expect(softDelete(ID, ADMIN_ID)).rejects.toThrow(UserNotFoundError);
  });

  it('passes on any other error', async () => {
    const error = new Error('db is down');
    user.save.mockRejectedValue(error);
    await expect(softDelete(ID, ADMIN_ID)).rejects.toBe(error);
  });
});

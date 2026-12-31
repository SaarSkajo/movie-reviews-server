import { mongo } from 'mongoose';
import { User } from '../models/userModel';
import { softDelete, UserNotFoundError } from '../services/userService';
import { startTestApp, stopTestApp, UNKNOWN_ID } from './helpers/testApp';

// Needs MongoDB. These tests check what Mongoose really does, which the mocks in userService.test.ts can't show.

const dana = { email: 'dana@example.com', username: 'dana', password: 'bcrypt-hash' };
const ADMIN_ID = UNKNOWN_ID; // softDelete only compares it with the user's id

// Reads through the driver, without Mongoose hiding fields or filling in defaults.
const readRaw = (id: string): Promise<mongo.WithId<mongo.Document> | null> =>
  User.collection.findOne({ _id: new mongo.ObjectId(id) });

beforeAll(startTestApp);

beforeEach(async () => {
  await User.deleteMany({});
});

afterAll(async () => {
  await User.deleteMany({});
  await stopTestApp();
});

describe('softDelete with a database', () => {
  it('removes the password hash, tokens and personal data from the stored document', async () => {
    const created = await User.create({ ...dana, refreshTokens: ['phone', 'laptop'] });
    const id = created._id.toString();
    const before = await readRaw(id);
    expect(before).toMatchObject({ password: 'bcrypt-hash', refreshTokens: ['phone', 'laptop'] });

    await softDelete(id, ADMIN_ID);

    const after = await readRaw(id);
    expect(after).toMatchObject({
      email: `deleted-${id}@deleted.invalid`,
      username: `deleted-${id}`,
      refreshTokens: [],
      deletedAt: expect.any(Date) as Date,
    });
    expect(after).not.toHaveProperty('password');
  });

  it('lets only one of two simultaneous deletes succeed', async () => {
    const created = await User.create(dana);
    const id = created._id.toString();

    // Both requests must find the active user before either one saves, so each save waits for the other.
    let waiting = 0;
    let release = (): void => undefined;
    const bothFound = new Promise<void>((resolve) => {
      release = resolve;
    });
    const prototype = User.prototype as { save: () => Promise<unknown> };
    const realSave = prototype.save;
    const save = jest.spyOn(prototype, 'save').mockImplementation(async function (this: unknown) {
      waiting += 1;
      if (waiting === 2) release();
      await bothFound;
      return realSave.call(this);
    });

    const results = await Promise.allSettled([softDelete(id, ADMIN_ID), softDelete(id, ADMIN_ID)]);
    save.mockRestore();

    expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
    const rejected = results.find((result) => result.status === 'rejected');
    expect(rejected?.reason).toBeInstanceOf(UserNotFoundError);
  });
});

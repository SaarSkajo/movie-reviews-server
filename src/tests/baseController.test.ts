import express, { type Express, type Request, type Response } from 'express';
import mongoose, { Schema, model } from 'mongoose';
import request from 'supertest';
import { BaseController } from '../controllers/baseController';
import { initApp } from '../server';

// A made-up model that isn't a movie, to prove that BaseController works with any model.
interface IItem {
  name: string;
  size: number;
  secret?: string;
}

const itemSchema = new Schema<IItem>(
  { name: String, size: Number, secret: String },
  { versionKey: false },
);
itemSchema.path('name').required(true, 'name is required');
itemSchema.path('size').required(true, 'size is required');
itemSchema.path('size').validate((size: number) => size > 0, 'size must be positive');
itemSchema.index({ name: 1 }, { unique: true });
const Item = model<IItem>('BaseControllerTestItem', itemSchema);

// "secret" is in the model but not here, so clients can't set it.
const itemFields = {
  name: (value: unknown): boolean => typeof value === 'string',
  size: (value: unknown): boolean => typeof value === 'number',
};

const appWith = (controller: BaseController<IItem>): Express => {
  const app = express();
  app.use(express.json());
  app.get('/items', controller.getAll.bind(controller));
  app.get('/items/:id', controller.getById.bind(controller));
  app.post('/items', controller.create.bind(controller));
  app.put('/items/:id', controller.update.bind(controller));
  app.delete('/items/:id', controller.remove.bind(controller));
  return app;
};

const unknownId = '507f1f77bcf86cd799439011'; // a valid ObjectId that no item has
const app = appWith(new BaseController(Item, 'Item', itemFields));

beforeAll(async () => {
  await initApp(); // connects to MongoDB and creates the indexes
  if (!mongoose.connection.name.endsWith('-test')) throw new Error('Not a test database');
});

beforeEach(async () => {
  await Item.deleteMany({});
});

afterAll(async () => {
  await Item.collection.drop();
  await mongoose.connection.close();
});

const createItem = async (name = 'box'): Promise<string> =>
  (await Item.create({ name, size: 1 }))._id.toString();

describe('BaseController with a model that is not a movie', () => {
  it('create: returns 201 and saves the item', async () => {
    const res = await request(app).post('/items').send({ name: 'box', size: 2 });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ _id: expect.any(String) as string, name: 'box', size: 2 });
    await expect(Item.countDocuments({ name: 'box', size: 2 })).resolves.toBe(1);
  });

  it('getAll: returns 200 with all the items', async () => {
    const id = await createItem();
    const res = await request(app).get('/items');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([{ _id: id, name: 'box', size: 1 }]);
  });

  it('getById: returns 200 with the item', async () => {
    const id = await createItem();
    const res = await request(app).get(`/items/${id}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ _id: id, name: 'box', size: 1 });
  });

  it('update: changes only the sent field', async () => {
    const id = await createItem();
    const res = await request(app).put(`/items/${id}`).send({ size: 5 });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ _id: id, name: 'box', size: 5 });
  });

  it('remove: returns 204 and deletes the item', async () => {
    const id = await createItem();
    const res = await request(app).delete(`/items/${id}`);
    expect(res.status).toBe(204);
    await expect(Item.countDocuments()).resolves.toBe(0);
  });
});

describe('BaseController errors', () => {
  it.each([
    ['breaks a rule', { name: 'box', size: 0 }, { size: 'size must be positive' }],
    ['is missing', { name: 'box' }, { size: 'size is required' }],
    ['has the wrong type', { name: 'box', size: '2' }, { size: 'size has the wrong type' }],
  ])('returns 400 when a field %s', async (_name, body, details) => {
    const res = await request(app).post('/items').send(body);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: 'Invalid input', details });
  });

  it.each(['get', 'put', 'delete'] as const)('%s: uses its name in id errors', async (method) => {
    const malformed = await request(app)[method]('/items/999').send({ size: 5 });
    expect(malformed.status).toBe(400);
    expect(malformed.body).toEqual({ message: 'Invalid item id' });

    const unknown = await request(app)[method](`/items/${unknownId}`).send({ size: 5 });
    expect(unknown.status).toBe(404);
    expect(unknown.body).toEqual({ message: 'Item not found' });
  });

  it('update: returns 404 when the item is deleted during the request', async () => {
    const id = await createItem();
    const save = jest.spyOn(Item.prototype, 'save').mockImplementationOnce(async function (
      this: InstanceType<typeof Item>,
    ) {
      await Item.deleteOne({ _id: this._id });
      return this.save(); // the real save, on an item that is already gone
    });
    const res = await request(app).put(`/items/${id}`).send({ size: 5 });
    save.mockRestore();
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ message: 'Item not found' });
  });

  it('uses its name in the duplicate error', async () => {
    await createItem();
    const res = await request(app).post('/items').send({ name: 'box', size: 2 });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ message: 'Item already exists' });
  });

  it('ignores a field that is in the model but not on the list', async () => {
    const res = await request(app).post('/items').send({ name: 'box', size: 2, secret: 'x' });
    expect(res.status).toBe(201);
    expect(res.body).not.toHaveProperty('secret');

    const update = await request(app)
      .put(`/items/${String(res.body._id)}`)
      .send({ secret: 'x' });
    expect(update.status).toBe(400);
    expect(update.body).toEqual({ message: 'No editable fields were sent' });
  });
});

describe('A subclass', () => {
  class CountingController extends BaseController<IItem> {
    override async getAll(_req: Request, res: Response): Promise<void> {
      res.status(200).json({ count: await this.model.countDocuments() });
    }
  }

  it('can replace one method and keep the others', async () => {
    const subclassApp = appWith(new CountingController(Item, 'Item', itemFields));
    const id = await createItem();
    expect((await request(subclassApp).get('/items')).body).toEqual({ count: 1 });
    expect((await request(subclassApp).get(`/items/${id}`)).status).toBe(200);
  });
});

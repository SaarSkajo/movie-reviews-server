import type { Request, Response } from 'express';
import mongoose, { type Model } from 'mongoose';

// The fields a client may send, each with a check of its type.
export type FieldChecks = Record<string, (value: unknown) => boolean>;

export const isText = (value: unknown): boolean => typeof value === 'string';
export const isNumber = (value: unknown): boolean => typeof value === 'number';
export const isTextList = (value: unknown): boolean => Array.isArray(value) && value.every(isText);

const DUPLICATE_KEY_CODE = 11000;

// Generic CRUD for any Mongoose model (Lecture 01 C). Extend it, and override a method for custom behaviour.
// Routes must pass its methods with .bind(controller), otherwise `this` is lost.
export class BaseController<T> {
  constructor(
    protected readonly model: Model<T>,
    protected readonly name: string, // used in messages, e.g. "Movie not found"
    protected readonly fieldChecks: FieldChecks,
  ) {}

  async getAll(_req: Request, res: Response): Promise<void> {
    res.status(200).json(await this.model.find().lean());
  }

  async getById(req: Request, res: Response): Promise<void> {
    const id = this.readId(req, res);
    if (id === null) return;
    const item = await this.model.findById(id).lean();
    if (!item) {
      this.sendNotFound(res);
      return;
    }
    res.status(200).json(item);
  }

  async create(req: Request, res: Response): Promise<void> {
    const fields = this.readFields(req, res);
    if (fields === null) return;
    try {
      const item = await new this.model(fields).save(); // save() checks all the model's rules first
      res.status(201).json(item);
    } catch (error) {
      this.sendSaveError(error, res);
    }
  }

  async update(req: Request, res: Response): Promise<void> {
    const id = this.readId(req, res);
    if (id === null) return;
    const fields = this.readFields(req, res);
    if (fields === null) return;
    if (Object.keys(fields).length === 0) {
      res.status(400).json({ message: 'No editable fields were sent' });
      return;
    }
    try {
      // Check the sent fields before looking for the item, so 400 comes before 404.
      await new this.model(fields).validate(Object.keys(fields));
      const item = await this.model.findById(id);
      if (!item) {
        this.sendNotFound(res);
        return;
      }
      item.set(fields);
      await item.save();
      res.status(200).json(item);
    } catch (error) {
      this.sendSaveError(error, res);
    }
  }

  async remove(req: Request, res: Response): Promise<void> {
    const id = this.readId(req, res);
    if (id === null) return;
    const item = await this.model.findByIdAndDelete(id).lean();
    if (!item) {
      this.sendNotFound(res);
      return;
    }
    res.status(204).send();
  }

  // Returns the id, or answers 400 and returns null.
  protected readId(req: Request, res: Response): string | null {
    const { id } = req.params;
    if (typeof id === 'string' && mongoose.isObjectIdOrHexString(id)) return id;
    res.status(400).json({ message: `Invalid ${this.name.toLowerCase()} id` });
    return null;
  }

  // Takes only the listed fields, so a client can't set _id or add unknown ones. Answers 400 and returns null
  // when a type is wrong, because Mongoose converts types silently ("1994" becomes 1994).
  protected readFields(req: Request, res: Response): Record<string, unknown> | null {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const fields: Record<string, unknown> = {};
    const details: Record<string, string> = {};
    for (const [name, isValid] of Object.entries(this.fieldChecks)) {
      const value = body[name];
      if (value === undefined) continue;
      if (isValid(value)) fields[name] = value;
      else details[name] = `${name} has the wrong type`;
    }
    if (Object.keys(details).length === 0) return fields;
    res.status(400).json({ message: 'Invalid input', details });
    return null;
  }

  protected sendNotFound(res: Response): void {
    res.status(404).json({ message: `${this.name} not found` });
  }

  // Answers the errors we expect when saving. Any other error goes on to the central errorHandler, which sends 500.
  protected sendSaveError(error: unknown, res: Response): void {
    if (error instanceof mongoose.Error.ValidationError) {
      const details = Object.fromEntries(
        Object.entries(error.errors).map(([field, { message }]) => [field, message]),
      );
      res.status(400).json({ message: 'Invalid input', details });
      return;
    }
    if (error instanceof mongoose.mongo.MongoServerError && error.code === DUPLICATE_KEY_CODE) {
      res.status(409).json({ message: `${this.name} already exists` });
      return;
    }
    // The item was deleted after update() found it and before it was saved.
    if (error instanceof mongoose.Error.DocumentNotFoundError) {
      this.sendNotFound(res);
      return;
    }
    throw error;
  }
}

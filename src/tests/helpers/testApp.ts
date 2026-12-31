import type { Express } from 'express';
import mongoose from 'mongoose';
import { initApp } from '../../server';

// For tests that need MongoDB:
//   beforeAll(async () => { app = await startTestApp(); });
//   afterAll(stopTestApp);
// setupEnv.ts already stopped the test file if this isn't a test database.
export const startTestApp = (): Promise<Express> => initApp();

export const stopTestApp = (): Promise<void> => mongoose.connection.close();

export const UNKNOWN_ID = '507f1f77bcf86cd799439011'; // a valid ObjectId that no document has

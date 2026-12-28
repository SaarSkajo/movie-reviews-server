import os from 'node:os';
import mongoose from 'mongoose';
import { dbConfig } from '../config/dbConfig';
import { loadSeedAdminConfig } from '../config/seedAdminConfig';
import * as authService from '../services/authService';

// Creates the first admin, because registration only creates normal users. Run with: npm run seed:admin
export const seedAdmin = async (env: NodeJS.ProcessEnv): Promise<'created' | 'exists'> => {
  const input = loadSeedAdminConfig(env); // before connecting, so bad settings never reach the database
  try {
    await mongoose.connect(dbConfig.databaseUrl, { runtimeAdapters: { os } }); // `os`: see server.ts
    // The unique indexes must exist first, because on a new database they stop duplicate users.
    await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
    return await authService.ensureAdmin(input);
  } catch (error) {
    if (!(error instanceof authService.DuplicateUserError)) throw error;
    const variable = error.field === 'email' ? 'SEED_ADMIN_EMAIL' : 'SEED_ADMIN_USERNAME';
    throw new Error(`${variable} belongs to an existing user, who was not changed`, {
      cause: error,
    });
  } finally {
    await mongoose.disconnect();
  }
};

const main = async (): Promise<void> => {
  try {
    const result = await seedAdmin(process.env);
    console.info(
      result === 'created' ? 'Admin created' : 'An active admin already exists, nothing changed',
    );
  } catch (error) {
    console.error('Seeding failed:', error instanceof Error ? error.message : 'unknown error');
    process.exitCode = 1;
  }
};

// Only when run as a script, not when a test imports it.
if (require.main === module) void main();

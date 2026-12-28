import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { assertTestDatabase } from './helpers/assertTestDatabase';

// Jest sets NODE_ENV=test. Load test-only variables (never the dev .env) before any test runs.
// Native replacement for Lecture 02's `dotenv.config({ path: './.testenv' })`.
// Not process.loadEnvFile: it writes to Node's real environment, but each test file sees Jest's copy of it.
if (existsSync('.env.test')) {
  for (const [name, value] of Object.entries(parseEnv(readFileSync('.env.test', 'utf8')))) {
    process.env[name] ??= value; // variables that are already set (e.g. by CI) win
  }
}

// Here, because an error stops the whole test file. After an error in beforeAll or beforeEach,
// Jest still runs the cleanup hooks, and those delete data.
assertTestDatabase(process.env.DATABASE_URL);

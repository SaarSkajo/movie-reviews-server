import { existsSync } from 'node:fs';

// Jest sets NODE_ENV=test. Load test-only variables (never the dev .env) before any test runs.
// Native replacement for Lecture 02's `dotenv.config({ path: './.testenv' })`.
if (existsSync('.env.test')) {
  process.loadEnvFile('.env.test');
}

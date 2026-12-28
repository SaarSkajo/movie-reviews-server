import type { RegisterInput } from '../types/auth';
import { validateRegister } from '../types/userValidation';

const ENV_NAMES: Record<string, string> = {
  email: 'SEED_ADMIN_EMAIL',
  username: 'SEED_ADMIN_USERNAME',
  password: 'SEED_ADMIN_PASSWORD',
};

// The admin follows the same rules as anyone who registers.
// Not read at startup like the other config files, because only the seed script needs these values.
export const loadSeedAdminConfig = (env: NodeJS.ProcessEnv): RegisterInput => {
  const input = validateRegister({
    email: env.SEED_ADMIN_EMAIL,
    username: env.SEED_ADMIN_USERNAME,
    password: env.SEED_ADMIN_PASSWORD,
  });
  if (input.ok) return input.value;

  // Names and rules only: a value could be a password.
  const problems = Object.entries(input.details).map(
    ([field, rule]) => `${ENV_NAMES[field] ?? field}: ${rule}`,
  );
  throw new Error(`Invalid admin settings. ${problems.join('. ')}`);
};

import type { Config } from 'jest';

const config: Config = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src/'], // only src/ — never run the compiled copies in dist/
  testMatch: ['**/?(*.)+(spec|test).ts'], // .ts only (Lecture 02 B)
  testTimeout: 10000, // DB + bcrypt + supertest can exceed Jest's 5s default
  setupFiles: ['<rootDir>/src/tests/setupEnv.ts'],
  collectCoverageFrom: ['src/**/*.ts', '!src/tests/**', '!src/evaluation/**', '!src/app.ts'],
  coverageDirectory: 'coverage', // open coverage/lcov-report/index.html
};

export default config;

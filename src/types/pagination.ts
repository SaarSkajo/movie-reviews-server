import type { FieldErrors, ValidationResult } from './userValidation';

export interface Paging {
  page: number;
  limit: number;
}

// What every list route returns. `total` counts all the matching items, not only this page.
export interface Page<T> extends Paging {
  items: T[];
  total: number;
}

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

// A param that wasn't sent gets the default. Anything else that isn't digits becomes NaN, also a repeated param (an array).
const readWholeNumber = (value: unknown, defaultValue: number): number => {
  if (value === undefined) return defaultValue;
  return typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN;
};

// The rules for `page` and `limit` in every list route (000, "Search").
export const parsePaging = (query: Record<string, unknown>): ValidationResult<Paging> => {
  const page = readWholeNumber(query.page, 1);
  const limit = readWholeNumber(query.limit, DEFAULT_LIMIT);
  const details: FieldErrors = {};

  // The second check keeps the number of items to skip small enough to be exact.
  if (!(page >= 1) || !Number.isSafeInteger(page * MAX_LIMIT)) {
    details.page = 'Must be a whole number, 1 or more';
  }
  if (!(limit >= 1 && limit <= MAX_LIMIT)) {
    details.limit = `Must be a whole number from 1 to ${String(MAX_LIMIT)}`;
  }

  return Object.keys(details).length === 0
    ? { ok: true, value: { page, limit } }
    : { ok: false, details };
};

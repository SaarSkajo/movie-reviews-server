# 004 — Shared test setup and Movies tests (A1.4)

**Status:** Approved
**Branch:** `feature/004-test-setup`
**Issue:** #10
**PR:** (link once opened)

## 1. Goal

Every test file starts and ends the same way, creating a movie in a test takes one line, and the movie tests cover the
cases that are still missing. No application code changes. No LLM: this is about tests only.

**Already done in earlier steps:** Jest, ts-jest and supertest, the separate test database (`.env.test`), the guard that
stops tests on any other database, and most of the Movies API tests.

**Out of scope:** Saar's test files (see section 7), search (A1.8), login on the movie routes (A1.10), the coverage
threshold (A1.11).

## 2. API contract

No change.

## 3. What changes

- **`src/tests/helpers/testApp.ts`** (new)
  - `startTestApp()`: connects to the test database, waits for the indexes and returns the app. For `beforeAll`.
  - `stopTestApp()`: closes the connection. For `afterAll`.
  - `UNKNOWN_ID`: a valid id that no document has.
- **`src/tests/helpers/movieHelper.ts`** (new)
  - `validMovie`: a correct movie.
  - `createMovie(app, change?)`: creates a movie through the API and returns it. Reviews (A1.6) need a movie too, and when
    creating one needs a login (A1.10), only this function changes.
- **`src/tests/movieModel.test.ts`** (new): the movie rules, without a database, so they run fast.
- **`movies.e2e.test.ts`, `baseController.test.ts`, `health.test.ts`, `malformedJson.e2e.test.ts`**: use the helpers.

## 4. Decisions & trade-offs

| Decision                                              | Why                                                                   | Cost we accept                     |
| ----------------------------------------------------- | --------------------------------------------------------------------- | ---------------------------------- |
| `beforeAll` / `afterAll` stay visible in every file   | A reader sees what runs and when, as in the lecture                   | Two short repeated blocks per file |
| Tests create movies through the API, not the database | They also check that creating works, and will need a real login later | A little slower                    |
| Rules in unit tests, a few of each kind in E2E        | Unit tests are fast; E2E proves that a broken rule really returns 400 | Some rules are checked twice       |
| The per-file "is this a test database?" check is gone | `setupEnv.ts` already stops the whole file before any code runs       | One guard instead of two           |

## 5. Test plan

The code exists already, so new tests can't start RED. Instead, **we break the code on purpose** and check that a test
fails, then restore it.

- [x] **Model, no database (`movieModel.test.ts`)**
  - [x] Values exactly on the limit are accepted: years 1888 and current + 5, title of 200 characters, director and actor
        name of 100, description of 2000, 2 and 50 actors, all 21 genres
  - [x] Values just past the limit are rejected, each on the right field
  - [x] The unique index is on title and year, and ignores letter case
- [x] **API (`movies.e2e.test.ts`)**
  - [x] A client can't set `_id`, `createdAt` or `updatedAt`, in POST or PUT
  - [x] PUT changes `updatedAt` and keeps `createdAt`
  - [x] Several requests create the same movie at the same moment: exactly one 201, the others 409, one movie saved
  - [x] An unexpected error while saving → 500 without internal details
- [x] All existing tests still pass
- [x] Each rule broken on purpose makes at least one test fail

## 6. Evaluation plan

Not applicable: no AI features.

## 7. Plan self-review (gaps found)

- **Lecture 02 B wasn't available** when this was written. The plan follows the "Jest mechanics" section of `CLAUDE.md`.
  Compare with the slides before the PR.
- **Saar's open PR #28 changes `auth.e2e.test.ts`, `seedAdmin.db.test.ts` and `authHelper.ts`.** We don't touch Saar's test files, to
  avoid conflicts. They can move to `startTestApp()` later.
- **Unblocks others:** Saar's route protection waits for #10, and Noa's review tests need `createMovie`.

## 8. Progress

- [x] Plan approved
- [x] Helpers written, existing tests use them
- [x] New tests GREEN, and shown to fail when the code is broken
- [x] `npm run check` and review checklist passed
- [ ] PR merged, branch deleted

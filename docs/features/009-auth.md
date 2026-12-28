# 009 — Auth: User model, register, login, authMiddleware, admin seed (A1.9)

**Status:** Approved
**Branches:** `feature/009-auth` (first part), `feature/009-auth-middleware` (second part, from `main` after the first is merged)
**Issue:** #15
**PRs:** #21 (first part), #26 (second part)

## Context

Movies and reviews need an owner, and only logged-in users may write. This step adds accounts, login and token checking.
A1.10 builds on it. The contract comes from `docs/features/000-assignment-1-decisions.md` ("000" below) and Lecture 02 A.

### Two PRs

| PR     | Content                                                                                                                  | PR description says              |
| ------ | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------- |
| First  | This plan, `User` model, register, login, field validation, `authConfig`, `registerAndLogin()` helper, their tests       | "First part of #15"              |
| Second | `verifyAccessToken`, `authMiddleware`, `/auth/me`, `ensureAdmin` + seed script + its env vars, their tests, roadmap tick | "Second part of #15. Closes #15" |

## Where do `GET /users` and `DELETE /users/:id` belong? → A1.10

- Both are admin-only. The admin check is route protection, which is A1.10's topic.
- Deleting a user also revokes their refresh tokens, which is A1.10's logic.
- Nothing in A1.9 needs them. A1.9 only makes sure a user with `deletedAt` set is refused.

A1.10 stays one step and one issue (#16), with these two routes added to it.

## 1. Goal

A visitor can register and log in, and the server can tell who is calling.

- **LLM:** none, and none is justified. Without one we use hashing, signatures and exact lookups, which must be exact.
- **Data we supply:** the user's own input and our database. No model knowledge is involved.
- **Out of scope (A1.10):** `/auth/refreshToken`, `/auth/logout`, admin check, `/users`, protecting movie/review routes.

## 2. API contract

| Method | Path             | Auth | Request                         | Success                                   | Errors          |
| ------ | ---------------- | ---- | ------------------------------- | ----------------------------------------- | --------------- |
| POST   | `/auth/register` | —    | `{ email, username, password }` | 201 user, no tokens                       | 400 / 409 / 500 |
| POST   | `/auth/login`    | —    | `{ email, password }`           | 200 `{ accessToken, refreshToken, user }` | 400 / 401 / 500 |
| GET    | `/auth/me`       | JWT  | —                               | 200 user                                  | 401 / 403 / 500 |

`POST /auth/register` with `{ "email": "Dana@Example.com", "username": "dana", "password": "S3cret-pass" }` → 201.
`/auth/me` returns the same shape:

```json
{
  "_id": "6766f0a1c2d3e4f5a6b7c8d9",
  "email": "dana@example.com",
  "username": "dana",
  "role": "user"
}
```

`POST /auth/login` with `{ "email": "dana@example.com", "password": "S3cret-pass" }` → 200:

```json
{
  "accessToken": "<jwt>",
  "refreshToken": "<jwt>",
  "user": {
    "_id": "6766f0a1c2d3e4f5a6b7c8d9",
    "email": "dana@example.com",
    "username": "dana",
    "role": "user"
  }
}
```

| Case                                       | Response                                                                  |
| ------------------------------------------ | ------------------------------------------------------------------------- |
| Invalid registration                       | 400 `{ "message": "Invalid input", "details": { "username": "..." } }`    |
| Email / username taken (any letter case)   | 409 `{ "message": "Email already exists" }` / `"Username already exists"` |
| Login field missing, empty or not a string | 400                                                                       |
| Wrong email **or** wrong password          | 401 `{ "message": "Invalid email or password" }`                          |
| No token                                   | 401 `{ "message": "Missing access token" }`                               |
| Bad signature, expired, or a refresh token | 403 `{ "message": "Invalid or expired token" }`                           |
| Valid token, user deleted or missing       | 401 `{ "message": "User no longer exists" }`                              |

A `role` in the register body is ignored: the new user is always `user`.

## 3. Architecture (top-down)

- **`src/server.ts`**: `app.use('/auth', authRouter)`, and `errorHandler` after all the routers.
- **`middlewares/errorHandler.ts`** (added after the review): malformed JSON → 400 `{ "message": "Malformed JSON" }`, other
  client errors found by Express keep their 4xx status, anything else → generic 500. It never logs the request body.
  It covers `/movies` too. A1.11 moves the controllers' error handling into it.
- **`routes/authRoutes.ts`**: `/register`, `/login` → controller; `/me` → `authMiddleware` → controller.
- **`middlewares/authMiddleware.ts`**:
  1. Take the token after the space in `Authorization` (`JWT` or `Bearer`). None → 401.
  2. `authService.verifyAccessToken` fails → 403.
  3. `userService.findActiveById` returns nothing → 401.
  4. Set `req.user`.
- **`controllers/authController.ts`**: check input (Express 5 leaves `req.body` undefined when there is no body), call the
  service, map known errors to 400/401/409. Anything else: log it and return a generic 500 (A1.11 centralises this).
- **`services/authService.ts`**
  - `register`: check email, then username → `bcrypt.hash` → save → public user. A duplicate-key error (11000) from two
    simultaneous requests also becomes a 409.
  - `login`: find an active user → `bcrypt.compare` → sign both tokens → `$push` the refresh token → tokens + public user.
  - `verifyAccessToken`: `jwt.verify` limited to `HS256`, plus a type guard on the payload. No `any`.
  - `ensureAdmin`: used by the seed script.
- **`services/userService.ts`**: `findActiveById` (second PR), `toPublicUser` (returns only `_id`, `email`, `username`, `role`).
  A1.10 adds list and soft delete here.
- **`models/userModel.ts`**: `IUser` as in 000.
  - `password`, `refreshTokens`, `deletedAt` are `select: false`; `timestamps: true`.
  - `email`, `username`, `password` validators apply only while `deletedAt` is not set.
  - Unique index on `email`; unique case-insensitive index on `username` (collation strength 2, also used in lookups).
- **`types/auth.ts`**: `TokenPayload`, `PublicUser`, `req.user` typing. A normal `.ts` module, because `ts-node` doesn't
  pick up a stray `.d.ts`.
- **`types/userValidation.ts`**: shared field checks, used by the controller and the seed script. Zod replaces them later.
- **`config/authConfig.ts`**: reads secrets and expirations once and turns `15m` / `3s` / `7d` into seconds. Startup fails if
  a value is missing or malformed, or if both secrets are equal.
- **`config/seedAdminConfig.ts`**: checks the `SEED_ADMIN_*` values with the registration rules. Errors name the variable, never
  its value. Read only by the seed script, so the server starts without them.
- **`scripts/seedAdmin.ts`** + `npm run seed:admin` (same `node --env-file` pattern as `npm run eval`): connect →
  `ensureAdmin` → disconnect.
  - An active admin exists → do nothing.
  - Email or username belongs to a normal user → exit 1. Never silently promote someone.
- **llm/ / embedding/**: not used, so no provider interface is touched.
- **New env vars** in `.env.example`: `SEED_ADMIN_EMAIL`, `SEED_ADMIN_USERNAME`, `SEED_ADMIN_PASSWORD`. Only the seed
  script reads them. You add real values to your own `.env`.
- **New dependencies (approving the plan approves these):** `bcrypt`, `jsonwebtoken`; dev: `@types/bcrypt`,
  `@types/jsonwebtoken`.
- **Docs:** `requests.rest` entries, and Swagger docs if A1.5 is merged by then (otherwise a follow-up noted on #11).

## 4. Decisions & trade-offs

| Decision                                                       | Why                                                                                     |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Login already issues and stores a refresh token                | The 000 contract returns it; A1.10 then adds only its use                               |
| Refresh token contains `_id` + random `jti`; access only `_id` | Two logins in the same second still give different tokens                               |
| Refresh tokens stored as plain text                            | Follows the lecture. Hashing them is safer if the DB leaks, but goes beyond the course  |
| bcrypt cost 10                                                 | The usual default, and fast enough for tests                                            |
| Login with an unknown email still runs one bcrypt compare      | Response time doesn't reveal which emails exist                                         |
| Login with a password over 72 bytes → 401                      | bcrypt ignores the rest, so "correct password + extra text" would otherwise be accepted |
| Login doesn't check the password rules                         | A password that breaks the rules is simply wrong: 401                                   |
| Every field must be a string                                   | Blocks query injection such as `{ "email": { "$ne": null } }`                           |

## 5. Test plan (Jest, written first)

**E2E: `src/tests/auth.e2e.test.ts`** (real test DB; `await User.init()` in `beforeAll` so the unique indexes exist)

- [x] Register: 201 and the exact body; email lowercased; password stored as a hash; `role: "admin"` in the body ignored
- [x] Register 400: each field missing, not a string or invalid; `@deleted.invalid`; password of 7 characters, over 72 bytes, or missing a capital letter, digit or symbol; no body
- [x] Register 409: duplicate email and username, including different letter case
- [x] Login: 200 with both tokens and the user; refresh token saved in the DB; two quick logins give different refresh tokens
- [x] Login 400 for a missing or object value; the same 401 body for a wrong email and a wrong password
- [x] `/me`: 200 with `JWT` and with `Bearer`; 401 with no token; 403 for a garbage, expired or refresh token
- [x] `/me`: 401 when the user is removed, and when `deletedAt` is set
- [x] No response contains `password`, `refreshTokens`, `deletedAt` or `__v`

**Unit and integration, per layer**

- [x] Controller (mock: `authService`): error → status mapping; unexpected error → generic 500
- [x] Middleware (mocks: `authService`, `userService`): header parsing, 401 vs 403, sets `req.user`, calls `next` once
- [x] `authService` (mocks: `User`, `bcrypt`; `jsonwebtoken` is real, so real tokens are checked): hashes before saving, 11000 → duplicate error, compare on
      unknown email, payload guard, `ensureAdmin` (creates / does nothing / refuses to promote)
- [x] `errorHandler`: malformed JSON on `/auth` and `/movies`, other client errors, generic 500, the body is never logged
- [x] Validation helpers and `authConfig`: limits, multi-byte passwords, bad durations, equal secrets
- [x] `User` model (test DB): both unique indexes, hidden fields, validators skipped once `deletedAt` is set

**Test database guard** (added after the review): `src/tests/helpers/assertTestDatabase.ts`, called by `setupEnv.ts`. It stops every
test file unless the database name ends with `-test`. The checks inside the suites stay as a second layer.

**Helper:** `src/tests/helpers/authHelper.ts` with `registerAndLogin()`, for Shir's and Noa's tests too. A new file, so no
conflict with Shir's helpers. Expired tokens are signed as already expired, so no test has to sleep.

## 6. Evaluation plan

Not applicable: no AI in this feature.

## 7. Plan self-review

### Risks

- **Blocked by #8 (resolved: merged).** `initApp()` didn't connect to MongoDB yet. Working top-down, E2E RED, controller, middleware and
  service (mocked) can be done first. The model tests and E2E GREEN need #8 merged into the branch. I won't build a second
  DB connection.
- **`src/server.ts` and `config/`** are also touched by A1.2. We keep to one line and a separate `authConfig.ts`.
- **CLAUDE.md** asks for Zod in `config/`. Zod arrives in Lecture 03, so `authConfig` uses manual checks until then.
- **PR size:** splitting into two PRs keeps each one closer to the 400-line target.
- **Expired refresh tokens** pile up in the array. A1.10 should drop them during rotation.

### Resolved with Saar

1. **Passwords are never trimmed**: trimming would silently change what the user typed. Exception added to 000.
2. **`req.user` is `PublicUser`**: the user is already loaded, so `/me` needs no second query and A1.10's admin check gets
   the current role. `CLAUDE.md` updated.
3. **Two PRs** for this step, see "Two PRs" above.
4. **A1.10 is not split.** `GET /users` and `DELETE /users/:id` are added to it.

## 8. Verification

1. `npm run check` passes with MongoDB running, and CI is green (its workflow already has MongoDB and the auth variables).
2. `npm run seed:admin` twice: the first run creates the admin, the second changes nothing.
3. `npm run devstart`, then `requests.rest`: register → login → `/auth/me` with the token, then without it (401).

## 9. Progress

- [x] Plan approved

**First PR**

- [x] E2E RED (register, login)
- [x] Layers GREEN: controller ☑ service ☑ model ☑
- [x] `registerAndLogin()` helper
- [x] `requests.rest` (Swagger: follow-up on #11, A1.5 isn't merged yet)
- [x] E2E GREEN, `npm run check` passes
- [x] Review checklist passed (`/review-changes`)
- [x] PR merged, branch deleted

**Second PR**

- [x] E2E RED (`/auth/me`)
- [x] Layers GREEN: middleware ☑ controller ☑ service ☑
- [x] Seed script, `.env.example`, `requests.rest` (Swagger: follow-up on #11, A1.5 isn't merged yet)
- [x] E2E GREEN, `npm run check` passes
- [x] Review checklist passed (`/review-changes`)
- [x] Roadmap: A1.9 ticked, marker moved to A1.10
- [ ] PR merged, branch deleted

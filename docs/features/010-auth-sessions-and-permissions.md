# 010 — Refresh rotation, logout, admin routes, route protection (A1.10)

**Status:** Approved
**Issue:** #16 (one step, one issue, three PRs)
**Contract:** `000-assignment-1-decisions.md` ("000" below), the comments on #16, and Lecture 02 A

| PR  | Branch                      | Content                                                          | Can start                  | PR description says                 |
| --- | --------------------------- | ---------------------------------------------------------------- | -------------------------- | ----------------------------------- |
| 1   | `feature/010-refresh`       | This plan, email limit (first commit), refresh, logout           | Now                        | "First part of #16"                 |
| 2   | `feature/010-admin-routes`  | Admin check, `GET /users`, `DELETE /users/:id`                   | After PR 1 is merged       | "Second part of #16"                |
| 3   | `feature/010-protect-write` | Login required to write, `Movie.createdBy`, owner-or-admin check | After #10 and #12 are done | "Third part of #16. **Closes #16**" |

PR 3 also ticks A1.10 in the roadmap and moves Saar's marker. Until then the marker stays on A1.10.

## 1. Goal

Users stay logged in safely and can log out. Admins can list and delete users. Only the right people can change movies and reviews.

- **Without an LLM:** this is how we do it: signatures, exact lookups and id comparisons.
- **Is an LLM justified?** No. Access decisions must be exact, repeatable and explainable.
- **Data we supply:** the token, the `User` document, and the owner stored on the movie or review.
- **Out of scope:** `PUT /users/:id`, search and paging of movies (A1.8), ratings (A1.7), central error handling (A1.11).

## 2. API contract

### PR 1: email limit, refresh, logout

| Method | Path                 | Auth | Request            | Success                             | Errors          |
| ------ | -------------------- | ---- | ------------------ | ----------------------------------- | --------------- |
| POST   | `/auth/register`     | —    | unchanged          | unchanged                           | 400 / 409 / 500 |
| POST   | `/auth/refreshToken` | —    | `{ refreshToken }` | 200 `{ accessToken, refreshToken }` | 400 / 403 / 500 |
| POST   | `/auth/logout`       | —    | `{ refreshToken }` | 204, no body                        | 400 / 403 / 500 |

| Case (refresh and logout behave the same)                | Response                                                                       | Effect on stored tokens          |
| -------------------------------------------------------- | ------------------------------------------------------------------------------ | -------------------------------- |
| Token missing, empty or not a string; no body            | 400 `{ "message": "Invalid input", "details": { "refreshToken": "Required" }}` | None                             |
| Bad signature, expired, or an access token               | 403 `{ "message": "Invalid or expired token" }`                                | None: we can't trust whose it is |
| Valid signature but not stored (already used: **reuse**) | Same 403                                                                       | **All** of the user's removed    |
| User deleted or missing                                  | Same 403                                                                       | None                             |

Registration with an email over 254 characters (after trimming) → 400 with `details.email`. 254 is accepted.

### PR 2: admin routes

| Method | Path         | Auth  | Request                | Success                             | Errors                      |
| ------ | ------------ | ----- | ---------------------- | ----------------------------------- | --------------------------- |
| GET    | `/users`     | admin | query: `page`, `limit` | 200 `{ items, total, page, limit }` | 400 / 401 / 403 / 500       |
| DELETE | `/users/:id` | admin | —                      | 204, no body                        | 400 / 401 / 403 / 404 / 500 |

`GET /users?limit=1` → 200, newest first, without deleted users:

```json
{
  "items": [
    {
      "_id": "6766f0a1c2d3e4f5a6b7c8d9",
      "email": "dana@example.com",
      "username": "dana",
      "role": "user"
    }
  ],
  "total": 12,
  "page": 1,
  "limit": 1
}
```

| Case                                                         | Response                                                                  |
| ------------------------------------------------------------ | ------------------------------------------------------------------------- |
| Logged in but not an admin, whatever the id or query         | 403 `{ "message": "Admin access required" }`                              |
| `page` or `limit` not a whole number ≥ 1, repeated, or empty | 400 `{ "message": "Invalid input", "details": { "page": "..." } }`        |
| `limit` over 100                                             | 400, not silently lowered (000: a bad value → 400)                        |
| Page past the end                                            | 200 with empty `items`                                                    |
| Malformed id                                                 | 400 `{ "message": "Invalid user id" }`                                    |
| Unknown or already deleted user                              | 404 `{ "message": "User not found" }`                                     |
| Admin deletes their own account                              | 403 `{ "message": "You can't delete your own account" }`, nothing changes |

### PR 3: route protection and ownership

| Route                                       | Guest | Logged in, not the owner | Owner or admin |
| ------------------------------------------- | ----- | ------------------------ | -------------- |
| All `GET` movie and review routes           | 200   | 200                      | 200            |
| `POST /movies`, `POST /movies/:id/reviews`  | 401   | 201 (becomes the owner)  | 201            |
| `PUT /movies/:id`, `PUT /reviews/:id`       | 401   | 403                      | 200            |
| `DELETE /movies/:id`, `DELETE /reviews/:id` | 401   | 403                      | 204            |

- Not the owner → 403 `{ "message": "Only the owner or an admin can do this" }`.
- Order: token 401/403 → 400 → 404 → ownership 403 → 409.
- An owner in a **POST** body is ignored. An immutable field in a **PUT** (`createdBy`; for reviews `movie`, `user`) → 400.
- Movies now include `"createdBy": { "_id": "...", "username": "dana" }`, or `"username": "Deleted user"` after a soft delete.

## 3. Architecture (top-down)

### PR 1

- **`routes/authRoutes.ts`**: `POST /refreshToken`, `POST /logout`. No `authMiddleware`: the access token has usually expired by then.
- **`controllers/authController.ts`**: `refreshToken`, `logout`. Validate, call the service, map `InvalidRefreshTokenError` → 403.
  Other errors go to `errorHandler`, which logs only the stack, because a database error object could contain a token.
- **`types/userValidation.ts`**: `isValidEmail` also checks length ≤ 254, so registration, the model and the admin seed all get it.
  The message states the limit. New `validateRefreshToken`.
- **`services/authService.ts`**
  - One private `verifyToken(token, secret)`, shared by access and refresh tokens.
  - `refresh(token)`:
    1. Verify the signature and expiry. Fails → `InvalidRefreshTokenError`.
    2. Load the active user's tokens and `$pull` the ones that no longer verify (expired). Before step 3, so a failure here
       doesn't cost the client their token.
    3. Sign a new pair. Replace the old token in **one** `updateOne` that matches the user, not deleted, and the old token.
    4. Nothing matched → reuse: set `refreshTokens` to `[]`, then `InvalidRefreshTokenError`.
  - `logout(token)`: verify → one `updateOne` that matches the token and `$pull`s it → nothing matched → same as step 4.
- **`types/auth.ts`**: `TokenPair`; `LoginResult` extends it.
- **`models/`**: no schema change, only the stricter email check.

### PR 2

- **`src/server.ts`**: one line, `app.use('/users', userRouter)`.
- **`routes/userRoutes.ts`**: `authMiddleware` → `requireAdmin` → controller, for both routes.
- **`middlewares/requireAdmin.ts`**: `req.user.role` isn't `admin` → 403. The role comes from the database on every request, never from the token.
- **`controllers/userController.ts`**: `list`, `remove`. Check input, call the service, map `UserNotFoundError` → 404 and
  `SelfDeleteError` → 403. It doesn't use `BaseController` (decided in 003).
- **`types/pagination.ts`**: `Page<T>` and `parsePaging(query)`. Reviews (A1.6) and search (A1.8) need the same rules.
- **`services/userService.ts`**
  - `listActive({ page, limit })`: filter out deleted users, sort `createdAt` then `_id` descending, skip/limit, count, `toPublicUser`.
  - `softDelete(id, adminId)`:
    1. Find with `deletedAt: { $exists: false }`. Nothing → `UserNotFoundError`.
    2. Same `_id` as the admin → `SelfDeleteError`. Compare the **loaded** id, because the id in the URL may be in uppercase hex.
    3. Set the fields from 000, rule 3, and `save()`, so the conditional validators run.
    4. The save also requires "not deleted yet" (`$where` on the document). If another request was first → `UserNotFoundError`.
- **`models/userModel.ts`**: no change.

### PR 3

Re-check this part against `main` before starting: #10, #12 and maybe A1.7/A1.8 will have changed these files.

- **`routes/`**: `authMiddleware` on every write route in `movieRoutes` and `reviewRoutes`.
- **`services/ownershipService.ts`**: `canModify(user, ownerId)`: the owner or an admin. The only place with this rule.
- **`controllers/baseController.ts`** (Shir's file, shared): small optional hooks. Their defaults keep today's behaviour.
  Whoever needs a hook first adds it (Noa in A1.6 or this PR), and the other reuses it.
  - Fields the server adds on create (the owner from `req.user`).
  - A list of immutable fields → 400 on PUT.
  - An "is this allowed?" check between 404 and saving. `remove` becomes find → check → delete.
- **`controllers/movieController.ts`** and the review controller: fill in the hooks for `createdBy` / `user`.
- **`models/movieModel.ts`**: `createdBy`: `User` ref, required, immutable. Not part of `MovieFields`.
- **`services/userService.ts`**: `toAuthor(user)` → `{ _id, username }` or "Deleted user". It checks `deletedAt`, not the username,
  because anyone may register a name like `deleted-foo`. Reuse Noa's version if A1.6 already has one.

### All PRs

- **llm/ / embedding/:** not used, so no provider interface is touched. **New env vars and dependencies:** none.
- **Docs:** `requests.rest`, and Swagger if A1.5 is merged by then (otherwise a follow-up comment on #11, as in A1.9).

## 4. Decisions & trade-offs

| Decision                                                     | Why                                                                                     | Cost we accept                                                                                    |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Atomic `updateOne`, not the lecture's find → change → `save` | Two requests with the same token can't both succeed                                     | Slightly different code from the slides                                                           |
| Any reuse removes all tokens, with no grace period           | 000 and the lecture                                                                     | Refreshing twice at once, or logging out twice, logs out every device                             |
| Token in the body, 400 if missing, logout → 204              | 000. The lecture uses the header, 401 and 200                                           | Differs from the slides                                                                           |
| Access tokens still work after logout, up to 15 minutes      | Normal for JWT; checking every token in the database would defeat their purpose         | A stolen access token stays usable until it expires                                               |
| A deleted user's refresh token → 403, not 401                | 000 allows only 400/403 here. The 401 rule is about access tokens                       | One clarifying line in 000                                                                        |
| Expired tokens are removed only during a refresh             | Planned in 009, and keeps login unchanged                                               | They stay for a user who only ever logs in                                                        |
| An admin may delete another admin                            | 000 forbids only deleting yourself                                                      | Two admins deleting each other at the same moment could leave none; `npm run seed:admin` fixes it |
| Ownership hooks in `BaseController`                          | The order 404 → 403 → 409 sits in the middle of its methods; overriding would copy them | Changes a shared file (003 expected overriding)                                                   |
| Clear the development database in PR 3                       | Old movies have no `createdBy` (already agreed in 002)                                  | Local test data is lost                                                                           |

## 5. Test plan (Jest, written first)

Access tokens live 3 seconds in tests, so each test logs in for itself instead of sharing a token.

### PR 1

- [x] **E2E** (register: `auth.e2e.test.ts`; refresh and logout: `authSessions.e2e.test.ts`)
  - [x] Register: 254-character email → 201, 255 → 400, 254 plus surrounding spaces → 201
  - [x] Refresh: 200 with exactly two new tokens; the new access token works on `/auth/me`; the new refresh token works too
  - [x] Real expiry, as in the lecture: wait until the access token expires → 403 → refresh → 200
  - [x] Reuse: old token → 403, and then the newest token and another device's token → 403 as well
  - [x] Two simultaneous refreshes with one token: exactly one 200, one 403, and no tokens left
  - [x] Logout: 204 with an empty body; that token can't refresh; another device still can
  - [x] Logout with a used token → 403 and every token is removed
  - [x] Both routes: 400 for missing, empty, object and no body; 403 for garbage, expired, access token, deleted user
  - [x] A garbage or expired token doesn't remove any stored token
  - [x] Refresh removes expired tokens from the database and keeps the other devices' tokens
- [x] **Controller** (mock: `authService`): error → status; an unexpected error → generic 500, and no token in the log
- [x] **Service** (mock: `User`; real `jsonwebtoken`): the update matches the old token and "not deleted"; nothing matched → clears all;
      invalid token → no database call
- [x] **Validation**: email 254/255, also through the model and `loadSeedAdminConfig`; `validateRefreshToken`

### PR 2

- [x] **E2E (`users.e2e.test.ts`)**
  - [x] Both routes: guest 401, bad token 403, normal user 403; a normal user also gets 403 for an unknown or malformed id
  - [x] List: exact body, newest first, no deleted users in `items` or `total`, no private fields
  - [x] Paging: defaults, second page, past the end; 400 for `0`, `-1`, `1.5`, `abc`, empty, repeated, `limit=101` and a huge `page`
  - [x] Delete: 204; then login → 401, access token → 401, refresh → 403; a second delete → 404
  - [x] The deleted user's email and username can be registered again
  - [x] Delete yourself → 403 and still active, also with the id in uppercase
  - [x] 400 malformed id, 404 unknown id
- [x] **Database test** (asked for in #16): load with `findById`, soft-delete through the service, then read the **raw** document:
      no `password`, empty `refreshTokens`, `deletedAt` set, email and username replaced
- [x] **Database test**: two simultaneous deletes → one succeeds, one `UserNotFoundError`
- [x] **Middleware / controller / service** (lower layer mocked): `requireAdmin`; error → status; `parsePaging` limits
- [x] **Helper:** `loginAsAdmin(app)` in `authHelper.ts`

### PR 3

- [ ] **E2E (`permissions.e2e.test.ts`)**: every cell of the table in section 2, for movies and reviews
  - [ ] The owner comes from the token even if the body sends another one
  - [ ] PUT with an immutable field → 400 and nothing changes
  - [ ] Not the owner: 400 and 404 come before 403, and 403 comes before 409; the item is unchanged
  - [ ] Owner deleted: "Deleted user" is shown, another user gets 403, an admin can edit and delete
- [ ] **`baseController.test.ts`**: the existing tests pass **unchanged**; new tests for each hook
- [ ] **`canModify`**: owner, other user, admin, ObjectId vs string
- [ ] **Movie and review tests** (Shir's and Noa's): write requests send a token, and movies expect `createdBy`

## 6. Evaluation plan

Not applicable: no AI in this feature.

## 7. Plan self-review (gaps found)

### Resolved with Saar

1. **Deleting a movie's reviews** (000, rule 2) is part of A1.6 (Noa), recorded on #12.
2. **Small optional hooks in `BaseController`** are approved. Whoever needs a hook first adds it, and the other reuses it.
   Noa probably needs "fields the server adds on create" first, for a review's `user` and `movie`. Recorded on #12 and #16.

### Risks and notes

- **PR 1 edits 000** (email rule, 403 for a deleted user's refresh token), so every collaborator at that time must approve it.
  Noa is invited but hasn't joined yet (checked 2026-12-29). Today that means Shir; if Noa joins before the merge, Noa too.
- **Noa needs `authMiddleware` before PR 3**: A1.6 already uses it to create, edit and delete a review, and takes the review's
  `user` from `req.user`. PR 3 then adds the ownership check and anything still missing. Recorded on #12.
- **`parsePaging` may be needed elsewhere first** (A1.6, A1.8). Whoever merges first adds it, the others reuse it.
- **Until PR 3 is merged, anyone can change movies.** Accepted: nothing is deployed.
- **PR 3 will probably exceed 400 lines**, because most movie tests need a token. The application code stays small.
- **Mongoose behaviour to prove, not assume:** that `$unset` reaches a field that wasn't loaded, and that `$where` blocks a second
  delete. If the second save fails, Mongoose may throw either `VersionError` or `DocumentNotFoundError`, so we handle both.
  **Result (PR 2):** both are proven in `userService.db.test.ts`. Resetting `refreshTokens` also makes Mongoose check the document's
  version, so either guard alone blocks the second delete. We keep `$where` because it states the rule explicitly.
- **Not loading `refreshTokens` before a soft delete is on purpose**: if it were loaded and already empty, Mongoose would see no
  change, and a login at that moment could leave a token behind.

## 8. Verification

1. `npm run check` passes with MongoDB running, and CI is green, for every PR.
2. PR 1, with `requests.rest`: login → refresh → refresh again with the old token (403) → the new token fails too (403).
3. PR 2: `npm run seed:admin` → login as admin → list → delete a user → that user can't log in.
4. PR 3: two users; the second can't edit or delete the first one's movie, and the admin can.

## 9. Progress

- [x] Plan approved

**PR 1**

- [x] Email limit: tests RED → GREEN, 000 updated
- [x] E2E RED (refresh, logout)
- [x] Layers GREEN: controller ☑ service ☑
- [x] `requests.rest`, Swagger or a comment on #11
- [ ] `npm run check` and `/review-changes` passed
- [ ] Approved by every current collaborator, merged, branch deleted

**PR 2**

- [x] E2E RED (`/users`)
- [x] Layers GREEN: middleware ☑ controller ☑ service ☑ database tests ☑
- [x] `requests.rest`, Swagger or a comment on #11
- [ ] `npm run check` and `/review-changes` passed
- [ ] PR merged, branch deleted

**PR 3**

- [ ] #10 and #12 merged; PR 3 parts of this plan re-checked against `main`
- [ ] E2E RED (permissions)
- [ ] Layers GREEN: routes ☐ controllers ☐ service ☐ model ☐
- [ ] Existing movie and review tests updated
- [ ] `requests.rest`, Swagger or a comment on #11
- [ ] `npm run check` and `/review-changes` passed
- [ ] Roadmap: A1.10 ticked, marker moved
- [ ] PR merged (closes #16), branch deleted

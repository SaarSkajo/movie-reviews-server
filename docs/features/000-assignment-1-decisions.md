# 000 — Assignment 1 design decisions

**Status:** Ready for approval (by every current collaborator)
**Branch:** `feature/000-assignment-1-decisions`
**PR:** (link once opened)

Sections 1–6 are the decisions. Section 7 records why the less obvious ones were made, plus what is still open.

## 1. Goal

A REST API for movies and reviews: users register, add movies, and review and rate them; anyone can browse and search.
This file is the shared contract for steps A1.1–A1.12, so the three tracks can work in parallel.

**LLM:** none in Assignment 1. Everything here is exact CRUD, filtering and arithmetic, which a database does correctly,
cheaply and deterministically. All data comes from users through the API.

**Out of scope:** email verification, password reset, images, rate limiting, LLM features.

### Actors

| Actor | Who                                                                                           |
| ----- | --------------------------------------------------------------------------------------------- |
| Guest | Not logged in                                                                                 |
| User  | Logged in, `role: "user"`                                                                     |
| Owner | The user who created the movie or review                                                      |
| Admin | `role: "admin"`. The first admin is created by a seed script. Nobody can register as an admin |

### Permissions

| Action                            | Guest | User | Owner | Admin |
| --------------------------------- | ----- | ---- | ----- | ----- |
| Read movies and reviews           | ✅    | ✅   | ✅    | ✅    |
| Create a movie or review          | 401   | ✅   | —     | ✅    |
| Edit or delete a movie            | 401   | 403  | ✅    | ✅    |
| Edit or delete a review           | 401   | 403  | ✅    | ✅    |
| `GET /users`, `DELETE /users/:id` | 401   | 403  | —     | ✅    |
| `GET /auth/me`                    | 401   | ✅   | —     | ✅    |

An admin can't delete their own account (403), so at least one admin always remains.

## 2. API contract

Routes are nested where the movie is the context, and flat where the review's own `_id` is enough.
"JWT" means `Authorization: JWT <token>` (`Bearer` also works). Any route can also return 500.
"Page" means `{ items, total, page, limit }`.

| Method | Path                  | Auth           | Request                         | Success                                   | Errors                      |
| ------ | --------------------- | -------------- | ------------------------------- | ----------------------------------------- | --------------------------- |
| POST   | `/auth/register`      | —              | `{ email, username, password }` | 201 user, no tokens                       | 400 / 409                   |
| POST   | `/auth/login`         | —              | `{ email, password }`           | 200 `{ accessToken, refreshToken, user }` | 400 / 401                   |
| POST   | `/auth/refreshToken`  | —              | `{ refreshToken }`              | 200 `{ accessToken, refreshToken }`       | 400 / 403                   |
| POST   | `/auth/logout`        | —              | `{ refreshToken }`              | 204, no body                              | 400 / 403                   |
| GET    | `/auth/me`            | JWT            | —                               | 200 user                                  | 401 / 403                   |
| GET    | `/movies`             | —              | query, see "Search"             | 200 page of movies                        | 400                         |
| POST   | `/movies`             | JWT            | all movie fields                | 201 movie                                 | 400 / 401 / 403 / 409       |
| GET    | `/movies/:id`         | —              | —                               | 200 movie                                 | 400 / 404                   |
| PUT    | `/movies/:id`         | owner or admin | any movie fields                | 200 movie                                 | 400 / 401 / 403 / 404 / 409 |
| DELETE | `/movies/:id`         | owner or admin | —                               | 204, no body                              | 400 / 401 / 403 / 404       |
| GET    | `/movies/:id/reviews` | —              | `page`, `limit`                 | 200 page of reviews                       | 400 / 404                   |
| POST   | `/movies/:id/reviews` | JWT            | `{ rating, text? }`             | 201 review                                | 400 / 401 / 403 / 404 / 409 |
| GET    | `/reviews/:id`        | —              | —                               | 200 review                                | 400 / 404                   |
| PUT    | `/reviews/:id`        | owner or admin | `{ rating?, text? }`            | 200 review                                | 400 / 401 / 403 / 404       |
| DELETE | `/reviews/:id`        | owner or admin | —                               | 204, no body                              | 400 / 401 / 403 / 404       |
| GET    | `/users`              | admin          | `page`, `limit`                 | 200 page of users                         | 400 / 401 / 403             |
| DELETE | `/users/:id`          | admin          | —                               | 204, no body                              | 400 / 401 / 403 / 404       |

### Conventions

- **Status codes:** 200 · 201 created · 204 delete and logout · 400 invalid input or malformed ObjectId · 401 no token, wrong
  login details, or the token's user is deleted · 403 not allowed, or an invalid or expired token · 404 not found ·
  409 duplicate · 500 unexpected.
- **Order of checks:** token 401/403 → admin role 403 → 400 → 404 → ownership 403 → 409. The role comes before 404, so a
  normal user can't use `DELETE /users/:id` to find out which ids exist.
- **Error body:** `{ "message": string, "details"?: ... }`. Never a stack trace or internal message. Malformed JSON → 400
  and an unknown URL → 404, in the same format.
- **JSON:** camelCase. `_id` stays as `_id`; `__v` is hidden.
- **PUT is a partial update.** Only the sent fields change, and every sent field is validated.
  Sending an immutable field → 400: `movie.createdBy`, `review.movie`, `review.user`, `user.role`. (`user.role` is a rule for
  any future route: Assignment 1 has no `PUT /users/:id`.) A body with no editable fields → 400.
  For a review, `text: ""` removes the text.
- **POST** ignores an owner or `role` in the body: the owner always comes from the token, and new users always get `user`.
  `text: ""` in a new review counts as no text.
- **Other non-editable or unknown body fields** (such as `_id` or `averageRating`) are ignored and never saved.
- **Lists** of reviews and users use the same `page` and `limit` rules as movies, newest first. `GET /users` leaves out deleted users.
- **Docs:** Swagger UI at `/api-docs`. Each step documents its own routes.

### Search: `GET /movies`

| Param                        | Meaning                                                                    |
| ---------------------------- | -------------------------------------------------------------------------- |
| `title`, `director`, `actor` | Partial match, case-insensitive. Regex characters are escaped              |
| `genre`                      | One genre from the fixed list, case-insensitive                            |
| `year`                       | Exact release year                                                         |
| `minYear`, `maxYear`         | Release year range, inclusive                                              |
| `sort`                       | `title` · `-title` · `releaseYear` · `-releaseYear` · `rating` · `-rating` |
| `page`, `limit`              | `page` starts at 1. `limit` defaults to 20, max 100                        |

- Filters combine with **AND**.
- **400:** a bad value, a repeated param, an unknown `genre` or `sort`, or `minYear` > `maxYear`. Unknown params are ignored.
- A page past the end → 200 with empty `items`.
- **Default sort:** `averageRating` descending, then `releaseYear` descending.
- Unrated movies are last for both `rating` and `-rating`. Rating sorts use the rounded average. Title sorts ignore case.
- `_id` is always the final tie-breaker, so paging never repeats or skips a movie.

### Examples

`POST /auth/login` → 200. Register and `/auth/me` return the `user` object on its own.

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

`GET /movies?genre=Drama&minYear=1990&limit=1` → 200. The details route returns the same movie object, without the wrapper.

```json
{
  "items": [
    {
      "_id": "6766f1b2c2d3e4f5a6b7c8da",
      "title": "The Shawshank Redemption",
      "releaseYear": 1994,
      "genres": ["Drama"],
      "director": "Frank Darabont",
      "actors": ["Tim Robbins", "Morgan Freeman"],
      "description": "A banker is sentenced to life in Shawshank prison.",
      "createdBy": { "_id": "6766f0a1c2d3e4f5a6b7c8d9", "username": "dana" },
      "averageRating": 4.7,
      "reviewCount": 3,
      "createdAt": "2026-12-22T10:00:00.000Z",
      "updatedAt": "2026-12-22T10:00:00.000Z"
    }
  ],
  "total": 12,
  "page": 1,
  "limit": 1
}
```

`POST /movies/:id/reviews` with `{ "rating": 5, "text": "A classic." }` → 201

```json
{
  "_id": "6766f2c3c2d3e4f5a6b7c8db",
  "movie": "6766f1b2c2d3e4f5a6b7c8da",
  "user": { "_id": "6766f0a1c2d3e4f5a6b7c8d9", "username": "dana" },
  "rating": 5,
  "text": "A classic.",
  "createdAt": "2026-12-22T10:05:00.000Z",
  "updatedAt": "2026-12-22T10:05:00.000Z"
}
```

If the creator or reviewer was deleted, `username` is `"Deleted user"`.

## 3. Architecture (top-down)

- **routes/**: `authRoutes`, `movieRoutes` (including `/movies/:id/reviews`), `reviewRoutes`, `userRoutes`
- **middlewares/**: `authMiddleware` (verify the token, load the user → `req.user`), admin check, central error handler
- **controllers/**: validate input, call a service, map results and errors to status codes
- **services/**: `authService` (tokens, rotation), `movieService` (search, rating aggregation, cascade delete),
  `reviewService` (one per user, ownership), `userService` (list, soft delete)
- **models/**: `Movie`, `Review`, `User`, below
- **llm/ / embedding/**: not used
- **Validation:** manual until Lecture 03: Mongoose validators plus small shared helpers. No Zod yet.
- **New env vars:** `SEED_ADMIN_EMAIL`, `SEED_ADMIN_USERNAME`, `SEED_ADMIN_PASSWORD`. Step A1.9 adds them to `.env.example`
  along with `npm run seed:admin`, which does nothing if an admin already exists.

All strings are trimmed, except passwords, which are used exactly as typed.

### Movie (`IMovie`)

| Field         | Rules                                                        |
| ------------- | ------------------------------------------------------------ |
| `title`       | Required, 1–200 characters                                   |
| `releaseYear` | Required integer, 1888 to current year + 5                   |
| `genres`      | Array, at least 1, each exactly as written in the list below |
| `director`    | Required, 1–100 characters                                   |
| `actors`      | Array of 2–50 names, 1–100 characters each, no repeats       |
| `description` | Required, max 2000 characters                                |
| `createdBy`   | User ref, taken from the token                               |
| timestamps    | `createdAt`, `updatedAt`                                     |

Unique: `title` + `releaseYear`, ignoring case → 409 on a duplicate, for both POST and PUT.

**Genres (21):** `Action`, `Adventure`, `Animation`, `Biography`, `Comedy`, `Crime`, `Documentary`, `Drama`, `Family`,
`Fantasy`, `History`, `Horror`, `Music`, `Musical`, `Mystery`, `Romance`, `Sci-Fi`, `Sport`, `Thriller`, `War`, `Western`.

### Review (`IReview`)

| Field      | Rules                          |
| ---------- | ------------------------------ |
| `movie`    | Movie ref, taken from the URL  |
| `user`     | User ref, taken from the token |
| `rating`   | Required integer, 1–5          |
| `text`     | Optional, max 2000 characters  |
| timestamps | `createdAt`, `updatedAt`       |

Unique: `movie` + `user`. A second POST → 409; change the review with PUT. Owners may review their own movies.

### User (`IUser`)

| Field             | Rules                                                                                                                                                                                                                                                                               |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `email`           | Required, unique, lowercase, valid format, max 254 characters after trimming. Registration rejects `@deleted.invalid` (reserved for deleted users) → 400                                                                                                                            |
| `username`        | Required, unique ignoring case, 3–30 characters: letters, digits, `_` and `-`. Shown next to reviews                                                                                                                                                                                |
| `password`        | Min 8 characters, max 72 bytes (bcrypt's limit), with at least one capital letter (A-Z), one digit (0-9) and one symbol (not a letter, digit or whitespace). Checked before hashing, at registration only: login doesn't check these rules. Stored as a bcrypt hash, never returned |
| `role`            | `user` or `admin`, default `user`                                                                                                                                                                                                                                                   |
| `refreshTokens[]` | One per logged-in device, never returned                                                                                                                                                                                                                                            |
| `deletedAt`       | Set on soft delete, never returned                                                                                                                                                                                                                                                  |

The `email`, `username` and `password` validators, including `required`, apply only while `deletedAt` is not set.

### Rules

1. **Ratings** are calculated on every read by aggregation, and returned in both the list and the details. The average is
   rounded half up to 1 decimal in one shared place. MongoDB's `$round` isn't used: it turns 4.25 into 4.2.
   No reviews → `averageRating: null`, `reviewCount: 0` (a client displays "No Reviews").
2. **Deleting a movie** deletes its reviews first, then the movie.
3. **Deleting a user** is a soft delete: set `deletedAt`, set `email` to `deleted-<id>@deleted.invalid` and `username` to
   `deleted-<id>`, and clear `password` and `refreshTokens`. Use `document.save()`, so the conditional validators can see `deletedAt`.
   - Their movies and reviews stay, shown as "Deleted user". Averages don't change.
   - Only an admin can then edit or delete their movies and reviews.
   - They can't log in, and tokens they already hold stop working (401).
   - Deleting an already deleted user → 404.

### Auth

- Access token: 15 minutes (3 seconds in tests). Refresh token: 7 days, sent in the request body.
- `authMiddleware` loads the user on every protected request. No token, or a deleted or missing user → 401.
  An invalid or expired token → 403.
- **Why 403:** we follow the lecture. The common alternative is 401 for invalid or expired tokens. The `message` tells a bad
  token apart from "not allowed", so a client knows when to refresh.
- A refresh token is replaced on every use, and carries a random `jti` so that no two are identical.
- Refresh and logout: a missing token → 400; an invalid, expired or reused token, or one of a deleted user → 403. Reuse revokes **all** of that user's
  tokens. That needs a valid signature, because otherwise we don't know whose token it is.
- Login uses email + password. A wrong email and a wrong password return the same error.

## 4. Decisions & trade-offs

| Decision                                              | Why                                                                        | Cost we accept                                                        |
| ----------------------------------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Rating calculated on read                             | Never out of date; no counters to keep in sync                             | The default sort aggregates all matching movies before paging         |
| Soft delete for users, hard for movies                | Reviews and averages survive a user; a review without its movie has no use | Anonymisation can't be undone                                         |
| Email is released on soft delete                      | No personal data is kept                                                   | The person can register again and review the same movie a second time |
| User loaded on every protected request                | Deletion takes effect at once, and the role is always current              | One extra DB read per request                                         |
| PUT is a partial update                               | Matches the lecture's `BaseController`                                     | Differs from strict REST, where that is PATCH                         |
| Cascade delete without a transaction                  | Our single-node MongoDB doesn't support transactions                       | A review posted at that exact moment could be orphaned                |
| One review per user per movie                         | One person can't skew an average                                           | Changing an opinion means PUT, and no history is kept                 |
| Unique `title` + `releaseYear`                        | Blocks accidental duplicates                                               | Two different films with the same title and year can't both be added  |
| At least 2 actors                                     | Agreed data quality rule                                                   | Films with one or no credited actors can't be added                   |
| Passwords need a capital letter, a digit and a symbol | Composition rules are a team choice                                        | NIST SP 800-63B-4 advises against them and prefers longer passwords   |
| Mixed nested and flat routes                          | Short URLs, and the movie is explicit where it's needed                    | Two route files deal with reviews                                     |

## 5. Test plan (Jest, written first)

TDD, with an 80% coverage target. Integration and API tests use a separate test DB, and each suite cleans up after itself.
Each step's own plan file holds its detailed list; these are the cases that prove the decisions above.

- [ ] **API (supertest):**
  - every cell of the permissions table, including 401 vs 403
  - POST takes `createdBy` and `user` from the token, even if the body sends others
  - PUT changes only the sent fields, rejects invalid values, and returns 400 for immutable fields or no editable fields
  - PUT on a review with `text: ""` removes the text; leaving `text` out keeps it
  - 409 for a duplicate movie (POST and PUT), review, email and username, including different letter case
  - registering an `@deleted.invalid` email → 400
  - 400 for a malformed ObjectId, 404 for an unknown one
  - each filter, AND combinations, each sort, paging limits, bad params → 400
  - list and details return the same `averageRating` and `reviewCount`; `null` and `0` with no reviews
  - no response contains `password`, `refreshTokens`, `deletedAt` or `__v`
  - refresh: rotation works even within the same second, reuse revokes every token, expiry (3s access token)
  - soft delete: login fails, an existing access token → 401, reviews show "Deleted user", averages stay the same
- [ ] **Integration (services + test DB):** rating aggregation and rounding (4.25 → 4.3), search query, cascade delete,
      soft delete passes the conditional validators, unique indexes
- [ ] **Unit (mocks: models, `bcrypt`, `jsonwebtoken`):** validation helpers, ownership check, token rotation logic,
      error-to-status mapping

## 6. Evaluation plan (AI features only)

Not applicable: Assignment 1 has no AI features.

## 7. Plan self-review (gaps found)

### Resolved: contradictions in the first draft

| #   | Problem                                                          | Decision                                                   |
| --- | ---------------------------------------------------------------- | ---------------------------------------------------------- |
| C1  | Deleted users broke the `username`, `email` and `password` rules | Validators are conditional on the user not being deleted   |
| C2  | A deleted user's access token still worked for up to 15 minutes  | Load the user on every protected request; deleted → 401    |
| C3  | 403 means both "not allowed" and "bad token"                     | Follow the lecture: 403 for both, with different messages  |
| C4  | Two refresh tokens signed in the same second were identical      | Add a random `jti`                                         |
| C5  | `CLAUDE.md` asked for Zod in auth before Lecture 03              | Manual validation until then; `CLAUDE.md` fixed in this PR |

Gaps G1–G13 (genre list, duplicates, creator name, refresh and logout responses, PUT, list shapes, sorting, seed script,
admin edge cases, length limits, cascade delete, search input, order of checks) are resolved in sections 2–4.

### Resolved: found in the second review

| #   | Problem                                                                                                              | Decision                                                          |
| --- | -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| N1  | User ids are public, so anyone could register another user's `deleted-<id>@deleted.invalid` and block their deletion | Registration rejects `@deleted.invalid` emails → 400              |
| N2  | A partial PUT had no way to clear a review's text                                                                    | `text: ""` removes it                                             |
| N3  | PUT with nothing to change was undefined                                                                             | No editable fields → 400                                          |
| N4  | `user.role` is immutable via PUT, but no such route exists                                                           | Kept as a rule for any future route; nothing to build or test now |

### Project notes

- **R1. Team size (resolved).** The assignment says pairs only; the lecturer approved a team of three.
- **R2. Dependencies between tracks.** The team split and the roadmap stay as they are. The team coordinates when these come up:
  - the rating sort in search (A1.8) needs the rating aggregation from A1.7
  - `Movie.createdBy` needs the `User` model and auth from A1.9/A1.10
- **R3. New dependencies to approve in their own steps:** `bcrypt`, `jsonwebtoken`, Swagger packages, and their types.
- **R4. Open: enforcing the 80% target.** Whether to add `coverageThreshold` to the Jest config is decided in A1.11.
- **R5. `CLAUDE.md` (resolved in this PR):** it now lists `GET /auth/me` and the `jti` in refresh tokens.

## 8. Progress

- [x] Contradictions C1–C5 and gaps G1–G13 answered and moved into sections 1–5
- [x] N1–N4 answered and moved into sections 2, 3 and 5
- [ ] Plan approved by every current collaborator
- [x] Review checklist passed
- [ ] PR merged, branch deleted

E2E, layer and evaluation items don't apply: this step delivers a document only.

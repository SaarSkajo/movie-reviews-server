# 002 — MongoDB connection and Movie model (A1.2)

**Status:** Approved
**Branch:** `feature/002-movie-model`
**Issue:** #8
**PR:** (link once opened)

## 1. Goal

Movies are saved in MongoDB and survive a server restart (Lecture 01 B). The routes stay the same.
No LLM: saving and checking exact data needs no language model. All data comes from the client's request.

**Out of scope:** `BaseController` (A1.3), the shared test setup and full test suite (A1.4), search and paging (A1.8),
`createdBy` (needs `User` and auth, A1.9/A1.10), ratings (A1.7), the central error handler (A1.11).

## 2. API contract

Same five routes as `001-movies-skeleton.md`. What changes:

| Case                                                | Response                                       |
| --------------------------------------------------- | ---------------------------------------------- |
| A field breaks a rule (POST or PUT)                 | 400 `{ "message": "...", "details": { ... } }` |
| The id isn't a valid ObjectId, such as `999`        | 400 `{ "message": "Invalid movie id" }`        |
| A valid id that doesn't exist                       | 404 `{ "message": "Movie not found" }`         |
| Same title and year as another movie, ignoring case | 409 `{ "message": "Movie already exists" }`    |
| Unexpected error                                    | 500 `{ "message": "Internal server error" }`   |

Movies in responses also get `createdAt` and `updatedAt`. `__v` is hidden.

## 3. Architecture (top-down)

- **`src/server.ts`**: `initApp()` connects to MongoDB before it returns the app. If that fails, the server doesn't start.
- **`src/config/dbConfig.ts`**: reads `DATABASE_URL` once; a missing value stops the server with a clear message.
- **`src/controllers/movieController.ts`**: the array is replaced by the `Movie` model; maps errors to 400 / 404 / 409 / 500.
- **`src/models/movieModel.ts`**: `IMovie`, the schema with all rules, and the unique index.
- **`src/types/movie.ts`**: removed; `IMovie` moves to the model file, as `CLAUDE.md` asks.
- No new env vars (`DATABASE_URL` is already in `.env.example`) and no new dependencies (`mongoose` is installed).

### Movie rules (from `000-assignment-1-decisions.md`)

| Field         | Rule                                          |
| ------------- | --------------------------------------------- |
| `title`       | 1–200 characters                              |
| `releaseYear` | Integer, 1888 to current year + 5             |
| `genres`      | At least 1, each from the fixed list of 21    |
| `director`    | 1–100 characters                              |
| `actors`      | 2–50 names, 1–100 characters each, no repeats |
| `description` | Required, max 2000 characters                 |

All strings are trimmed.

## 4. Decisions & trade-offs

| Decision                                         | Why                                                                   | Cost we accept                                               |
| ------------------------------------------------ | --------------------------------------------------------------------- | ------------------------------------------------------------ |
| The controller uses the model directly           | It's what this lecture step does; A1.3 moves it into `BaseController` | A short-lived exception to the layers rule                   |
| The rules live in the model                      | One place, checked on every save                                      | The controller turns Mongoose errors into 400                |
| The type checks from A1.1 stay in the controller | Mongoose converts types silently: the text `"1994"` would be accepted | Two layers of checks                                         |
| PUT loads the movie, changes it, then `save()`   | All rules run on the full movie                                       | Two database calls                                           |
| `initApp()` waits for the indexes                | Without the unique index, duplicates could be saved unnoticed         | A slightly slower start; existing duplicates stop the server |
| Repeated actors are found ignoring case          | Same idea as the title: `Al Pacino` and `AL PACINO` are one person    | Two people whose names differ only by case can't both appear |
| A unique index blocks duplicates                 | Two requests at the same moment can't both succeed                    | The index must exist before the first save                   |
| `createdBy` isn't added yet                      | There are no users yet                                                | Movies saved before A1.10 have no owner                      |
| `initApp()` passes `os` to the MongoDB driver    | Driver 7.9 loads it with a dynamic import, which fails inside Jest    | The driver option is marked experimental                     |

## 5. Test plan (written first)

The A1.1 tests are updated to use the test database (`.env.test`), which is emptied before each test. New cases:

- [x] A created movie is really in the database, with `createdAt` and `updatedAt`, and without `__v`
- [x] POST 400: 1 actor, repeated actors, unknown genre, year out of range, title over 200 characters
- [x] PUT 400 when a sent field breaks a rule, and the saved movie stays unchanged
- [x] GET, PUT and DELETE: malformed id → 400, unknown id → 404
- [x] POST and PUT 409 for the same title and year, including different letter case
- [x] `dbConfig`: missing `DATABASE_URL` → error
- [x] `initApp()` fails when an index can't be created
- [x] An unexpected error → 500 without internal details

## 6. Evaluation plan

Not applicable: no AI features.

## 7. Plan self-review (gaps found)

- **Blocks #15 (Saar).** Auth needs the connection in `initApp()`, so this PR should stay small.
- `src/server.ts` is also changed on Saar's branch (one router line), so a small merge conflict there is possible.
- `health.test.ts` now opens a database connection too, so it must close it.
- Running the tests now needs a local MongoDB. CI already has one.
- Movies created before A1.10 have no `createdBy`. We clear the development database when auth is added.

## 8. Progress

- [x] Plan approved
- [x] Tests RED
- [x] Layers GREEN: config ☑ model ☑ controller ☑
- [x] `npm run check` and review checklist passed
- [ ] PR merged, branch deleted

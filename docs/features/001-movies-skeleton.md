# 001 — Movies REST skeleton (A1.1)

**Status:** In progress
**Branch:** `feature/001-movies-skeleton`
**Issue:** #7
**PR:** (link once opened)

## 1. Goal

Basic CRUD routes for movies, following Lecture 01 A: route → controller, with the data in memory.
No LLM: storing and returning exact data needs no language model.

**Out of scope:** MongoDB and the full field rules (A1.2), `BaseController` (A1.3), Swagger (A1.5), search and paging (A1.8),
login and ownership (A1.9/A1.10).

## 2. API contract

The final contract is in `000-assignment-1-decisions.md`. This is the part built now.

| Method | Path          | Request          | Success       | Errors    |
| ------ | ------------- | ---------------- | ------------- | --------- |
| GET    | `/movies`     | —                | 200 `[movie]` | —         |
| GET    | `/movies/:id` | —                | 200 movie     | 404       |
| POST   | `/movies`     | all movie fields | 201 movie     | 400       |
| PUT    | `/movies/:id` | any movie fields | 200 movie     | 400 / 404 |
| DELETE | `/movies/:id` | —                | 204, no body  | 404       |

Request body for POST:

```json
{
  "title": "The Shawshank Redemption",
  "releaseYear": 1994,
  "genres": ["Drama"],
  "director": "Frank Darabont",
  "actors": ["Tim Robbins", "Morgan Freeman"],
  "description": "A banker is sentenced to life in Shawshank prison."
}
```

The response is the same object plus `_id`. Errors look like `{ "message": "Movie not found" }`.

## 3. Architecture (top-down)

- **`src/server.ts`**: one new line, `app.use('/movies', movieRouter)`
- **`src/routes/movieRoutes.ts`**: maps each verb and path to a controller function
- **`src/controllers/movieController.ts`**: checks the input, reads or changes the array, returns the status code
- **`src/types/movie.ts`**: the `IMovie` interface
- **`requests.rest`**: one example per route
- **services/ and models/**: not used yet. No new env vars or dependencies.

## 4. Decisions & trade-offs

| Decision                               | Why                                            | Cost we accept                                     |
| -------------------------------------- | ---------------------------------------------- | -------------------------------------------------- |
| Array in the controller                | The simplest approach, as in Lecture 01 A      | Data is lost on restart; A1.2 replaces it          |
| `_id` is a string made by `randomUUID` | Same field name and type clients get later     | Not an ObjectId, so a malformed id is 404, not 400 |
| Only field presence and types checked  | A1.2 adds the full rules in the Mongoose model | Until then a movie with an odd year is accepted    |
| `GET /movies` returns a plain array    | Paging belongs to A1.8                         | The response shape changes in A1.8                 |
| PUT is a partial update                | Agreed in the decisions file                   | Differs from strict REST                           |

## 5. Test plan (written first)

A few API tests with supertest, which already works for `/health`. A1.4 adds the test database and the full suite.

- [x] POST a valid movie → 201 with `_id`; a missing field or wrong type → 400
- [x] GET the list → 200 and includes the new movie
- [x] GET by id → 200; unknown id → 404
- [x] PUT changes only the sent fields → 200; no editable fields → 400; unknown id → 404
- [x] DELETE → 204, and then GET → 404; unknown id → 404

## 6. Evaluation plan

Not applicable: no AI features.

## 7. Plan self-review (gaps found)

- Writing is open to everyone until A1.10 adds login checks.
- Malformed JSON still gets Express's default HTML error page, with a stack trace. The central error handler (A1.11) fixes this.
- `createdBy`, `averageRating` and `reviewCount` are missing until the steps that add them.
- Noa (A1.5) should know that the `GET /movies` response changes in A1.8.
- Saar's auth branch also adds a router line to `src/server.ts`, so a small merge conflict is possible.

## 8. Progress

- [x] Plan approved
- [x] Tests RED
- [x] Route and controller GREEN
- [x] `npm run check` and review checklist passed
- [ ] PR merged, branch deleted

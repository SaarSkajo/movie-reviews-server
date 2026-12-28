# 003 — Generic BaseController (A1.3)

**Status:** Approved
**Branch:** `feature/003-base-controller`
**Issue:** #9
**PR:** (link once opened)

## 1. Goal

One generic class holds the five CRUD actions, so Movies uses it now and Reviews (A1.6) can use it without copying code
(Lecture 01 C). This is a refactor: clients see no change. No LLM: this is code structure only.

**Out of scope:** the Reviews resource (A1.6), shared test helpers (A1.4), search and paging (A1.8), ownership checks
(A1.10), moving the 400/409 handling into the central error handler (A1.11).

## 2. API contract

No change. Same routes, status codes and messages as `002-movie-model.md`. One fix: updating a movie that is deleted
during the request returns 404 instead of 500.

## 3. Architecture (top-down)

- **`src/routes/movieRoutes.ts`**: calls the methods of one `movieController` object, each with `.bind(movieController)`.
- **`src/controllers/baseController.ts`** (new): `class BaseController<T>`
  - The constructor receives the Mongoose model (`Model<T>`), the resource name for messages (`Movie`), and the type
    check of each field a client may send.
  - Methods: `getAll`, `getById`, `create`, `update`, `remove`.
  - Shared helpers, `protected` so that subclasses can use them: read the fields, check the id, send errors.
- **`src/controllers/movieController.ts`**: `class MovieController extends BaseController<IMovie>`. It only passes the
  model, the name and the field checks. Later steps override single methods here (search in A1.8, for example).
- No changes to the model, env vars or dependencies.

## 4. Decisions & trade-offs

| Decision                                      | Why                                                                         | Cost we accept                                      |
| --------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------- |
| Class methods + `.bind()` in the routes       | As in the lecture; a subclass can override a method and still call `super`  | Forgetting `.bind()` breaks the route; ESLint warns |
| The model is passed to the constructor        | Passed once, not in every call                                              | One object per resource                             |
| Field checks are passed in, not guessed       | A client can only set fields we listed, never `_id` or `createdBy`          | Each resource writes its own short list             |
| The messages are built from the resource name | `Movie not found` and `Review not found` come from the same code            | None                                                |
| Users will not use this class                 | Users need passwords, tokens and soft delete, which generic CRUD would skip | Auth has its own controller and service             |

## 5. Test plan (written first)

- [x] The existing movie tests pass **without any change**: this proves that clients see no difference
- [x] `baseController.test.ts`, with a small made-up model that isn't a movie:
  - [x] all five actions work, so the class really is generic
  - [x] messages use the name it was given (`Item not found`, `Invalid item id`, `Item already exists`)
  - [x] a field that isn't on the list is ignored, also when it exists in the model
  - [x] a subclass can override one method while the others keep working
  - [x] an item deleted in the middle of an update → 404, not 500 (found in the review)

## 6. Evaluation plan

Not applicable: no AI features.

## 7. Plan self-review (gaps found)

- **Noa's A1.6 (Reviews) will build on this class**, so its shape matters to them. `POST /movies/:id/reviews` takes the
  movie from the URL, so Reviews will override `create`.
- In A1.10 the owner comes from the token. A subclass will override `create`, `update` and `remove` for that.
- `src/server.ts` doesn't change, so no conflict with Saar's branch is expected.

## 8. Progress

- [x] Plan approved
- [x] Tests RED
- [x] Layers GREEN: base controller ☑ movie controller ☑ routes ☑
- [x] `npm run check` and review checklist passed
- [ ] PR merged, branch deleted

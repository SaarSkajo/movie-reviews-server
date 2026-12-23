# CLAUDE.md — Movies Review System (backend)

Course 600120 "Advanced Topics in AI Systems & Web Applications" (Dr. Eliav Menachi).
A rolling project: a MERN backend in strict TypeScript that grows from REST + MongoDB into LLM
features (structured output, tool calling, embeddings, semantic search, RAG, agents).

**Step by step.** We are a team of 3 (see "Team" in `docs/ROADMAP.md`). Each developer has their own track
and their own `← CURRENT (<name>)` marker in `docs/ROADMAP.md`. Ask who you're working with if it's unclear, then work
**only on that developer's step marked `← CURRENT (<name>)`**. Never implement, scaffold or install anything belonging to a later step,
even if it seems helpful. The rules below describe the target architecture: apply each rule once its step is
reached (e.g. Zod validation from Lecture 03, auth from Lecture 02 A). Until then, use the simplest correct
approach from the current lecture. If a step is too big, propose splitting it.

**Start of every session:** run `/sync` before anything else. A PR that finishes a step also ticks it in `docs/ROADMAP.md`
and moves its author's marker. Record dependencies on the issues (e.g. a comment "Blocked by #8"), not in files.

**Your role vs. mine.** I (the developer) understand the problem, design the system, set the
requirements, and review and verify your code. You implement _inside the design_ I approved. When
something is unclear or the design seems wrong, stop and ask. Don't guess.

---

## Commands

| Task                                         | Command                                                    |
| -------------------------------------------- | ---------------------------------------------------------- |
| Dev server (nodemon + ts-node, loads `.env`) | `npm run devstart`                                         |
| Build + run compiled JS from `dist/`         | `npm start`                                                |
| Type-check only                              | `npm run typecheck`                                        |
| Tests (Jest, `src/` only)                    | `npm test` · single file: `npx jest src/tests/foo.test.ts` |
| Lint / format                                | `npm run lint` · `npm run lint:fix` · `npm run format`     |
| **Everything (run before every commit)**     | `npm run check`                                            |
| AI evaluation (needs Ollama running)         | `npm run eval`                                             |

Node ≥ 22. Env vars are loaded natively (`--env-file=.env`); Jest loads `.env.test`.
`.env.example` / `.env.test.example` hold the variable names. Keep them in sync when you add a variable.

---

## Architecture: strict layers

```
Client ─► routes/ ─► middlewares/ ─► controllers/ ─► services/ ─┬─► models/     (Mongoose → MongoDB)
                                                                ├─► llm/        (LLM client → provider)
                                                                └─► embedding/  (embedding client → provider)
```

Dependencies point **down only**. A layer never imports from a layer above it.

| Folder                          | Responsibility                                                                                                                                                                                    | Must NOT                                            |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `src/app.ts`                    | Entry point: `initApp()` then `listen`                                                                                                                                                            | contain routes or logic                             |
| `src/server.ts`                 | `initApp()`: build the Express app, connect DB, mount routers, error handler. No `listen`, so supertest can import it                                                                             | —                                                   |
| `routes/`                       | Map URL + verb → (middleware) → controller method (`express.Router`), one file per resource (`movieRoutes.ts`, `authRoutes.ts`)                                                                   | contain logic or validation                         |
| `middlewares/`                  | Cross-cutting request handling: `authMiddleware.ts` (verify access token → `req.user`), central error handler                                                                                     | contain business logic                              |
| `controllers/`                  | HTTP only: parse/validate request (Zod), call a service, map the result/errors to status codes. Generic CRUD controllers extend `BaseController<T>`                                               | call LLMs, build prompts, hold business rules       |
| `controllers/baseController.ts` | Generic CRUD class over `Model<T>` (Lecture 01 C). Subclass and override for custom behaviour                                                                                                     | —                                                   |
| `services/`                     | Business logic and orchestration (caching, fingerprints, retrieval, prompt assembly). Framework-agnostic: **no `req`/`res`**                                                                      | import `express`                                    |
| `models/`                       | Mongoose schema + `Model<IX>` + interface `IX` (e.g. `IMovie`, `IReview`)                                                                                                                         | contain business logic                              |
| `llm/`                          | `LlmProvider` interface, one file per provider (`ollamaProvider.ts`, later `anthropicProvider.ts`), `index.ts` → `getLlmProvider()` chosen by `LLM_PROVIDER`. Prompts versioned in `llm/prompts/` | leak provider-specific types outside `llm/`         |
| `embedding/`                    | `EmbeddingProvider` interface + providers + `getEmbeddingProvider()`; vector repository; similarity functions                                                                                     | —                                                   |
| `types/`                        | Shared types, DTOs, Zod schemas used by more than one layer                                                                                                                                       | —                                                   |
| `config/`                       | Read and validate env vars **once** (Zod) and export a typed config object                                                                                                                        | —                                                   |
| `tests/`                        | Jest tests: `*.test.ts` (unit, per layer) and `*.e2e.test.ts` (supertest). Shared fixtures/mocks in `tests/helpers/`                                                                              | —                                                   |
| `evaluation/`                   | AI evaluation: `datasets/*.json` (ground truth), metric functions, `runEval.ts`                                                                                                                   | be picked up by Jest (never name files `*.test.ts`) |
| `docs/features/`                | One plan file per feature (see Workflow)                                                                                                                                                          | —                                                   |
| `dist/`                         | Compiled JS output. Never edit, never commit                                                                                                                                                      | —                                                   |

### Swappable AI providers (non-negotiable)

- Services depend on the **interface** (`LlmProvider`, `EmbeddingProvider`), never on a concrete
  provider or SDK. Switching Ollama → a hosted model must be a **one-file + env change**.
- Each provider has a `mock` implementation used by tests and CI (`LLM_PROVIDER=mock`).
- Model name, temperature, max tokens and context size come from config. No hard-coded values.
- Never call an LLM or embedding model from the client. The backend owns keys, guardrails and logging.

### LLM output is untrusted data

- Request structured output (JSON schema via the provider's `format`/`response_format`), then
  **always validate with Zod**. On a parse or validation failure: bounded retry, then a typed error. Never `JSON.parse` and trust.
- User text and retrieved documents are _data_ inside prompts, never instructions. Delimit them
  clearly. Watch for prompt injection.
- Don't rely on the model "knowing" facts. Ground it in data we pass (reviews, retrieved chunks).
- Persist expensive generations (e.g. summaries) with a fingerprint of their inputs and the prompt version, and regenerate only when that fingerprint changes.

### Embeddings / search / RAG

- Apply model-specific formatting (for `nomic-embed-text`: `search_query: …` vs `search_document: …`).
- Store the embedding model name and dimension next to each vector. Re-embed when the source text or the model changes.
- Use cosine similarity as the baseline. Start with brute force; add an ANN index only with evaluation evidence.
- A similarity score is not a relevance probability. Retrieval quality is measured (Precision@K / Recall@K), not assumed.
- Chunking (size, overlap, strategy) is a documented decision in the feature plan.

### Authentication (Lecture 02 A): JWT access token + refresh-token rotation

- Routes (`authRoutes.ts`, mounted at `/auth`): `POST /register`, `POST /login`, `POST /logout`,
  `POST /refreshToken`, `GET /me` (the logged-in user). Logic lives in `services/authService.ts`, not in the controller.
- **Register:** validate email/password (manual checks until Lecture 03, then Zod) → reject an existing email → hash the password with `bcrypt` → save → 201.
  **Never return the password hash** in any response.
- **Login:** validate → find the user → `bcrypt.compare` → issue an `accessToken` (signed with
  `ACCESS_TOKEN_SECRET`, `expiresIn: JWT_TOKEN_EXPIRATION`) and a `refreshToken` (signed with `REFRESH_TOKEN_SECRET`)
  → store the refresh token in `user.refreshTokens[]` (an array, so the user can log in from several devices).
- **Refresh (rotation):** a refresh token is single-use. On use, replace it in the array with a new one and return a new
  pair. **Reuse of a token that's not in the array means theft:** clear _all_ of the user's refresh tokens → 403.
- **Logout:** the client sends the refresh token. If it's valid, remove it. If it's validly signed but not in the array (reused), clear all of the user's tokens → 403. With a bad signature we don't know whose token it is, so just return 403.
- **`authMiddleware`:** read `Authorization: <scheme> <token>` and take the token after the space (the lecture's
  tests send `JWT <token>`; `Bearer <token>` works too). No token → **401**. Invalid or expired token → **403**.
  Then load the user (through a service): deleted or missing → **401**.
  On success, set a typed `req.user` (`TokenPayload` in `types/`; check the result of `jwt.verify` with a type
  guard, never `as any`).
- The JWT payload is **encoded, not encrypted**: it holds only `_id`, plus a random `jti` in refresh
  tokens so that no two are identical. Never put the email, roles or secrets in it.
- Protected resources take the owner/sender from `req.user._id`, **never from the request body**.
- Wrong email and wrong password get the same error message (don't reveal which accounts exist).

---

## TypeScript / Express / Mongoose conventions

- `strict: true`, plus `noUncheckedIndexedAccess`. **No `any`** (use `unknown` + narrowing). No `@ts-ignore`
  and no non-null `!` without a comment explaining why.
- Use ES `import`/`export` only, no `require`. Use `async/await` only, no callbacks and no floating promises. Use `===` always.
- Name interfaces for persisted entities `IName` (`IMovie`). Name files in camelCase (`reviewSummaryService.ts`).
  Use PascalCase for classes and camelCase for functions and variables.
- Use explicit return types on exported functions. Keep functions small and single-purpose.
- Express: type handlers `(req: Request, res: Response)`. Controller methods passed to routers must
  stay bound to their instance (arrow-function properties or `.bind(this)`; Lecture 01 C).
- Use REST semantics: `POST` create → 201, `GET` → 200/404, `PUT` → 200/404, `DELETE` → 200/204/404,
  bad input → 400, auth → 401/403, unexpected → 500 via one central error middleware.
  Never leak stack traces or internal messages to the client.
- Validate every request body, param and query at the controller boundary (manual checks until Zod is introduced in Lecture 03).
- Mongoose: one model per file, `Schema<IX>` and `model<IX>()`. Use `timestamps: true` where useful.
  Validate ObjectIds before querying. Use `.lean()` for read-only queries. No DB access from routes or controllers,
  except the generic CRUD in `BaseController`.
- Document every route with Swagger/OpenAPI once Swagger is set up (course plan, lesson 2).
- Log with `console.info/warn/error` only (lint-enforced). Never log secrets, tokens, or full prompts containing user data.

---

## Workflow: System Engineering first, then Top-Down TDD

**Never start coding a feature without an approved plan file.** You don't keep memory between
sessions. The plan file is the memory and the record of the work.

1. **Plan.** Create `docs/features/NNN-short-name.md` from `docs/features/_TEMPLATE.md`: goal, API
   contract (request/response, status codes), architecture through each layer, data model changes,
   test list, evaluation plan (for AI features), open questions. Then **review your own plan** for gaps
   and list them. **Stop and wait for my approval.**
2. **Branch.** `git switch -c feature/NNN-short-name` from an up-to-date `main`.
3. **Contract + E2E tests (RED).** Write supertest E2E tests for the API contract. Run them and see them fail.
4. **Wire top-down with stubs.** Route → controller → service stub, so the request flows end to end.
5. **Layer by layer, top-down.** For each layer: write unit tests (RED, lower layers mocked) →
   implement (GREEN) → refactor. Order: controller → service → llm/embedding/model.
   **Pause after each layer** with a short summary, the test output, and the next step.
6. **Evaluate (AI features).** Add or extend the dataset in `src/evaluation/datasets/`, implement the
   metrics, run `npm run eval`, and record the scores in the plan file.
7. **Green + clean.** E2E tests GREEN, `npm run check` passes, and the plan file's checklist is updated.
8. **Review before commit.** Run the review checklist below. Report findings only. Fix after I agree.
9. **Commit → push → PR.** Make small conventional commits. Open a PR to `main` using the template. I merge,
   then the branch is deleted.

### Testing vs. Evaluation (both are required for AI features)

- **Jest mechanics (Lecture 02 B):** tests run `--runInBand` (sequentially) because they share one test database
  (`.env.test` → a separate `DATABASE_URL`). Each suite: `beforeAll` → `await initApp()` + clean the collections it
  uses; `afterAll` → clean up + `await mongoose.connection.close()`. Protected routes: register + login in
  `beforeAll`/`beforeEach` via helpers in `src/tests/helpers/`, then `.set('Authorization', 'JWT ' + accessToken)`.
  Test the auth failure paths too (401 without a token, 403 with a bad or expired token, refresh-token reuse).
  Test the refresh flow using the short `JWT_TOKEN_EXPIRATION=3s` in `.env.test`.
- **Testing (Jest)** is deterministic: unit tests per layer plus E2E. The LLM and embeddings are **always mocked**
  in Jest. Tests assert the _plumbing_: the prompt is built correctly, the schema is validated, retries happen,
  errors map to status codes, the cache is hit or missed.
- **Evaluation (`npm run eval`)** is non-deterministic quality on a fixed ground-truth dataset with a real model.
  Results are scores, not pass/fail. The metric depends on the feature:
  - summaries / generation: **faithfulness** (grounded in the source), **coverage** (key points
    included), **relevance** (answers the task). LLM-as-a-judge is allowed but biased (prefers longer
    and its own outputs, position effects), so keep rubrics explicit and spot-check by hand.
  - retrieval / search / RAG: **Precision@K** and **Recall@K** against labelled relevant docs.
- Compare evaluation runs when you change the prompt, model, parameters, chunking, or similarity metric. Never report "improved" without numbers.

---

## Git: GitHub Flow

- Full workflow: `CONTRIBUTING.md`.
- `main` is always deployable and protected. **Never commit or push to `main` directly. Never force-push.**
- Branch per feature or fix: `feature/NNN-name`, `fix/short-name`, `chore/short-name`.
- Conventional commits: `feat:`, `fix:`, `test:`, `refactor:`, `docs:`, `chore:`. Keep them small and focused.
  A commit message says _why_.
- Merge strategy: squash and merge only.
- Sync with `git merge origin/main`, never rebase.
- Open PRs as drafts early.
- On a conflict: merge `main` into the feature branch and re-run `npm run check`.
- Ask me before `git push` and before opening a PR. **Never merge PRs yourself.**
- Every PR needs approval from **at least one other teammate** (the ruleset enforces this). The A1.0 decisions file
  needs approval from **every collaborator in the repo at the time**. **Never approve a PR yourself**: reviews are done by people.

---

## Pre-commit review checklist (run before every commit; findings only)

> Review the implementation before committing. Do not change anything yet. Return findings only.

- [ ] **Architecture:** the layers are respected, there's no logic in routes/controllers, and the provider is behind an interface.
- [ ] **Error handling:** every async path is handled, status codes are correct, nothing internal leaks to the client, and LLM failures/timeouts/invalid output are handled.
- [ ] **Tests:** they were written first, they cover the happy path and the edge cases, the LLM/DB are mocked in unit tests, and `npm run check` is green.
- [ ] **Unnecessary coupling:** there are no provider SDK imports outside `llm/`/`embedding/`, no `express` in services, and no circular imports.
- [ ] **Environment variables:** nothing is hard-coded, new vars are in `.env.example` + config validation, and no secrets are committed or logged.
- [ ] **Missing documentation:** the plan file is updated, Swagger and README are current, and comments explain _why_.
- [ ] **Security:** all input is validated, prompt-injection surfaces are delimited, there's no NoSQL injection (no raw user objects in queries), protected routes use `authMiddleware`, the owner comes from `req.user`, no password hash or token secret leaks, and refresh tokens rotate.
- [ ] **Evaluation:** for AI changes, the dataset and scores are updated and the before/after numbers are recorded.

---

## Guardrails for Claude

- **Ask before:** adding or removing a dependency; changing `tsconfig`, ESLint, Jest, or CI config;
  changing an existing schema or API contract; deleting files; anything outside the approved plan.
- Never read, print, or edit `.env` or `.env.test`. Use `.env.example` for variable names.
- Don't weaken types, lint rules, or tests to make something pass. Fix the cause.
- Don't write a feature's business logic without its plan file and RED tests.
- Keep answers short: what changed, test output, next step.

# Roadmap: the course, step by step

> **Where we stopped (2026-12-20)**
>
> - **Done:** Step 0 and the repo setup. The public repo is https://github.com/SaarSkajo/movie-reviews-server.
>   Branches are deleted on merge. The `protect-main` ruleset requires a PR, 1 approval from a teammate, and a passing CI `check`
>   on an up-to-date branch. The team split is below.
> - **Half-done:** ShirMunis has joined as a collaborator. Noa will be invited later.
>   No decisions are written down yet, and `docs/features/000-assignment-1-decisions.md` doesn't exist.
> - **Next action:** A1.0. `git switch -c feature/000-assignment-1-decisions`, then write
>   `docs/features/000-assignment-1-decisions.md` from `_TEMPLATE.md`. It covers the auth rules, ownership, rating scale,
>   search fields, delete behaviour, whether a user gets one review per movie, and the movie-details response. Then stop for
>   approval by all current collaborators.

We build the project step by step. For Assignment 1 the team works on **parallel tracks** (see "Team" below),
so the order isn't strictly by lecture. Each developer has their own `← CURRENT (<name>)` marker, and Claude Code works
**only on the step marked for the developer it's working with**. When a step is done and merged, tick it, move
your marker, and commit this file.

## Team (Assignment 1)

| Track                     | Who                 | Steps                                                                                                                                                    |
| ------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A: Movies + test base** | Shir (`ShirMunis`)  | A1.1–A1.4 (skeleton, Mongo + `Movie` model, `BaseController`, Jest/supertest setup + test helpers), A1.8 search                                          |
| **B: Decisions + Auth**   | Saar (`SaarSkajo`)  | A1.0 decisions file, A1.9–A1.10 (User, register/login, `authMiddleware`, refresh rotation, logout), protect write routes + ownership checks + auth tests |
| **C: Swagger + Reviews**  | Noa (invited later) | A1.5 Swagger setup, A1.6 Reviews CRUD (after the `Movie` and `User` models are merged), A1.7 movie details (review count + average rating)               |
| **Shared**                | everyone            | A1.11 hardening (each on their own layers). A1.12: README by Noa, video by Shir, submission file by Saar                                                 |

**Phases:**

1. A1.0 decisions, approved by everyone.
2. Foundation: A does A1.1–A1.4 and C does A1.5, in parallel.
3. Parallel tracks: A does search, B does auth, and C does Reviews, then movie details.
4. Together: A1.11 hardening (each person on their own layers), then A1.12 submission.

**Rules:**

- Each person commits from **their own GitHub account and machine**, on their own branch (`feature/NNN-…`), through a PR.
- Every PR needs **≥ 1 approval from another teammate**. The ruleset enforces this, and a new push dismisses old approvals.
- The **A1.0 decisions file** needs approval from **every collaborator in the repo at the time**. This is a team convention,
  since GitHub can't enforce it per file. If Noa hasn't joined yet, it merges without her.
- **Hotspot files** shared by the tracks are `src/server.ts` (router mounting), `src/tests/helpers/` and the Swagger config.
  Keep changes to them small, and merge `main` into your branch often.

The lectures demo with `Students` / `Posts`. In our project the resources are **Movies** and
**Reviews** (plus **Users** for auth). The patterns are the same. If an exercise requires the exact lecture
resources, use those instead.

Each step = plan file (`/plan-feature`) → branch → tests → code → review → PR → merge.

---

## Step 0: Project setup ✅

- [x] Tooling: TypeScript strict, Express, Mongoose, Jest + ts-jest + supertest, ESLint, Prettier, nodemon
- [x] `/health` route + first test, CI, GitHub Flow, CLAUDE.md, `.claude/` skills

## Assignment 1: Movie Reviews REST API (Lectures 01 A – 02 B + Swagger)

**Submission (pairs, one submits):** names + IDs · **public** GitHub repo link · video showing the tests running and Swagger.
**Requirements:** Movies CRUD + search + details · Reviews CRUD (numeric rating + free text) · a movie's details show
its review count, average rating · users + JWT authorization · Swagger docs · unit, integration and API tests written
TDD-first · clean layers, error handling, validation · Git/GitHub.

Decisions for the open points are recorded in `docs/features/000-assignment-1-decisions.md` (step A1.0).

- [ ] A1.0 Design decisions: auth rules, ownership, rating scale, search fields, delete behaviour, one review per user? ← CURRENT (Saar)
- [ ] A1.1 (L01 A) Movies REST skeleton: route → controller, in-memory, `requests.rest`
- [ ] A1.2 (L01 B) MongoDB + Mongoose: connect in `initApp()`, `Movie` model, controller uses the model
- [ ] A1.3 (L01 C) Generic `BaseController<T>`; Movies built on it
- [ ] A1.4 (L02 B) Jest + supertest test setup (test DB, `beforeAll`/`afterAll`); Movies API tests, TDD from here on
- [ ] A1.5 Swagger/OpenAPI setup (`/api-docs`) + document the Movies routes. From here on, every step documents its own routes
- [ ] A1.6 Reviews: model (movie ref, user ref, rating, text), CRUD, list the reviews of a movie
- [ ] A1.7 Movie details: review count + average rating (aggregation in a service, with unit tests)
- [ ] A1.8 Movie search (e.g. title/genre/director/actor/year via query params) + validation
- [ ] A1.9 (L02 A) Auth: `User` model, register/login (bcrypt + JWT), `authMiddleware`
- [ ] A1.10 (L02 A) Refresh-token rotation + logout; protect write routes; ownership checks; update all tests
- [ ] A1.11 Hardening: central error handler, validation everywhere, coverage report, README
- [ ] A1.12 Submission: public repo, both partners' commits/PRs, video (tests + Swagger), submission file

## Lecture 03: LLM integration (Ollama, swappable provider)

- [ ] 7.1 Install Ollama + `llama3.1:8b`. Add `llm/` with the `LlmProvider` interface, `ollamaProvider.ts`, `getLlmProvider()` (env `LLM_PROVIDER`), and a mock provider for tests
- [ ] 7.2 `GET /movies/:id/reviews/summary`: route → controller → `reviewSummaryService` → LLM client (layer by layer, tested)
- [ ] 7.3 Prompt design (system + user messages, parameters: temperature / num_ctx / num_predict), versioned prompts
- [ ] 7.4 Structured output: JSON schema `format` + install `zod` → runtime validation + retry; cache the summary by an input fingerprint
- [ ] 7.5 Review pass (architecture, errors, tests, coupling, env, docs, security) before the PR

## Lecture 04: Testing vs. Evaluation

- [ ] 8.1 Evaluation dataset for the review summary (ground truth)
- [ ] 8.2 Metrics: faithfulness, coverage, relevance; LLM-as-a-judge (with its biases noted); `npm run eval`

## Lecture 05: Embeddings & semantic search

- [ ] 9.1 Search API contract + E2E tests (RED); route → controller → search service stub
- [ ] 9.2 `nomic-embed-text` in Ollama; `embedding/` provider (query vs document formatting); vector repository; embed and store the reviews
- [ ] 9.3 Search service: query embedding → cosine similarity (brute force) → top-K → response
- [ ] 9.4 Retrieval evaluation: Precision@K / Recall@K

## Lecture 06: RAG

- [ ] 10.1 Decide what to embed (per review / per movie / + metadata) and the chunking strategy (size, overlap)
- [ ] 10.2 Retriever + generator: answer questions about movies grounded in the retrieved reviews
- [ ] 10.3 Reranking + evaluation (faithfulness of answers, retrieval metrics)

## Later lectures (added when the slides arrive)

Tool / function calling · Agents · Workflows vs. agents · Async LLM systems · Security & reliability ·
Testing & evaluation · Deployment · Production LLM architecture

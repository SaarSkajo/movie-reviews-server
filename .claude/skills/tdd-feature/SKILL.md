---
name: tdd-feature
description: Implement an approved feature plan with Top-Down TDD, one layer at a time, pausing after each layer.
argument-hint: '<docs/features/NNN-name.md>'
disable-model-invocation: true
---

Implement the approved plan `$ARGUMENTS` using Top-Down TDD.

Preconditions (stop if any fail):

- The plan's status is **Approved**.
- You're on `feature/NNN-...`, not `main` (`git branch --show-current`). If needed, create it from an up-to-date main.

Steps (update the plan's Progress section as you go):

1. **E2E RED:** Write supertest tests for the API contract in `src/tests/*.e2e.test.ts`. Run them. Show they fail for the right reason.
2. **Wire stubs:** route → controller → service stub, so the request reaches the service.
3. For each layer, top-down (controller → service → llm/embedding/model):
   a. Write unit tests (mock the layer below; LLM/embeddings are always mocked in Jest). Run → RED.
   b. Implement the minimum to pass. Run → GREEN.
   c. Refactor; `npm run typecheck && npm run lint`.
   d. **Pause.** Report: files changed, test output summary, next layer. Wait for "continue".
4. E2E GREEN, then `npm run check`.
5. AI feature? Remind me to run `/eval-feature` before the review.
6. Run `/review-changes`. Don't commit until I approve.

Rules: follow CLAUDE.md layers and conventions. Never weaken types, lint rules or tests to get green.
Ask before adding dependencies.

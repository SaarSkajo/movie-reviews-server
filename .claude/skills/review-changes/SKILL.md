---
name: review-changes
description: Review uncommitted or branch changes against the course checklist (architecture, errors, tests, coupling, env vars, docs, security, evaluation). Returns findings only. Use before every commit or PR.
allowed-tools: Read, Grep, Glob, Bash(git diff *), Bash(git status *), Bash(git log *), Bash(npm run check *), Bash(npm run check)
---

Review the implementation before committing. **Do not change anything. Return findings only.**

1. Collect the changes: `git status`, `git diff main...HEAD`, and `git diff` (unstaged).
2. Run `npm run check` and include the result.
3. Check every item of the "Pre-commit review checklist" below:
   architecture · error handling · tests · unnecessary coupling · environment variables ·
   missing documentation · security · evaluation.
4. Also check: the plan file in `docs/features/` matches what was built; there's no `any`, `@ts-ignore`, or floating promise;
   LLM output is Zod-validated; no provider SDK is imported outside `llm/`/`embedding/`.

Output a table: `Severity (blocker/major/minor) | File:line | Finding | Suggested fix`.
End with "Ready to commit: yes/no".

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

---
name: review-changes
description: Review uncommitted or branch changes against the course checklist (architecture, errors, tests, coupling, env vars, docs, security, evaluation). Returns findings only. Use before every commit or PR.
allowed-tools: Read, Grep, Glob, Bash(git diff *), Bash(git status *), Bash(git log *), Bash(npm run check *), Bash(npm run check)
---

Review the implementation before committing. **Do not change anything. Return findings only.**

1. Collect the changes: `git status`, `git diff main...HEAD`, and `git diff` (unstaged).
2. Run `npm run check` and include the result.
3. Check every item of the "Pre-commit review checklist" in `CLAUDE.md`:
   architecture · error handling · tests · unnecessary coupling · environment variables ·
   missing documentation · security · evaluation.
4. Also check: the plan file in `docs/features/` matches what was built; there's no `any`, `@ts-ignore`, or floating promise;
   LLM output is Zod-validated; no provider SDK is imported outside `llm/`/`embedding/`.

Output a table: `Severity (blocker/major/minor) | File:line | Finding | Suggested fix`.
End with "Ready to commit: yes/no".

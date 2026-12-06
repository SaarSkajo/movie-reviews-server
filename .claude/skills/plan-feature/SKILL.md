---
name: plan-feature
description: Turn a feature request into an approved plan file in docs/features/ before any code is written (System Engineering first). Use when starting any new feature.
argument-hint: '<feature description>'
disable-model-invocation: true
allowed-tools: Read, Grep, Glob, Write, Bash(git status *), Bash(git log *), Bash(ls *)
---

Plan this feature. **Do not write application code or tests.**

Feature request: $ARGUMENTS

1. Read `CLAUDE.md`, `docs/ROADMAP.md` (plan **only** the `← CURRENT` step, unless I name another), `docs/features/_TEMPLATE.md`, and the existing plans in `docs/features/` to reuse
   decisions and pick the next number `NNN`.
2. Explore the relevant code (routes, controllers, services, models, llm, embedding) to see what exists.
3. Create `docs/features/NNN-short-name.md` from the template. Fill in every section:
   - the API contract with exact request/response JSON and status codes
   - the architecture traced top-down through each layer (route → controller → service → model/llm/embedding)
   - which provider interface methods are used, so the AI stays swappable
   - the Jest test list (E2E first, then per layer, with what is mocked)
   - for AI features: the evaluation dataset and metrics
4. Answer the lecturer's questions explicitly: how would we do this **without** an LLM? Is the LLM
   justified? What data must we supply (the model must not rely on its own knowledge)?
5. **Self-review the plan:** list gaps, risks and open questions in section 7.
6. Stop. Show a short summary and the open questions. Wait for my approval before anything else.

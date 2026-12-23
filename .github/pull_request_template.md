## Routine

- [ ] Started from an up-to-date main (/sync)
- [ ] Step ticked in docs/ROADMAP.md and my marker moved
- [ ] Issue linked below (Closes #N)

## What & why

<!-- One or two sentences. Link the plan: docs/features/NNN-name.md -->

## Changes by layer

- [ ] routes
- [ ] controllers
- [ ] services
- [ ] models
- [ ] llm / embedding
- [ ] tests / evaluation

## Checklist

- [ ] Tests written first (RED) and now GREEN — `npm run check` passes
- [ ] No business logic in routes/controllers; no DB/LLM calls outside services/llm/embedding
- [ ] New env vars added to `.env.example` (no secrets committed)
- [ ] LLM output validated with Zod; provider stays swappable
- [ ] Evaluation dataset/metrics updated for AI behaviour changes (attach scores)
- [ ] Docs updated (feature plan, Swagger, README)

## How to test

<!-- requests.rest entries, commands, eval results -->

# NNN — Feature name

**Status:** Draft → Approved → In progress → Done
**Branch:** `feature/NNN-short-name`
**PR:** (link once opened)

## 1. Goal

What the user gets, in one or two sentences. Why this needs (or doesn't need) an LLM.

## 2. API contract

| Method | Path              | Auth | Request                            | Success     | Errors          |
| ------ | ----------------- | ---- | ---------------------------------- | ----------- | --------------- |
| GET    | `/movies/:id/...` | —    | params / query / body (Zod schema) | 200 `{...}` | 400 / 404 / 500 |

Example request and response (JSON).

## 3. Architecture (top-down)

- **routes/**: file, path → controller method
- **controllers/**: validation, status mapping
- **services/**: steps (numbered)
- **models/**: new or changed schema + interface
- **llm/ / embedding/**: interface methods used, prompt version, output schema
- New env vars:

## 4. Decisions & trade-offs

Model and parameters, caching, chunking, similarity metric, and what was rejected and why.

## 5. Test plan (Jest, written first)

- [ ] E2E: …
- [ ] Controller unit: …
- [ ] Service unit (mocks: …): …
- [ ] Provider/model unit: …

## 6. Evaluation plan (AI features only)

- Dataset: `src/evaluation/datasets/NNN-*.json` (source, size, how the ground truth was made)
- Metrics: faithfulness / coverage / relevance, or Precision@K / Recall@K
- Baseline scores → current scores (fill in per run, with model + prompt version)

## 7. Plan self-review (gaps found)

- …

## 8. Progress

- [ ] Plan approved
- [ ] E2E RED
- [ ] Layers GREEN: controller ☐ service ☐ provider/model ☐
- [ ] Evaluation recorded
- [ ] Review checklist passed
- [ ] PR merged, branch deleted

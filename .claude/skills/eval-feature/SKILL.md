---
name: eval-feature
description: Design or run the evaluation (not Jest tests) for an AI feature - ground-truth dataset, metrics (faithfulness/coverage/relevance or Precision@K/Recall@K), LLM-as-a-judge rubric, and recorded scores. Use when an LLM, prompt, embedding, retrieval or RAG behaviour is added or changed.
argument-hint: '<docs/features/NNN-name.md>'
---

Evaluation for `$ARGUMENTS` (Lecture 04: Testing vs. Evaluation).

1. Read the plan's evaluation section. If it's missing, propose one and wait for approval.
2. **Dataset (ground truth)** in `src/evaluation/datasets/NNN-name.json`: fixed inputs + expected
   results / labelled relevant IDs. Sources: public data (e.g. movie reviews), hand-written, AI-generated
   (mark as such), or a DB snapshot. State the size and how labels were made. Never name it `*.test.ts`.
3. **Metrics** in `src/evaluation/` (pure functions, unit-tested with Jest):
   - generation: faithfulness, coverage, relevance. With LLM-as-a-judge, use an explicit rubric, a fixed
     judge model, and randomized candidate order, and note the known biases (verbosity, self-preference, position).
   - retrieval: Precision@K, Recall@K (optionally exact vs ANN overlap).
4. Register the suite in `src/evaluation/runEval.ts`. Run `npm run eval` (real provider; Ollama must be running).
5. Record the results in the plan: date, model, prompt version, parameters, scores, and the previous run for comparison.
6. Flag regressions. Never claim an improvement without numbers.

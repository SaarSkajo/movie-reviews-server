# Movies Review System — Backend

MERN backend in strict TypeScript, with swappable LLM/embedding providers (Ollama locally).
Course 600120, Dr. Eliav Menachi.

## Setup

```bash
npm ci
cp .env.example .env            # Windows PowerShell: Copy-Item .env.example .env
cp .env.test.example .env.test  # Windows PowerShell: Copy-Item .env.test.example .env.test
npm run devstart                # http://localhost:3000/health
```

Requires Node ≥ 22, MongoDB (local or Atlas), and Ollama for AI features (`ollama pull llama3.1:8b`, `ollama pull nomic-embed-text`).

MongoDB must be running for the server and for the tests. The tests use their own database (`DATABASE_URL` in `.env.test`),
and its name must end with `-test`, because they delete data.

To create the first admin, fill in the `SEED_ADMIN_*` values in `.env` and run `npm run seed:admin`.

## Scripts

`devstart` · `start` · `test` · `lint` · `format` · `check` (all gates) · `eval` (AI evaluation) · `seed:admin` (creates the first admin)

## Workflow

GitHub Flow + Top-Down TDD. See [CLAUDE.md](CLAUDE.md) and `docs/features/`.

# How we work: Git & GitHub

## Our routine

1. **Start work:** `claude`, then `/sync`.
2. **While working:** keep a draft PR open so the others see what you're doing.
3. **If you're blocked:** comment "Blocked by #N" on your issue.
4. **Finishing a step:** `/open-pr` (ticks the roadmap and moves your marker), a teammate approves, then **Squash and merge**,
   then `git switch main && git pull && git branch -D <branch>`.

We use **GitHub Flow**: `main` is always working, every change goes through its own branch and a reviewed Pull Request.

## The loop (every roadmap step)

```bash
# 0. Start every session with /sync (in Claude Code)

# 1. Start from an up-to-date main
git switch main
git pull

# 2. One branch per step / fix
git switch -c feature/006-reviews-crud

# 3. Work in small commits (tests first, then code)
git add <files>
git commit -m "test: add API tests for POST /movies/:id/reviews"

# 4. Push early, open a DRAFT PR so the team sees work in progress
git push -u origin HEAD
gh pr create --draft --base main --fill-first

# 5. Keep the branch up to date while working (no rebase, no force-push)
git fetch origin
git merge origin/main
npm run check

# 6. Ready: mark the PR "Ready for review", a teammate reviews and approves → Squash and merge
# 7. After merge (the branch is deleted on GitHub automatically)
git switch main
git pull
git branch -D feature/006-reviews-crud  # -d refuses after a squash merge (the commits differ from main)
```

## Rules

| Topic           | Rule                                                                                                                                                                                                                                                                                                                                |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `main`          | Protected. Never commit or push to it directly, never force-push.                                                                                                                                                                                                                                                                   |
| Branch names    | `feature/NNN-short-name` (roadmap step), `fix/short-name`, `docs/short-name`, `chore/short-name`, all lowercase with hyphens                                                                                                                                                                                                        |
| Branch size     | One roadmap step (or less) per branch. Merge within a few days; long-lived branches cause conflicts.                                                                                                                                                                                                                                |
| Commits         | Small and focused: one logical change that still passes `npm run check`. Never commit broken code to a branch you've asked others to review.                                                                                                                                                                                        |
| Commit messages | [Conventional Commits](https://www.conventionalcommits.org/): `type: what changed`, imperative, ≤ 72 characters. Types: `feat`, `fix`, `test`, `refactor`, `docs`, `chore`. A body explains _why_ when it isn't obvious.                                                                                                            |
| Secrets         | Never commit `.env`, tokens or passwords. Add new variable _names_ to `.env.example`.                                                                                                                                                                                                                                               |
| Sync            | `git merge origin/main` into your branch (not rebase, we never force-push). Do it at least daily, and before asking for review.                                                                                                                                                                                                     |
| Issues          | One GitHub Issue per roadmap step, assigned to its owner. The PR description says `Closes #<issue>`.                                                                                                                                                                                                                                |
| Pull Requests   | Use the PR template. Link the plan file. Open as **Draft** early; mark **Ready for review** when `npm run check` is green and `/review-changes` found nothing blocking. Keep PRs reviewable (aim < 400 changed lines).                                                                                                              |
| Reviews         | Every PR needs **≥ 1 approval from another teammate** (enforced). Review within 24h. Be specific; "request changes" for real problems, comments for suggestions. The author resolves every conversation before merging. Every review note, also in an approving review, is fixed, answered, or recorded on an issue before merging. |
| Merging         | **Squash and merge** only, by the PR author after approval and green CI. The squash commit message = the PR title in Conventional Commit form, e.g. `feat: reviews CRUD (#12)`.                                                                                                                                                     |
| Hotspot files   | `src/server.ts`, `src/tests/helpers/`, Swagger config: keep edits small, tell the team before changing them.                                                                                                                                                                                                                        |
| Conflicts       | Resolve them on your branch (merge `main` in), re-run `npm run check`, push. Ask the file's owner if unsure.                                                                                                                                                                                                                        |
| Releases        | Tag each submission on `main`: `git tag -a v1.0-assignment-1 -m "Assignment 1 submission"` then `git push origin v1.0-assignment-1`.                                                                                                                                                                                                |

## Commit message examples

```
feat: add POST /movies/:id/reviews
fix: return 404 when the movie of a review does not exist
test: add unit tests for average rating calculation
refactor: move rating aggregation into reviewService
docs: document auth routes in Swagger
chore: add bcrypt and jsonwebtoken
```

## Claude Code

Claude Code follows these rules too (see `CLAUDE.md`). It may commit on your branch, but **asks before pushing or
opening a PR, and never merges or approves**. Merging and approving are done by people.

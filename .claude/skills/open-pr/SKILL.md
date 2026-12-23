---
name: open-pr
description: GitHub Flow - commit reviewed work on the feature branch, push, and open a PR to main with the template. Never merges.
disable-model-invocation: true
---

Ship the current feature branch via GitHub Flow.

1. Verify: the branch is not `main`; `npm run check` passes; `/review-changes` was run and I approved.
2. Group the changes into small conventional commits (`feat:`, `test:`, `refactor:`, `docs:`...). Show me the
   proposed commits before running them.
3. If `main` has moved: `git fetch origin && git merge origin/main`, resolve conflicts, re-run `npm run check`.
4. Ask before pushing: `git push -u origin HEAD`.
5. Open the PR with `gh pr create --base main --fill-first`, then fill in the body from
   `.github/pull_request_template.md` using the plan file (link it) and the evaluation scores.
6. Show the PR URL and `gh pr checks`. **Do not merge.** I merge on GitHub (the branch auto-deletes). Then confirm that
   `gh pr view <number> --json state` shows `MERGED`, and only then run:
   `git switch main && git pull && git branch -D <branch>` (`-d` refuses after a squash merge).
7. Remind me to tick the step in `docs/ROADMAP.md` and move the `← CURRENT` marker (commit that on the next branch).

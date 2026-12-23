---
name: sync
description: Start-of-session team sync - fetch GitHub, read docs/ROADMAP.md from main, open PRs and issues, and report what changed, what affects the current developer, and their next step. Use at the start of every session, and whenever the user asks where the team stands.
allowed-tools: Read, Grep, Glob, Bash(git fetch *), Bash(git status *), Bash(git branch *), Bash(git log *), Bash(git show *), Bash(gh pr list *), Bash(gh issue list *), Bash(gh pr view *), Bash(gh issue view *)
---

Sync me with the team. **Read-only: do not switch branches, merge, pull or edit anything.**

GitHub is the source of truth for status: Issues = who owns which step and what's done, open/draft PRs = work in
progress, issue texts and comments = dependencies ("needs #8", "blocked by #8"). `docs/ROADMAP.md` = the plan, ticks
and each developer's `← CURRENT (<name>)` marker.

1. **Who am I?** Ask which developer you're working with if it isn't clear from this session (Saar / Shir / Noa).
2. **Fetch:** `git fetch --prune origin`. Note the current branch and `git status --short`.
3. **What's new on `main`:** `git log --oneline HEAD..origin/main` (merged since my branch/last pull, with authors).
   Read `docs/ROADMAP.md` **from `origin/main`** (`git show origin/main:docs/ROADMAP.md`).
4. **Live work:** `gh pr list --state open` (drafts = in progress; note PRs waiting for **my** review) and
   `gh issue list --state open --limit 30` (assignees). Open the issues for my current and next step with `gh issue view`
   to read their dependency notes and comments.
5. **Report, in at most ~15 lines:**
   - Merged since last time (what, by whom).
   - What the others are working on now.
   - **Affects me:** dependencies of my steps that are now met or still missing, changes to files I own, PRs I must review.
   - My next step (my marker in the roadmap + my open issue).
   - If my branch is behind `origin/main`: suggest `git merge origin/main`; if I'm on `main` and behind: suggest `git pull`.
     Don't run either.
6. Stop and wait for me.

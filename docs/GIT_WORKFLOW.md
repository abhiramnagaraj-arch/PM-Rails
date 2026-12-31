# Git Workflow & Team Presentation Guide — avancerPI · Pulse

This guide is designed to be opened right alongside **GitHub / Git GUI / `git log --graph`** when walking a team or reviewer through how **avancerPI · Pulse** was built, integrated, fixed, and released.

---

## 1. Visual Branch Strategy (Git Flow)

```mermaid
flowchart LR
    M["main (v3.0 Release)<br/>4c583c9 → 1fbdf9d"]
    D["develop (Integration Branch)<br/>PR #1 → PR #13 → 38c50a7"]
    R["release/v3.0<br/>cherry-pick a560010"]

    F0["chore/git-workflow-setup<br/>PR #1"] --> D
    F1["feature/rbac-and-project-visibility<br/>PR #2"] --> D
    F2["feature/project-lifecycle-release<br/>PR #3"] --> D
    F3["feature/project-archive-restore<br/>PR #5"] --> D
    F4["feature/kanban-board<br/>PR #6"] --> D
    F5["feature/notifications<br/>PR #7"] --> D
    F6["feature/attachments<br/>PR #8"] --> D
    F7["feature/issue-management<br/>PR #9"] --> D
    F8["docs/cleanup-readme-links<br/>PR #10"] --> D
    F9["fix/attachment-orphan-cleanup<br/>65ae004 · PR #11"] --> D
    F10["feature/api-v3-metadata<br/>107da20 · PR #12"] --> D
    F11["docs/readme-accuracy<br/>rebase conflict → 7d52f77 · PR #13"] --> D
    F12["feature/expand-activity-feed-limit<br/>8eae7d1 · --no-ff"] --> D
    F13["fix/revert-activity-feed-limit<br/>revert → f3c1ec1 · --no-ff"] --> D

    F9 -. "git cherry-pick 65ae004<br/>(new SHA: a560010)" .-> R
    D == "Release PR #15<br/>1fbdf9d" ==> M
```

### Protected Branch Roles
| Branch | Purpose | How Changes Land |
| :--- | :--- | :--- |
| **`main`** | Production-ready release snapshots | Only via Release PR from `develop` (never direct commits) |
| **`develop`** | Active integration branch | Via Pull Requests or `--no-ff` merges from short-lived topic branches |
| **`release/v3.0`** | Stabilizing v3.0 release branch | Cut from `develop`; receives targeted bugfixes via `git cherry-pick` |
| **`feature/*`, `fix/*`, `docs/*`, `chore/*`** | Short-lived single-purpose branches | Branched from `develop`, deleted after merge (or kept for history demo) |

---

## 2. How to Present Our Real Git History (In Git GUI / GitHub)

Open **`git log --graph --oneline --decorate --all`** (or the **Network / Commits** graph on GitHub) and walk through these real milestones in order:

| Skill Demonstrated | Branch / PR | Real Commit SHA | Talking Point for Your Team |
| :--- | :--- | :--- | :--- |
| **Setup & PR Template** | `chore/git-workflow-setup` → PR **#1** | `f97fc94` → `9628b75` | Added `.github/PULL_REQUEST_TEMPLATE.md`, workflow docs, and `.gitignore` for `backend/storage/*` so uploaded files never enter Git. |
| **Iterative Feature Delivery** | `feature/*` → PRs **#2, #3, #5–#9** | `c3823c1` (PR #9) | Each major capability (RBAC, Lifecycle, Archive, Kanban, Notifications, Attachments, Issues) shipped on its own scoped branch with migrations + RSpec tests + UI. |
| **Docs Cleanup via PR** | `docs/cleanup-readme-links` → PR **#10** | `17e260a` → `c7b643b` | Kept documentation honest and aligned with the repository. |
| **Standalone Bugfix** | `fix/attachment-orphan-cleanup` → PR **#11** | `65ae004` → `bda765b` | Fixed a real Ruby bug (`!defined?(attachment)` was always `false` in `AttachmentService`), adding a regression test that proves orphan blobs are deleted on DB error. |
| **`git cherry-pick`** | `release/v3.0` | `a560010` *(from `65ae004`)* | Copied **only** the critical orphan-blob bugfix onto `release/v3.0` without dragging in unrelated `develop` commits. Note the new commit SHA — normal for `cherry-pick`. |
| **`git rebase` + Real Conflict** | `feature/api-v3-metadata` (PR **#12**) & `docs/readme-accuracy` (PR **#13**) | `107da20`, `7d52f77` → `3ce7263` | Both branches started from `c7b643b` and edited adjacent lines in `backend/app/controllers/root_controller.rb`. Rebasing `docs/readme-accuracy` onto `develop` triggered a real conflict; resolved by keeping **both** `version: "3.0.0"` and `docs` + `api_base: "/api/v1"`, then pushed with `--force-with-lease`. |
| **CLI `git merge --no-ff`** | `feature/expand-activity-feed-limit` | `8eae7d1` → `2a26fe1` | Demonstrated merging from the command line with `--no-ff` so the branch curve stays visible in the commit graph. |
| **`git revert` (Safe Undo)** | `fix/revert-activity-feed-limit` | `f3c1ec1` → `38c50a7` | Safely rolled back `8eae7d1` (activity feed limit `25 → 12`) by creating an inverse commit — preserving audit history instead of rewriting it with `reset --hard`. |
| **Final Release PR** | `develop` → `main` (PR **#15**) | `1fbdf9d` | Consolidated all verified work (34 passing RSpec specs, healthy Docker stack) into `main`. |

> **Tip for explaining `rebase` conflicts:** During `git rebase develop`, `<<<<<<< HEAD` is the **target branch (`develop`)**, and the block below `=======` is **your replayed feature commit**. After editing out the markers, run `git add <file>` → `git rebase --continue` → `git push --force-with-lease`.

---

## 3. Cheat-Sheet: Which Git Command When?

| Goal | Command | Rewrites History? | Safe on Shared Branches? |
| :--- | :--- | :--- | :--- |
| Integrate feature into `develop` preserving branch shape | `git merge --no-ff <branch>` | No | **Yes** |
| Bring latest `develop` under your own unshared branch | `git rebase develop` + `git push --force-with-lease` | Yes (your branch only) | Only on private/feature branches |
| Undo a commit that is already pushed/merged | `git revert <sha>` | No (adds inverse commit) | **Yes** |
| Copy one specific bugfix to a release branch | `git cherry-pick <sha>` | No (creates new copy) | **Yes** |
| Cancel an in-progress rebase if stuck | `git rebase --abort` | No | **Yes** |
| Wipe local uncommitted history *(avoid on shared branches!)* | `git reset --hard` | Yes (destructive) | **No** |

---

## 4. Branch & Commit Naming Rules

### Branch Prefixes
- `feature/<short-name>` — new capability (e.g., `feature/kanban-board`)
- `fix/<short-name>` — bug fix or revert (e.g., `fix/attachment-orphan-cleanup`)
- `docs/<short-name>` — documentation updates (e.g., `docs/readme-accuracy`)
- `chore/<short-name>` — tooling, CI, workflow setup (e.g., `chore/git-workflow-setup`)
- `release/<version>` — release stabilization (e.g., `release/v3.0`)

### Conventional Commits
Format: `<type>(<scope>): <imperative summary>`

Examples from this repo:
- `feat(api): bump root API metadata version to 3.0.0`
- `fix(attachments): delete orphaned blob when DB insert fails`
- `docs(api): link real README in root response and update spec counts`
- `Revert "feat(dashboard): expand default activity feed limit from 12 to 25"`

---

## 5. Day-to-Day Commands (PowerShell)

```powershell
# 1. Start a branch from latest develop
git checkout develop
git pull origin develop
git checkout -b feature/<name>

# 2. Check status, review diff, and commit focused changes
git status
git diff
git add <specific-files>
git commit -m "feat(<scope>): <clear description>"

# 3. Push & open PR targeting develop (Web UI or GitHub CLI)
git push -u origin feature/<name>
# Optional via GitHub CLI: gh pr create --base develop --fill

# 4. Sync with develop before merging (linear history)
git fetch origin
git rebase origin/develop
git push --force-with-lease

# 5. Inspect the full visual graph in terminal
git log --graph --oneline --decorate --all -n 20
```

---

## 6. Files That Must NEVER Be Committed
- `.env`, `JWT_SECRET`, `SECRET_KEY_BASE`, `backend/config/master.key`, API keys, or passwords
- User-uploaded files (`backend/storage/*`) — persisted in Docker volume `pm_rails_attachments`
- `frontend/node_modules/` and `frontend/dist/`
- Logs, temp files, coverage reports, or local SQLite databases

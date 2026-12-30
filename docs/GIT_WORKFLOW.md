# Git Workflow Guide — avancerPI · Pulse

This repository follows a disciplined branch-and-PR workflow built around **two protected branches** (`main` and `develop`) and **short-lived topic branches**.

## Branch Strategy

```text
main        (protected — release snapshots only; merged via PR from develop)
 └── develop (protected — active integration branch; merged via PR from feature/*)
      ├── chore/git-workflow-setup
      ├── feature/rbac-and-project-visibility
      ├── feature/project-lifecycle-release
      ├── feature/project-archive-restore
      ├── feature/kanban-board
      ├── feature/notifications
      ├── feature/attachments
      ├── feature/issue-management
      └── docs/api-and-release-docs
```

## Branch Naming Convention
- `feature/<short-name>` — new functionality (e.g., `feature/kanban-board`)
- `fix/<short-name>` — bug fixes (e.g., `fix/task-status-update`)
- `docs/<short-name>` — documentation updates (e.g., `docs/api-documentation`)
- `chore/<short-name>` — tooling, config, workflow setup

## Commit Message Convention (Conventional Commits)
Format: `<type>(<scope>): <imperative summary>`

Examples:
- `feat(rbac): add CanCanCan Ability for 3-tier roles`
- `feat(kanban): add review status and board_position migration`
- `fix(tasks): prevent move on archived projects`
- `test(attachments): reject spoofed pdf magic bytes`
- `docs(git): add workflow guide and PR template`

## Day-to-Day Commands

### 1. Start a new feature branch from `develop`
```powershell
git checkout develop
git pull origin develop
git checkout -b feature/<name>
```

### 2. Review & commit changes in small focused steps
```powershell
git status
git diff
git add <specific-files>
git commit -m "feat(<scope>): <clear description>"
```

### 3. Push branch & open a Pull Request
```powershell
git push -u origin feature/<name>
```
Open a PR on GitHub targeting `develop`. Fill out every section of `.github/PULL_REQUEST_TEMPLATE.md` (including RSpec & build evidence).

### 4. Sync your branch with `develop` (Rebase or Merge)
**Rebase (linear, clean history — use only on your own unshared branch):**
```powershell
git fetch origin
git rebase origin/develop
# If conflicts happen: fix files, then:
git add <resolved-files>
git rebase --continue
git push --force-with-lease
```

**Merge (preserves exact history — safe on shared branches):**
```powershell
git fetch origin
git merge origin/develop
# If conflicts happen: fix files, then:
git add <resolved-files>
git commit -m "merge: sync develop into feature/<name>"
git push
```

### 5. Safely undo a bad commit (`git revert`)
Never `reset --hard` or force-push shared history. Use `revert` to create a clean inverse commit:
```powershell
git log --oneline -n 10
git revert <commit-sha>
git push
```

### 6. Copy a single commit onto another branch (`git cherry-pick`)
Useful when a small bugfix or doc commit on one branch is needed on another without merging the whole branch:
```powershell
git checkout <target-branch>
git cherry-pick <commit-sha>
git push
```

## Never Commit
- `.env` files, `JWT_SECRET`, `SECRET_KEY_BASE`, `backend/config/master.key`, API keys, or passwords
- User-uploaded files (`backend/storage/*`)
- `frontend/node_modules/` or `frontend/dist/`
- Local logs, temp files, or SQLite databases

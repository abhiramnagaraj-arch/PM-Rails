# Hands-On Git Evaluation Lab — Practice Safely!

This lab lets you **personally perform and master every single Git skill** listed in Section 2 of the Assignment Scope PDF — **without touching any production code or breaking `main` / `develop`**.

When you finish, you'll be able to *both run* and *clearly explain* every scenario during your evaluation!

---

## Checklist Mapped to Assignment PDF

- [x] Create and switch branches (`git checkout -b` / `git switch -c`)
- [x] Small focused commits & Pull Requests with test evidence (`PR #1 → PR #9`)
- [x] Sync a branch with `develop` via **merge** and **rebase**
- [ ] **Exercise 1:** Create, resolve, and explain a real **merge conflict**
- [ ] **Exercise 2:** Safely undo a bad commit with **`git revert`**
- [ ] **Exercise 3:** Copy one specific commit with **`git cherry-pick`**
- [ ] **Exercise 4:** Review a Pull Request with actionable feedback
- [ ] **Exercise 5:** Inspect & present your clean Git graph + Final Release PR (`develop → main`)

---

## Exercise 1 — Trigger & Resolve a Real Merge Conflict

**Why evaluators ask this:** Two developers edit the *same line* in the *same file* on two different branches. Git can't guess which version is right, so it pauses and asks you to decide.

Run these exact steps on a safe practice file (`docs/GIT_PRACTICE.md`):

```powershell
# 1. Start from latest develop and create Branch A
git checkout develop
git pull origin develop
git checkout -b lab/conflict-branch-a

# 2. Create docs/GIT_PRACTICE.md on Branch A
Set-Content -Path docs/GIT_PRACTICE.md -Value "Status: Approved by Backend Team"
git add docs/GIT_PRACTICE.md
git commit -m "docs(lab): add practice status on branch A"

# 3. Switch back to develop and create Branch B with a DIFFERENT line
git checkout develop
git checkout -b lab/conflict-branch-b
Set-Content -Path docs/GIT_PRACTICE.md -Value "Status: Approved by Frontend Team"
git add docs/GIT_PRACTICE.md
git commit -m "docs(lab): add practice status on branch B"

# 4. Merge Branch A into Branch B -> CONFLICT!
git merge lab/conflict-branch-a
```

You will see:
```text
CONFLICT (add/add): Merge conflict in docs/GIT_PRACTICE.md
Automatic merge failed; fix conflicts and then commit the result.
```

Open `docs/GIT_PRACTICE.md` — it looks like:
```text
<<<<<<< HEAD
Status: Approved by Frontend Team
=======
Status: Approved by Backend Team
>>>>>>> lab/conflict-branch-a
```

**How to resolve it:**
1. Delete the `<<<<<<<`, `=======`, and `>>>>>>>` markers.
2. Write the final combined truth:
   ```text
   Status: Approved by Frontend & Backend Teams
   ```
3. Complete the merge:
   ```powershell
   git add docs/GIT_PRACTICE.md
   git commit -m "merge: resolve conflict in docs/GIT_PRACTICE.md by combining both team approvals"
   git log --oneline --graph -n 5
   ```

**What to say during evaluation:**
> *"Git detected conflicting edits on the same line of `docs/GIT_PRACTICE.md` between `HEAD` and `lab/conflict-branch-a`. I inspected both sides, removed the conflict markers, kept the combined decision, staged the file, and completed the merge commit."*

---

## Exercise 2 — Safely Undo a Commit with `git revert`

**Why evaluators ask this:** Once commits are pushed to a shared branch, rewriting history (`git reset --hard` + force push) breaks teammates' copies. `git revert` creates a **new opposite commit** so history stays safe and auditable.

```powershell
# Stay on lab/conflict-branch-b (or create lab/revert-demo from develop)
git checkout -b lab/revert-demo develop

# 1. Make an "accidental" commit
Add-Content -Path docs/GIT_PRACTICE.md -Value "`nBAD LINE: accidental debug note"
git add docs/GIT_PRACTICE.md
git commit -m "docs(lab): add accidental debug note"

# 2. Check the SHA of the bad commit
git log --oneline -n 3

# 3. Revert it safely (replace <SHA> with the hash printed above)
git revert <SHA> --no-edit

# 4. Verify the bad line is gone while BOTH commits stay in history!
Get-Content docs/GIT_PRACTICE.md
git log --oneline -n 4
```

**What to say during evaluation:**
> *"Instead of using `git reset --hard` which deletes history, I used `git revert <sha>` to create a new commit that cleanly reverses only the accidental change while keeping the commit log auditable."*

---

## Exercise 3 — Copy One Targeted Commit with `git cherry-pick`

**Why evaluators ask this:** Sometimes you only want **one small bugfix or doc commit** from another branch — *not* all 15 unfinished commits on that branch.

```powershell
# 1. Create a branch with TWO commits (one good fix, one unfinished WIP)
git checkout -b lab/source-with-wip develop
Set-Content -Path docs/CHERRY_PICK_FIX.md -Value "Hotfix: clarified API timeout note."
git add docs/CHERRY_PICK_FIX.md
git commit -m "fix(docs): clarify API timeout note"

# Grab the SHA of that FIRST commit (copy it!)
git log --oneline -n 2

Set-Content -Path docs/UNFINISHED_WIP.md -Value "Work in progress — do not ship yet"
git add docs/UNFINISHED_WIP.md
git commit -m "wip: unfinished draft"

# 2. Switch to a clean target branch and pick ONLY the first commit!
git checkout -b lab/target-cherry-pick develop
git cherry-pick <FIRST_COMMIT_SHA>

# 3. Verify ONLY CHERRY_PICK_FIX.md came over (UNFINISHED_WIP.md is NOT here!)
Get-ChildItem docs\
git log --oneline -n 3
```

**What to say during evaluation:**
> *"I used `git cherry-pick <sha>` to pull only the completed fix commit onto the target branch without bringing along the unfinished WIP commit."*

---

## Exercise 4 — Merge vs Rebase (Know the Exact Difference!)

| Aspect | `git merge develop` | `git rebase develop` |
| :--- | :--- | :--- |
| **History shape** | Preserves branches + creates a merge commit | Replays your commits on top of `develop` (straight line) |
| **Safe on shared branches?** | **Yes** — never rewrites commit SHAs | **No** — rewrites SHAs (use only on your own unshared branch) |
| **Conflict handling** | Resolve all conflicts once in 1 merge commit | Resolve commit-by-commit (`git rebase --continue`) |

---

## Exercise 5 — Reviewing a Pull Request Properly

When reviewing another developer's PR on GitHub, leave **actionable, specific feedback** (not just *"LGTM"*). Check:
1. **Correctness & Edge Cases:** Are `nil`, empty arrays, archived projects, and unauthorized roles handled?
2. **Security:** No secrets/uploads committed? Server-side RBAC & privacy enforced (not UI-only)?
3. **Tests:** Do specs actually test the failure paths (`401`/`403`/`404`/`409`/`422`), not just happy paths?
4. **Scope:** Small focused diff? Clear commit messages?

Example review comment:
> *"Great work isolating the storage logic in `StorageService`. One small suggestion: in `AttachmentService#persist_upload!`, let's double-check we delete the written blob if `Attachment.create!` fails validation so orphaned files don't pile up on disk."*

---

## Clean Up Your Temporary Practice Branches (When Done)

After you're comfortable (or after showing them during evaluation!):
```powershell
git checkout develop
git branch -D lab/conflict-branch-a lab/conflict-branch-b lab/revert-demo lab/source-with-wip lab/target-cherry-pick
```

*(Note: Keep these branches pushed to GitHub if your evaluator wants to inspect your live conflict/revert/cherry-pick examples!)*

---

## Inspect Your Full Project Git Graph

```powershell
git log --graph --oneline --all --decorate -n 40
```

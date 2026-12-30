# Project Archive & Restore Policy — avancerPI · Pulse

This document defines the exact behavior of archived projects and their existing tasks, allocations, comments, and history.

## 1. Soft Archive (Non-Destructive)
- Archiving a project **never permanently deletes** the project or any related data.
- Archive records are audited on the project:
  - `archived_at` — UTC timestamp when archived
  - `archived_by_user_id` — the Project Owner or `super_admin` who archived it
  - `archive_reason` — optional explanation (max 280 chars)
- **Active project listings hide archived projects by default** (`GET /api/v1/projects`).
- A dedicated **Archived** view displays them via `GET /api/v1/projects?archived=true` (and `archived=all` returns both).

## 2. Separation of Archive vs Delivery Status
- `delivery_status` (`initiated` | `in_progress` | `completed`) is **preserved across archive and restore**.
- Archiving a `completed` project keeps its `delivery_status = "completed"`; restoring it brings it back as `completed`.
- Archiving an `in_progress` project keeps its `delivery_status = "in_progress"`; restoring it brings it back as `in_progress`.

## 3. Policy for Existing Tasks & Allocations While Archived
| Action | Behavior | HTTP Status |
| :--- | :--- | :---: |
| **View project, tasks, comments, history** | **Allowed** (read-only audit access, still respecting `public`/`private` visibility) | `200 OK` |
| **Create new task** | **Blocked** — must restore the project first | `409 Conflict` |
| **Edit, move, or delete existing task** | **Blocked (frozen)** — preserves exact state at archive time | `409 Conflict` |
| **Add / remove collaborators on existing task** | **Blocked (frozen)** | `409 Conflict` |
| **Add / update / remove project allocations** | **Blocked** — active allocations are soft-released on archive (`release_reason = 'project_archived'`) | `409 Conflict` |
| **Restore project** | **Allowed** for Project Owner or `super_admin` only — clears archive fields and unfreezes all tasks | `200 OK` |

## 4. Restoration Behavior
- Restoring clears `archived_at`, `archived_by_user_id`, and `archive_reason`, and sets `status = 'active'`.
- Every existing task, comment, collaborator, and activity log entry returns untouched.
- Any crew members soft-released on archive remain listed under **Released / Past Delivery Team** so the owner can re-assign them with one click when work resumes.

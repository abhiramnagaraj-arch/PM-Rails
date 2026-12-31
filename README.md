# avancerPI · Pulse

Internal **Project, Task, Issue & Resource Management** platform for **AvancerPI Solutions** — built on **React 18 + TypeScript + Tailwind CSS**, **Ruby on Rails 8.1.4 (API-only)**, **PostgreSQL 17**, and **Docker Compose**.

> **Walking through this repo with a team?** Start with [Architecture & Flow](#architecture--flow), then open [docs/GIT_WORKFLOW.md](docs/GIT_WORKFLOW.md) alongside your Git GUI / GitHub Network graph to present every real PR, rebase conflict, cherry-pick, revert, and release merge.

---

## Table of Contents

1. [Tech Stack](#tech-stack)
2. [Architecture & Flow](#architecture--flow)
3. [3-Tier RBAC (CanCanCan) & Project Visibility](#3-tier-rbac-cancancan--project-visibility)
4. [Project Delivery Lifecycle & Load-Point Reset](#project-delivery-lifecycle--load-point-reset)
5. [How Notifications & `@mentions` Work](#how-notifications--mentions-work)
6. [How Issue Management Works (and Who Can Raise Issues)](#how-issue-management-works-and-who-can-raise-issues)
7. [How Document & Attachment Storage Works](#how-document--attachment-storage-works)
8. [Database Schema (12 Tables)](#database-schema-12-tables)
9. [Complete REST API Reference (`/api/v1`)](#complete-rest-api-reference-apiv1)
10. [Quick Start (Docker Compose) & Seeded Logins](#quick-start-docker-compose--seeded-logins)
11. [Running Tests & Builds](#running-tests--builds)
12. [Known Nuances & Future Improvements](#known-nuances--future-improvements)
13. [Folder Structure & Docs](#folder-structure--docs)

---

## Tech Stack

| Layer | Technology | Details |
| :--- | :--- | :--- |
| **Frontend** | React 18, TypeScript 5.6, Vite 6, Tailwind CSS 3.4 | `react-router-dom` v6, `lucide-react`, day/night editorial UI, `Ctrl+K` command palette |
| **Proxy / Web Server** | Nginx 1.27 (`nginx:1.27-alpine`) | Serves SPA on `:3000` (container `:80`) and proxies `/api/*` → `http://backend:8000/api/` |
| **Backend** | Ruby 3.3+, **Rails 8.1.4 (API-only)**, Puma | Thin controllers, modular services, explicit serializers, `rack-cors` |
| **Authorization** | **`cancancan` (`~> 3.6`)** | Single-source `Ability` + `ProjectAccessScope` SQL privacy filter |
| **Database** | PostgreSQL 17 (`postgres:17-alpine`) | 8 sequential migrations with `CHECK` constraints, indexes & `ON DELETE` rules |
| **Auth** | `bcrypt` + `jwt` (HS256) | `has_secure_password`, live DB user/role/`is_active` lookup on every request |
| **File Storage** | Docker Named Volume (`pm_rails_attachments`) | Mounted at `/app/storage` behind swappable `StorageService`; gitignored |
| **Testing** | RSpec (`rspec-rails` 7.1) | **10 request spec files (35 examples, 0 failures)** against PostgreSQL 17 |

---

## Architecture & Flow

```mermaid
flowchart LR
    Browser["Browser<br/>http://localhost:3000"] --> Nginx["Nginx (pm-rails-frontend)<br/>:3000 → :80"]
    Nginx -- "Static SPA" --> Dist["React 18 + Vite Bundle"]
    Nginx -- "Proxy /api/*" --> Rails["Rails 8 Puma (pm-rails-backend)<br/>:8000"]
    Rails -- "ActiveRecord" --> PG["PostgreSQL 17 (pm-rails-db)<br/>:5432"]
    Rails -- "StorageService" --> Vol["Docker Volume<br/>pm_rails_attachments (/app/storage)"]
```

### Request Pipeline
`routes.rb` → `Api::V1::*Controller` (JWT auth, strict JSON validation, CanCanCan `authorize!`) → `app/services/*` (`ProjectAccessScope`, `ProjectLifecycleService`, `TaskBoardService`, `NotificationService`, `MentionParser`, `AttachmentValidator`, `StorageService`, `IssueService`) → ActiveRecord / PostgreSQL → `app/serializers/*` → JSON response (or uniform `{ "error": { "code", "message", "details?" } }`).

---

## 3-Tier RBAC (CanCanCan) & Project Visibility

Authorization lives in [backend/app/models/ability.rb](backend/app/models/ability.rb) and [backend/app/services/project_access_scope.rb](backend/app/services/project_access_scope.rb).

| Role | Account | Account Management | Workspace & Project Access |
| :--- | :--- | :--- | :--- |
| **`super_admin`** | System account (`admin@avancerpi.local`, *not a person*) | Override roles, passwords & active status of **both `admin` and `member` accounts** | Sees & manages **all** public and private projects, owners, tasks, issues, and attachments |
| **`admin`** | **CEO** & **Project Managers** | Manage **`member` accounts only** (`403` on `super_admin` / other `admin`s) | Create projects (`public` or `private` + assign Owner); full control on owned projects; read-only on other public projects; **hidden (`404`)** on other people's private projects |
| **`member`** | All 38 employees | Own password only | View public projects + private projects they belong to; participate (tasks/comments/issues/files) only where assigned/participating |

**Privacy guarantee:** `ProjectAccessScope.visible_projects(user)` filters projects, tasks, dashboard KPIs, global search, activity logs, employee profiles, notifications, attachments, and issues. Inaccessible private records return **`404 NOT_FOUND`** so existence is never leaked.

---

## Project Delivery Lifecycle & Load-Point Reset

- **Independent flags:** `delivery_status` (`initiated → in_progress → completed`) is orthogonal to soft-archive (`archived_at`, `archived_by_user_id`, `archive_reason`). See [docs/ARCHIVE_POLICY.md](docs/ARCHIVE_POLICY.md).
- **Auto-promotion:** Moving any task into `in_progress`, `review`, or `completed` promotes `initiated → in_progress`.
- **Strict auto-completion:** When **all tasks** in a project are `completed` (`total >= 1`, no issue severity gating), the project becomes **`completed`** and **automatically soft-releases all active `project_members`** (`released_at = NOW()`), freeing their allocation `%` while preserving them as **Released / Past Delivery Team** alumni.
- **Owner / `super_admin` reopen:** Reopen manually (`POST /api/v1/projects/:id/reopen`), by adding an **`enhancement`** or **`escalation`** task, or by reopening a completed task. Alumni can be re-added with one click (`POST /api/v1/projects/:id/members/reallocate-alumni`).
- **Load-point reset:** Priority weights are `high = 3`, `medium = 2`, `low = 1`. Completing a task immediately frees those points from the assignee's `active_load_points` and returns `load_delta` (`"−3 pts freed for <Name>"`).

---

## How Notifications & `@mentions` Work

Implemented in [notification_service.rb](backend/app/services/notification_service.rb), [mention_parser.rb](backend/app/services/mention_parser.rb), and [NotificationBell.tsx](frontend/src/components/notifications/NotificationBell.tsx).

```mermaid
flowchart LR
    Action["Task / Issue / Comment<br/>or Project Lifecycle Event"] --> NS["NotificationService.deliver!"]
    NS --> Rules["Filter Recipients:<br/>1. Must be active<br/>2. Skip actor (no self-alerts)<br/>3. Must pass can_view_project?"]
    Rules --> DB[("notifications table<br/>per-user rows")]
    Bell["NotificationBell UI<br/>(polls unread count every 30s)"] --> API["GET /api/v1/notifications"]
    API --> DB
```

### What triggers a notification?
| Event | Who Gets Notified? | Link Opened on Click |
| :--- | :--- | :--- |
| **Task assigned / reassigned** | New assignee | `/projects/:project_id/tasks/:task_id` |
| **Task status changed** (incl. Kanban drag) | Assignee, project owner, task collaborators | `/projects/:project_id/tasks/:task_id` |
| **Project completed / reopened** | Project owner & project members | `/projects/:project_id` |
| **Issue created / assigned / reopened** | Active project members, project owner, assignee, reporter | `/projects/:project_id/issues/:issue_id` |
| **`@mention` in task or issue comment** | Matching active users (e.g. `@aditya.karun` or `@girish`) | Task or issue detail page |

### Why you might see "No notifications"
1. **No self-notifications:** `NotificationService.deliver!` intentionally skips the actor (`next if actor && user.id == actor.id`). If you trigger actions while signed in as `admin@avancerpi.local`, the **other** affected users (e.g., `sharadhi.vk@avancerpi.local`, assignees, crew) receive the alerts — not `admin@avancerpi.local`.
2. **System admin isn't an employee:** `admin@avancerpi.local` has `employee_id = nil`, so it is never a project owner/member/assignee (it only gets notified if someone explicitly `@admin` mentions it).
3. **30-second polling:** The bell badge polls `/api/v1/notifications/unread-count` every 30 seconds (opening the bell refreshes immediately).

---

## How Issue Management Works (and Who Can Raise Issues)

Implemented in [issue_service.rb](backend/app/services/issue_service.rb) and `frontend/src/pages/IssuesPage.tsx` / `IssueDetailPage.tsx`.

- **Severity (for issues only — does NOT block project completion):** `critical`, `high`, `medium`, `low`
- **Status workflow:** `open` → `in_progress` → `resolved` / `closed` → **Reopen** (`reopen_count` increments)
- **Optional task link:** Can link to a task inside the **same project** (cross-project links rejected with `422`).
- **1-click escalation:** Project Owner or `super_admin` can promote any issue into an **`escalation` task** (`POST /api/v1/issues/:id/promote-to-task`), which also reopens a completed project if needed.

### Can someone who does NOT belong to a project raise an issue?
| Project Visibility | Role / Relationship | View Issues? | Raise Issue? | Comment? | Update? | Reopen? | Promote / Delete? |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Private** | Outsider (not owner/member) | `404` Hidden | `404` Hidden | `404` | `404` | `404` | `404` |
| **Public** | Outsider (not owner/member) | Yes | **`403` No** | **`403` No** | **`403` No** | **`403` No** | **`403` No** |
| **Public or Private** | Project Member | Yes | Yes | Yes | If reporter or assignee | Yes | `403` No |
| **Public or Private** | Project Owner / `super_admin` | Yes | Yes | Yes | Yes | Yes | Yes |

> **Design rule:** Currently, outsiders **cannot** raise issues even on public projects (`IssueService.create!` enforces `ProjectAccessScope.can_participate_in_project?`). If you ever want any authenticated employee to report bugs on **public** projects, that is a single deliberate rule change in `IssueService.create!` (keeping private projects locked at `404`).

---

## How Document & Attachment Storage Works

Implemented in [attachment_service.rb](backend/app/services/attachment_service.rb), [attachment_validator.rb](backend/app/services/attachment_validator.rb), and [storage_service.rb](backend/app/services/storage_service.rb).

- **Where files live:** Inside the Docker named volume **`pm_rails_attachments`**, mounted at **`/app/storage`** inside `pm-rails-backend` (`STORAGE_ROOT=/app/storage`). Files persist across container restarts and image rebuilds (only `docker compose down -v` deletes volumes). Never committed to Git (`backend/storage/*` is gitignored).
- **Folder layout:** `/app/storage/projects/<project_id>/<uuid>.<ext>` or `/app/storage/tasks/<task_id>/<uuid>.<ext>`.
- **Database metadata (`attachments` table):** Each upload stores `original_filename` (sanitized), server-detected `content_type`, `byte_size`, unique UUID `storage_key`, `checksum_sha256`, `uploaded_by_user_id`, and `uploader_name` — with a DB `CHECK` constraint enforcing **project XOR task**.
- **Upload limits & allowed types:**
  - **Max size:** **`10 MB` per file** (`MAX_ATTACHMENT_BYTES=10485760` env var, configurable). Empty (`0`-byte) files are rejected (`422`).
  - **Allowed formats (strict binary magic-byte sniffing — never trusts filename or browser `Content-Type`):** **PNG**, **JPEG**, **GIF**, **WebP**, and **PDF**. Spoofed files (e.g., HTML renamed to `.pdf`) are rejected with `422 VALIDATION_ERROR`.
  - **No total project/global quota** is enforced in app code — storage is bounded by host disk size.
- **Security protections:**
  - UUID storage keys prevent collisions and hide original filenames on disk.
  - `StorageService.resolve_path!` blocks `../` path traversal.
  - Downloads require auth + `can_view_project?` (`404` on private projects) and send `X-Content-Type-Options: nosniff`.
  - **Orphan cleanup (PR #11):** If `Attachment.create!` fails after writing the file, `AttachmentService.persist_upload!` deletes the written blob immediately so no orphaned files leak on disk.

---

## Database Schema (12 Tables)

| Table | Purpose & Key Rules |
| :--- | :--- |
| **`employees`** | Team directory (`name`, `email UNIQUE`, `role`, `vertical`, `capacity_limit 1..50`) |
| **`users`** | Login accounts (`role IN ('super_admin','admin','member')`, `password_digest`, `employee_id UNIQUE SET NULL`, `is_active`) |
| **`projects`** | Initiatives (`owner_id`, `visibility`, `delivery_status`, `completed_at`, `reopen_count`, `archived_at`, `archived_by_user_id`, `archive_reason`) |
| **`project_members`** | M:N allocations (`allocation_percent 5..100`, `released_at`, `release_reason`) |
| **`tasks`** | Project work items (`status IN ('todo','in_progress','review','completed')`, `board_position`, `priority`, `task_type`, `completed_at`, `completed_load_points`) |
| **`task_collaborators`** | M:N extra helpers (`UNIQUE (task_id, employee_id)`) |
| **`task_comments`** | Task comments (triggers `@mention` notifications) |
| **`notifications`** | Per-user alerts (`recipient_user_id`, `actor_user_id`, `event_type`, `title`, `message`, `link_path`, `read_at`) |
| **`attachments`** | Project XOR task metadata (`content_type`, `byte_size > 0`, UUID `storage_key`, `checksum_sha256`) |
| **`issues`** | Project issues (`task_id` optional same-project FK, `severity`, `status`, `reporter_*`, `assignee_id`, `reopen_count`) |
| **`issue_comments`** | Issue comments (triggers `@mention` notifications) |
| **`activity_logs`** | Audit trail for projects, tasks, issues, allocations, users & attachments |

---

## Complete REST API Reference (`/api/v1`)

### Health & Root
| Method | Path | Auth | Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | `{ name, version: "3.0.0", docs, api_base: "/api/v1" }` |
| `GET` | `/api/v1/health` | Public | Runs `SELECT 1` → `200 { status: "ok", database: "connected" }` |

### Auth & Access
| Method | Path | Auth | Notes |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/login` | Public | `{ email, password }` → `{ access_token, token_type: "bearer", user }` |
| `GET` | `/api/v1/auth/me` | Any | Current `UserOut` |
| `POST` | `/api/v1/auth/change-password` | Any | `{ current_password, new_password }` |
| `GET` | `/api/v1/auth/users` | Admin / Super Admin | Lists all accounts |
| `PATCH` | `/api/v1/auth/users/:user_id/role` | **Super Admin** | `{ role: "super_admin"\|"admin"\|"member" }` |
| `POST` | `/api/v1/auth/users/:user_id/reset-password` | Super Admin (all) / Admin (`member` only) | `{ new_password }` |
| `PATCH` | `/api/v1/auth/users/:user_id/status` | Super Admin (all) / Admin (`member` only) | `{ is_active }` (immediate `401` revocation) |

### Dashboard, Activity, Search & Notifications
| Method | Path | Auth | Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/dashboard/summary` | Any | Privacy-scoped KPIs, 4 core verticals, workload, needs attention |
| `GET` | `/api/v1/activity?limit=12` | Any | Privacy-scoped recent activity (`1..50`) |
| `GET` | `/api/v1/search?q=` | Any | Privacy-scoped `ILIKE` search across projects, tasks & employees |
| `GET` | `/api/v1/notifications?unread=true&limit=30` | Any | Own notifications + `unread_count` |
| `GET` | `/api/v1/notifications/unread-count` | Any | `{ unread_count }` |
| `PATCH` | `/api/v1/notifications/:id/read` | Owner (`404` otherwise) | Marks single notification read |
| `POST` | `/api/v1/notifications/read-all` | Any | Marks all own notifications read |

### Projects, Lifecycle, Archive & Allocations
| Method | Path | Auth | Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/projects?archived=false\|true\|all&vertical=` | Any | Hides archived by default; privacy-scoped |
| `POST` | `/api/v1/projects` | Admin / Super Admin | Supports `visibility`, `owner_id`, `member_ids[]` |
| `GET` | `/api/v1/projects/:id` | Visible | Detail + `tasks` sorted by `board_position ASC` + `released_members` |
| `PATCH` | `/api/v1/projects/:id` | Owner / Super Admin | Update metadata, visibility, owner, due date |
| `DELETE` | `/api/v1/projects/:id` | Owner (`admin`) / Super Admin | Cascades tasks, members, attachments, issues |
| `POST` | `/api/v1/projects/:id/reopen` | Owner / Super Admin | `{ reason }` (`completed → in_progress`) |
| `POST` | `/api/v1/projects/:id/archive` | Owner / Super Admin | `{ reason }` (soft archive, freezes tasks, releases crew) |
| `POST` | `/api/v1/projects/:id/restore` | Owner / Super Admin | Preserves `delivery_status` & unfreezes tasks |
| `POST` | `/api/v1/projects/:project_id/members` | Owner / Super Admin | Add or reactivate soft-released member |
| `POST` | `/api/v1/projects/:project_id/members/reallocate-alumni` | Owner / Super Admin | Optional `{ employee_ids[] }` — 1-click crew restore |
| `PATCH` / `DELETE` | `/api/v1/projects/:project_id/members/:employee_id` | Owner / Super Admin | Update `%` or remove allocation (`409` if archived) |

### Tasks & 4-Column Kanban
| Method | Path | Auth | Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/tasks` | Any | Filters: `q`, `project_id`, `vertical`, `status`, `assignee_id`, `priority`, `sort_by`, `order` |
| `POST` | `/api/v1/tasks` | Owner / Member / Super Admin | Supports `task_type` (`standard\|enhancement\|escalation`) |
| `GET` | `/api/v1/tasks/:id` | Visible | Task detail |
| `PATCH` | `/api/v1/tasks/:id` | Owner / Super Admin (full) or Assignee/Collab (`status` only) | Returns `load_delta` & `project_lifecycle` |
| `PATCH` | `/api/v1/tasks/:id/move` | Same as update | `{ status, board_position }` — atomic reorder |
| `DELETE` | `/api/v1/tasks/:id` | Owner / Super Admin | `409` if archived |
| `POST` / `DELETE` | `/api/v1/tasks/:task_id/collaborators(/:employee_id)` | Owner / Super Admin | `409` if duplicate or primary owner |
| `GET` / `POST` / `DELETE` | `/api/v1/tasks/:task_id/comments(/:comment_id)` | Participant / Author or Owner | Triggers `@mention` notifications |
| `GET` | `/api/v1/tasks/:task_id/history` | Visible | Task activity logs |

### Attachments
| Method | Path | Auth | Notes |
| :--- | :--- | :--- | :--- |
| `GET` / `POST` | `/api/v1/projects/:project_id/attachments` | Visible / Participant | `multipart/form-data` `file` (PNG/JPEG/GIF/WebP/PDF, max `10 MB`) |
| `GET` / `POST` | `/api/v1/tasks/:task_id/attachments` | Visible / Participant | Magic bytes checked; spoofed files → `422` |
| `GET` | `/api/v1/attachments/:id/download` | Visible | Optional `?preview=1`; `X-Content-Type-Options: nosniff` |
| `DELETE` | `/api/v1/attachments/:id` | Uploader / Owner / Super Admin | Deletes DB row & stored blob (`409` archived) |

### Issues
| Method | Path | Auth | Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/issues` | Any | Privacy-scoped; filters `project_id`, `task_id`, `severity`, `status`, `assignee_id`, `q` |
| `GET` / `POST` | `/api/v1/projects/:project_id/issues` | Visible / Participant | Optional same-project `task_id`; notifies crew |
| `GET` / `PATCH` / `DELETE` | `/api/v1/issues/:id` | Visible / Reporter, Assignee or Owner | Full activity history & assignee alerts |
| `POST` | `/api/v1/issues/:id/reopen` | Participant / Reporter | `resolved\|closed → open` (increments `reopen_count`) |
| `POST` | `/api/v1/issues/:id/promote-to-task` | Owner / Super Admin | Creates linked `escalation` task |
| `GET` / `POST` / `DELETE` | `/api/v1/issues/:id/comments(/:comment_id)` | Participant / Author or Owner | Triggers `@mention` notifications |
| `GET` | `/api/v1/issues/:id/history` | Visible | Issue activity logs |

### Employees
| Method | Path | Auth | Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/employees` | Any | Active load points, active-only allocation `%`, workload status |
| `POST` / `PATCH` / `DELETE` | `/api/v1/employees(/:id)` | Admin / Super Admin | Auto-provisions `member` login (`Welcome@2026`) |
| `GET` | `/api/v1/employees/:id/profile` | Any | Privacy-scoped allocations, tasks, efficiency `%` |

---

## Quick Start (Docker Compose) & Seeded Logins

```powershell
Copy-Item .env.example .env      # set strong JWT_SECRET & SECRET_KEY_BASE
docker compose up --build -d     # starts pm-rails-db, pm-rails-backend, pm-rails-frontend
```

- **Web App:** `http://localhost:3000`
- **API via Nginx:** `http://localhost:3000/api/v1`
- **Direct Rails API:** `http://localhost:8000/api/v1`
- **Healthcheck:** `http://localhost:8000/api/v1/health`

| Role | Email | Default Password |
| :--- | :--- | :--- |
| **Super Admin** *(system account)* | `admin@avancerpi.local` | `Admin@2026` |
| **Admin** *(CEO)* | `akmal.waheed@avancerpi.local` | `Avancer@2026` |
| **Admin** *(PM)* | `sharadhi.vk@avancerpi.local` | `Avancer@2026` |
| **Member** *(38 workers)* | `<first.last>@avancerpi.local` | `Welcome@2026` |

Key env vars ([.env.example](.env.example)): `DATABASE_URL`, `TEST_DATABASE_URL`, `CORS_ORIGINS`, `JWT_SECRET`, `JWT_EXPIRE_MINUTES`, `SECRET_KEY_BASE`, `SEED_ON_START`, `STORAGE_ROOT` (`/app/storage`), `MAX_ATTACHMENT_BYTES` (`10485760`).

*(Use `docker compose down` to preserve PostgreSQL & attachment volumes; avoid `-v` unless intentionally wiping all data.)*

---

## Running Tests & Builds

```powershell
# Backend RSpec (35 examples, 10 spec files) against PostgreSQL 17
docker run --rm --network pm-rails_default `
  -e RAILS_ENV=test `
  -e TEST_DATABASE_URL=postgresql://cadence:cadence_dev@db:5432/cadence_test `
  --entrypoint bash pm-rails-backend `
  -c "bundle exec rails db:prepare && bundle exec rspec"

# Frontend TypeScript check & production build
cd frontend
npm run build
```

---

## Known Nuances & Future Improvements

Audited directly against the running codebase:
- **Issue status notifications:** `IssueService.update!` logs `issue_status` activity when moving an issue to `resolved`/`closed`, and notifies on create / assign / reopen / `@mention` comments — adding a notification on `resolved`/`closed` transitions is an easy enhancement.
- **Outsider issue reporting:** Currently `IssueService.create!` restricts raising issues to project owners, members, and `super_admin` (`403` for non-members on public projects). Allow non-members on **public** projects only if cross-team bug reporting is desired.
- **Released alumni access check:** `ProjectAccessScope.can_participate_in_project?` currently checks `project.project_members.exists?` (not `active_project_members`), meaning soft-released alumni still pass participation checks on completed projects.
- **Real-time delivery:** `NotificationBell` polls every 30 seconds; upgrading to ActionCable/WebSockets would provide instant push badges.
- **No per-project/global storage quota:** Uploads are capped at `10 MB` per file, bounded overall by host disk.

---

## Folder Structure & Docs

```text
PM-Rails/
├── .github/PULL_REQUEST_TEMPLATE.md
├── docs/
│   ├── ARCHIVE_POLICY.md             # Archive & frozen-task policy
│   └── GIT_WORKFLOW.md               # Visual Git Flow & team presentation guide
├── backend/
│   ├── app/
│   │   ├── controllers/api/v1/       # auth, dashboard, projects, tasks, employees, notifications, attachments, issues
│   │   ├── errors/api_errors.rb
│   │   ├── models/                   # ability.rb + 12 ActiveRecord models
│   │   ├── serializers/              # explicit JSON serializers
│   │   └── services/                 # project_access_scope, project_lifecycle, task_board, notification, mention_parser, attachment_validator, storage, issue, ...
│   ├── db/migrate/                   # 8 migrations (20261228000001 .. 20261230000008)
│   ├── db/seeds.rb
│   ├── spec/requests/                # 10 request spec files (35 examples)
│   └── storage/.keep                 # Docker volume mount (contents gitignored)
├── frontend/src/
│   ├── api/client.ts
│   ├── components/                   # attachments/, issues/, notifications/, project/, TaskViews, AuthModals, ProjectModal, NewTaskModal, ...
│   └── pages/                        # Overview, Projects, ProjectDetail, TaskDetail, AllTasks, Issues, IssueDetail, Allocate, Team, Login
├── postman/
├── docker-compose.yml
├── .env.example
└── README.md
```

- **Git Workflow & Presentation Guide:** [docs/GIT_WORKFLOW.md](docs/GIT_WORKFLOW.md)
- **Project Archive Policy:** [docs/ARCHIVE_POLICY.md](docs/ARCHIVE_POLICY.md)
- **Postman Collection:** [postman/](postman/)

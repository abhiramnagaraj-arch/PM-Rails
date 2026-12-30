# avancerPI · Pulse

Internal **Project, Task, Issue & Resource Management** workspace built for **AvancerPI Solutions** — structured around a **Vertical → Project → Task / Issue** hierarchy with **CanCanCan 3-tier RBAC (`super_admin > admin > member`)**, **Public/Private projects**, **Project Delivery Lifecycle** (`Initiated → In Progress → Completed` with automatic crew release & Owner reopen), **4-column Kanban board**, **real-time Notifications & `@mentions`**, **Project Archive & Restore**, **secure magic-byte-validated Attachments**, and **Issue Management**.

---

## Table of Contents

- [Tech Stack](#tech-stack)
- [Architecture & Flow](#architecture--flow)
- [Database Schema (12 Tables)](#database-schema-12-tables)
- [3-Tier RBAC (CanCanCan) & Project Visibility](#3-tier-rbac-cancancan--project-visibility)
- [Project Delivery Lifecycle & Load-Point Reset](#project-delivery-lifecycle--load-point-reset)
- [Complete REST API Reference (`/api/v1`)](#complete-rest-api-reference-apiv1)
- [Uniform Error Format](#uniform-error-format)
- [Quick Start (Docker Compose)](#quick-start-docker-compose)
- [Seeded Accounts & Environment Variables](#seeded-accounts--environment-variables)
- [Running Tests & Builds](#running-tests--builds)
- [Folder Structure](#folder-structure)
- [Documentation & Git Workflow](#documentation--git-workflow)

---

## Tech Stack

| Layer | Technology | Details |
| :--- | :--- | :--- |
| **Frontend** | React 18, TypeScript 5.6, Vite 6, Tailwind CSS 3.4 | `react-router-dom` v6, `lucide-react`, day/night editorial UI, `Ctrl+K` command palette |
| **Proxy / Web Server** | Nginx 1.27 (`nginx:1.27-alpine`) | Serves SPA on `:3000` (container `:80`) and proxies `/api/*` → `http://backend:8000/api/` |
| **Backend** | Ruby 3.3+, **Rails 8.1.4 (API-only)**, Puma | Thin controllers, modular services, explicit serializers, `rack-cors` |
| **Authorization** | **`cancancan` (`~> 3.6`)** | Single-source `Ability` + `ProjectAccessScope` SQL privacy filter |
| **Database** | PostgreSQL 17 (`postgres:17-alpine`) | 8 sequential ActiveRecord migrations with `CHECK` constraints, indexes & `ON DELETE` rules |
| **Auth** | `bcrypt` + `jwt` (HS256) | `has_secure_password`, live DB user/role/`is_active` lookup on every request |
| **File Storage** | Docker Named Volume (`pm_rails_attachments`) | Mounted at `/app/storage` behind swappable `StorageService`; gitignored |
| **Testing** | RSpec (`rspec-rails` 7.1) | 33 request specs covering RBAC, privacy, lifecycle, archive, Kanban, notifications, attachments, issues |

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
`routes.rb` → `Api::V1::*Controller` (JWT auth, strict JSON validation, CanCanCan `authorize!`) → `app/services/*` (`ProjectAccessScope`, `ProjectLifecycleService`, `TaskBoardService`, `NotificationService`, `AttachmentValidator`, `StorageService`, `IssueService`) → ActiveRecord / PostgreSQL → `app/serializers/*` → JSON response (or uniform `{ "error": { "code", "message", "details?" } }`).

---

## Database Schema (12 Tables)

| Table | Purpose & Key Rules |
| :--- | :--- |
| **`employees`** | Team directory (`name`, `email UNIQUE`, `role`, `vertical`, `capacity_limit 1..50`) |
| **`users`** | Login accounts (`role IN ('super_admin','admin','member')`, `password_digest`, `employee_id UNIQUE SET NULL`, `is_active`) |
| **`projects`** | Initiatives (`owner_id`, `visibility IN ('public','private')`, `delivery_status IN ('initiated','in_progress','completed')`, `completed_at`, `reopen_count`, `reopened_*`, `archived_at`, `archived_by_user_id`, `archive_reason`) |
| **`project_members`** | M:N allocations (`allocation_percent 5..100`, `released_at`, `release_reason` for soft-release alumni history) |
| **`tasks`** | Project work items (`status IN ('todo','in_progress','review','completed')`, `board_position`, `priority IN ('low','medium','high')`, `task_type IN ('standard','enhancement','escalation')`, `completed_at`, `completed_load_points`) |
| **`task_collaborators`** | M:N extra helpers on a task (`UNIQUE (task_id, employee_id)`) |
| **`task_comments`** | Comments on tasks (triggers `@mention` notifications) |
| **`notifications`** | Per-user alerts (`recipient_user_id`, `actor_user_id`, `event_type`, `title`, `message`, `link_path`, `read_at`) |
| **`attachments`** | Project **XOR** task file metadata (`CHECK (project_id IS NOT NULL) <> (task_id IS NOT NULL)`, server-detected `content_type`, `byte_size > 0`, unique UUID `storage_key`, `checksum_sha256`) |
| **`issues`** | Project issues (`task_id` optional same-project FK, `reporter_*`, `assignee_id`, `severity IN ('critical','high','medium','low')`, `status IN ('open','in_progress','resolved','closed')`, `resolved_at`, `closed_at`, `reopen_count`) |
| **`issue_comments`** | Comments on issues (triggers `@mention` notifications) |
| **`activity_logs`** | Audit trail for projects, tasks, issues, allocations, users & attachments |

---

## 3-Tier RBAC (CanCanCan) & Project Visibility

Authorization is centralized in [backend/app/models/ability.rb](backend/app/models/ability.rb) and [backend/app/services/project_access_scope.rb](backend/app/services/project_access_scope.rb).

| Role | Account | Account Management | Workspace & Project Access |
| :--- | :--- | :--- | :--- |
| **`super_admin`** | System account (`admin@avancerpi.local`, *not a person*) | Override roles, passwords & active status of **both `admin` and `member` accounts** | Sees & manages **all** public and private projects, owners, tasks, issues, and files |
| **`admin`** | **CEO** & **Project Managers** | Manage **`member` accounts only** (`403` on `super_admin` / other `admin`s) | Create projects (`public` or `private` + assign Owner); full control on owned projects; read-only on other public projects; **hidden (`404`)** on other people's private projects |
| **`member`** | All 38 employees | Own password only | View public projects + private projects they are added to; create/move tasks, comment, upload files, and raise issues only where assigned/participating |

**Privacy Enforcement:** `ProjectAccessScope.visible_projects(user)` filters **every** listing and detail endpoint — projects, tasks, dashboard KPIs/stats, global search, activity logs, employee profiles, notifications, attachments, and issues. Inaccessible private resources return **`404 NOT_FOUND`** so existence is never leaked.

---

## Project Delivery Lifecycle & Load-Point Reset

- **Clean separation:** `delivery_status` (`initiated → in_progress → completed`) is completely independent from soft-archive (`archived_at` / `archived_by_user_id` / `archive_reason`).
- **Auto-promotion:** Moving any task into `in_progress`, `review`, or `completed` promotes `initiated → in_progress`.
- **Strict auto-completion:** When **all tasks** in a project are `completed` (`total >= 1`, no issue severity gating), the project transitions to **`completed`**, **automatically soft-releases all active `project_members`** (`released_at = NOW()`), immediately freeing their allocation % on `/allocate` and `/team` while keeping them visible as **Released / Past Delivery Team** alumni.
- **Owner / `super_admin` reopen:** Only the **Project Owner** or **`super_admin`** can reopen a completed project — manually via `POST /api/v1/projects/:id/reopen`, by creating an **`enhancement`** or **`escalation`** task, or by reopening a completed task. Alumni can be re-assigned with one click (`POST /api/v1/projects/:id/members/reallocate-alumni`).
- **Individual load-point reset:** Priority weights are `high = 3`, `medium = 2`, `low = 1`. Completing a task immediately removes those points from the assignee's `active_load_points` and returns `load_delta` so the UI displays `"−3 pts freed for <Name> (9 → 6 pts)"`.

---

## Complete REST API Reference (`/api/v1`)

### Health & Root
| Method | Path | Auth | Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | `{ name, version: "2.0.0", docs }` |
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
| `PATCH` | `/api/v1/projects/:id` | Owner / Super Admin | Update name, notes, vertical, visibility, owner, due date |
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
| `GET` | `/api/v1/tasks` | Any | Filters: `q`, `project_id`, `vertical`, `status` (`todo\|in_progress\|review\|completed`), `assignee_id`, `priority`, `sort_by` (`created_at\|priority\|due_date\|board_position`), `order` |
| `POST` | `/api/v1/tasks` | Owner / Member / Super Admin | Supports `task_type` (`standard\|enhancement\|escalation`); `409` if archived |
| `GET` | `/api/v1/tasks/:id` | Visible | Task detail |
| `PATCH` | `/api/v1/tasks/:id` | Owner / Super Admin (full) or Assignee/Collab (`status` only) | Returns `load_delta` & `project_lifecycle` |
| `PATCH` | `/api/v1/tasks/:id/move` | Same as update | `{ status, board_position }` — atomic column reorder (`409` archived, `403` unauthorized) |
| `DELETE` | `/api/v1/tasks/:id` | Owner / Super Admin | `409` if archived |
| `POST` / `DELETE` | `/api/v1/tasks/:task_id/collaborators(/:employee_id)` | Owner / Super Admin | `409` if duplicate or primary owner |
| `GET` / `POST` / `DELETE` | `/api/v1/tasks/:task_id/comments(/:comment_id)` | Participant / Author or Owner | Triggers `@mention` notifications |
| `GET` | `/api/v1/tasks/:task_id/history` | Visible | Task activity logs |

### Attachments (Magic-Byte Validated)
| Method | Path | Auth | Notes |
| :--- | :--- | :--- | :--- |
| `GET` / `POST` | `/api/v1/projects/:project_id/attachments` | Visible / Participant | `multipart/form-data` `file` (PNG/JPEG/GIF/WebP/PDF, max `10 MB`) |
| `GET` / `POST` | `/api/v1/tasks/:task_id/attachments` | Visible / Participant | `multipart/form-data` `file` (magic bytes checked; spoofed files → `422`) |
| `GET` | `/api/v1/attachments/:id/download` | Visible | Optional `?preview=1`; `X-Content-Type-Options: nosniff` |
| `DELETE` | `/api/v1/attachments/:id` | Uploader / Owner / Super Admin | Deletes DB record & stored blob (`409` archived) |

### Issues
| Method | Path | Auth | Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/issues` | Any | Privacy-scoped; filters `project_id`, `task_id`, `severity`, `status`, `assignee_id`, `q` |
| `GET` / `POST` | `/api/v1/projects/:project_id/issues` | Visible / Participant | Optional same-project `task_id`; notifies project crew |
| `GET` / `PATCH` / `DELETE` | `/api/v1/issues/:id` | Visible / Reporter, Assignee or Owner | Full activity history & assignee notifications |
| `POST` | `/api/v1/issues/:id/reopen` | Participant / Reporter | `resolved\|closed → open` (increments `reopen_count`) |
| `POST` | `/api/v1/issues/:id/promote-to-task` | Owner / Super Admin | Creates linked `escalation` task |
| `GET` / `POST` / `DELETE` | `/api/v1/issues/:id/comments(/:comment_id)` | Participant / Author or Owner | Triggers `@mention` notifications |
| `GET` | `/api/v1/issues/:id/history` | Visible | Issue activity logs |

### Employees
| Method | Path | Auth | Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/employees` | Any | Includes active load points, **active-only** allocation `%`, workload status |
| `POST` / `PATCH` / `DELETE` | `/api/v1/employees(/:id)` | Admin / Super Admin | Auto-provisions `member` login (`Welcome@2026`) on create |
| `GET` | `/api/v1/employees/:id/profile` | Any | Privacy-scoped allocations, tasks, efficiency `%` |

---

## Uniform Error Format

```json
{
  "error": {
    "code": "VALIDATION_ERROR | BAD_REQUEST | UNAUTHORIZED | FORBIDDEN | NOT_FOUND | CONFLICT",
    "message": "Human readable error message",
    "details": [{ "field": "file", "message": "invalid file signature" }]
  }
}
```

---

## Quick Start (Docker Compose)

```powershell
Copy-Item .env.example .env      # set strong JWT_SECRET & SECRET_KEY_BASE
docker compose up --build -d     # starts pm-rails-db, pm-rails-backend, pm-rails-frontend
```
- **Web App:** `http://localhost:3000`
- **API via Nginx:** `http://localhost:3000/api/v1`
- **Direct Rails API:** `http://localhost:8000/api/v1`
- **Healthcheck:** `http://localhost:8000/api/v1/health`

*(Remember: `docker compose down` preserves PostgreSQL & attachment volumes; avoid `-v` unless wiping data.)*

---

## Seeded Accounts & Environment Variables

| Role | Email | Default Password |
| :--- | :--- | :--- |
| **Super Admin** *(system account)* | `admin@avancerpi.local` | `Admin@2026` |
| **Admin** *(CEO)* | `akmal.waheed@avancerpi.local` | `Avancer@2026` |
| **Admin** *(PM)* | `sharadhi.vk@avancerpi.local` | `Avancer@2026` |
| **Member** *(38 workers)* | `<first.last>@avancerpi.local` | `Welcome@2026` |

Key environment variables (see [.env.example](.env.example)): `DATABASE_URL`, `TEST_DATABASE_URL`, `CORS_ORIGINS`, `JWT_SECRET`, `JWT_EXPIRE_MINUTES`, `SECRET_KEY_BASE`, `SEED_ON_START`, `STORAGE_ROOT` (`/app/storage`), `MAX_ATTACHMENT_BYTES` (`10485760`).

---

## Running Tests & Builds

```powershell
# Backend RSpec (33 examples) against PostgreSQL 17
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

## Folder Structure

```text
PM-Rails/
├── .github/PULL_REQUEST_TEMPLATE.md
├── docs/
│   ├── ARCHIVE_POLICY.md             # Archive & frozen-task policy
│   ├── GIT_WORKFLOW.md               # Branching & PR conventions
│   └── GIT_EVALUATION_LAB.md         # Hands-on lab: conflict, revert, cherry-pick, rebase, PR review
├── backend/
│   ├── app/
│   │   ├── controllers/api/v1/       # auth, dashboard, projects, tasks, employees, notifications, attachments, issues
│   │   ├── errors/api_errors.rb
│   │   ├── models/                   # ability.rb + 12 ActiveRecord models
│   │   ├── serializers/              # explicit JSON serializers
│   │   └── services/                 # project_access_scope, project_lifecycle, task_board, notification, mention_parser, attachment_validator, storage, issue, ...
│   ├── db/migrate/                   # 8 migrations (20261228000001 .. 20261230000008)
│   ├── db/seeds.rb
│   ├── spec/requests/                # 9 request spec files (33 examples)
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

---

## Documentation & Git Workflow

- **Git Workflow Guide:** [docs/GIT_WORKFLOW.md](docs/GIT_WORKFLOW.md)
- **Hands-On Git Evaluation Lab (conflict, revert, cherry-pick, rebase, PR review):** [docs/GIT_EVALUATION_LAB.md](docs/GIT_EVALUATION_LAB.md)
- **Project Archive Policy:** [docs/ARCHIVE_POLICY.md](docs/ARCHIVE_POLICY.md)
- **Postman Collection:** [postman/](postman/)

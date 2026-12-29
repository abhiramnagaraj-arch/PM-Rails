# avancerPI · Pulse

Internal **Project, Task & Resource Management** workspace built for **AvancerPI Solutions** — structured around a clean **Vertical → Project → Task** hierarchy with day/night editorial UI, JWT role-based access control, workload health tracking, task collaboration/comments/history, and resource allocation.

The backend runs on **Ruby on Rails 8.1 (API-only) + Puma + PostgreSQL 17**, serving a drop-in `/api/v1` REST API behind an unmodified **React 18 + Vite 6 + TypeScript + Tailwind CSS + Nginx** frontend.

---

## Table of Contents

- [Tech Stack](#tech-stack)
- [Architecture & Flow](#architecture--flow)
- [Database Schema (8 Tables)](#database-schema-8-tables)
- [Authentication & RBAC](#authentication--rbac)
- [Complete REST API Reference (`/api/v1`)](#complete-rest-api-reference-apiv1)
- [Uniform Error Format](#uniform-error-format)
- [Business Logic Formulas](#business-logic-formulas)
- [Frontend Pages & Routes](#frontend-pages--routes)
- [Quick Start (Docker Compose)](#quick-start-docker-compose)
- [Seeded Dataset & Login Accounts](#seeded-dataset--login-accounts)
- [Environment Variables](#environment-variables)
- [Running Tests](#running-tests)
- [Folder Structure](#folder-structure)
- [Notes & Related Docs](#notes--related-docs)

---

## Tech Stack

| Layer | Technology | Details |
| :--- | :--- | :--- |
| **Frontend** | React 18, TypeScript 5.6, Vite 6, Tailwind CSS 3.4 | `react-router-dom` v6, `lucide-react` icons, day/night theme, `Ctrl+K` command palette |
| **Web Server / Proxy** | Nginx 1.27 (`nginx:1.27-alpine`) | Serves built SPA on port `3000` (container `:80`) and proxies `/api/*` → `http://backend:8000/api/` |
| **Backend** | Ruby 3.3+, **Rails 8.1.4 (API-only)**, Puma | Thin controllers, service objects, explicit serializers, `rack-cors` |
| **Database** | PostgreSQL 17 (`postgres:17-alpine`) | `pg` gem + ActiveRecord migrations with SQL `CHECK` constraints, indexes, and `ON DELETE` rules |
| **Auth & Security** | `bcrypt` + `jwt` (HS256) | `has_secure_password` (`password_digest`), live DB user & role verification on every request |
| **Testing** | RSpec (`rspec-rails` 7.1) | Request specs covering auth/RBAC, CRUD, allocations, sorting, workload math, and dashboard edge cases |
| **Containerization** | Docker Compose (3 containers) | `pm-rails-db`, `pm-rails-backend`, `pm-rails-frontend` (service names: `db`, `backend`, `frontend`) |

---

## Architecture & Flow

### 3-Container Topology

```mermaid
flowchart LR
    Browser["Browser<br/>http://localhost:3000"] --> Nginx["Nginx (frontend)<br/>pm-rails-frontend :3000 → :80"]
    Nginx -- "Static SPA (/*)" --> Dist["React + Vite Bundle"]
    Nginx -- "Proxy (/api/*)" --> Rails["Rails 8 Puma API (backend)<br/>pm-rails-backend :8000"]
    Rails -- "ActiveRecord (DATABASE_URL)" --> PG["PostgreSQL 17 (db)<br/>pm-rails-db :5432"]
```

- Direct API access is also available at `http://localhost:8000/api/v1` (with CORS controlled by `CORS_ORIGINS`).
- On container startup, `backend/entrypoint.sh` runs:
  1. `mkdir -p /app/tmp/pids /app/log && rm -f /app/tmp/pids/server.pid`
  2. `bundle exec rails db:prepare` (creates DB if missing and applies pending migrations)
  3. `bundle exec rails db:seed` (when `SEED_ON_START=true`, idempotent)
  4. `exec bundle exec puma -C config/puma.rb` (binds `0.0.0.0:8000`)

### Authenticated Request Lifecycle

```mermaid
sequenceDiagram
    participant UI as React Frontend
    participant API as Nginx Proxy
    participant C as Rails Controller
    participant Auth as JwtService / Guards
    participant S as Domain Service
    participant DB as PostgreSQL 17

    UI->>API: POST /api/v1/auth/login { email, password }
    API->>C: Forward to Api::V1::AuthController#login
    C->>DB: Find active user by LOWER(email) & verify bcrypt digest
    DB-->>C: User record
    C->>Auth: JwtService.encode(user) (HS256, exp = JWT_EXPIRE_MINUTES)
    C-->>UI: 200 { access_token, token_type: "bearer", user }

    UI->>API: Protected Request + Authorization: Bearer <token>
    API->>C: Route to Api::V1::*Controller
    C->>Auth: Decode & verify HS256 JWT + exp
    Auth->>DB: User.find_by(id: claims["sub"])
    DB-->>Auth: Live user (check is_active & live DB role)
    alt Missing / expired / inactive
        Auth-->>UI: 401 { error: { code: "UNAUTHORIZED", message } }
    else Insufficient role/ownership
        Auth-->>UI: 403 { error: { code: "FORBIDDEN", message } }
    else Authorized
        C->>S: Invoke Service (Project / Task / Employee / Dashboard)
        S->>DB: Query / Mutate + ActivityLogger.log(...)
        DB-->>S: Records
        S-->>C: Serialized JSON Hash (via app/serializers/*)
        C-->>UI: 200 / 201 / 204 JSON Response
    end
```

### Backend Layering

```text
HTTP Request
  └── config/routes.rb
        └── app/controllers/api/v1/*_controller.rb   # Strict JSON validation, auth guards, HTTP status
              └── app/services/*_service.rb          # Domain rules, SQL queries, activity logging
                    ├── app/models/*.rb              # ActiveRecord associations & validations
                    ├── app/serializers/*.rb         # Stable JSON contract matching frontend/src/types
                    └── app/errors/api_errors.rb     # Typed domain errors → uniform error JSON
```

---

## Database Schema (8 Tables)

```mermaid
erDiagram
    EMPLOYEES ||--o| USERS : "linked account (SET NULL)"
    EMPLOYEES ||--o{ PROJECT_MEMBERS : "allocated to (CASCADE)"
    PROJECTS ||--o{ PROJECT_MEMBERS : "has crew (CASCADE)"
    PROJECTS ||--o{ TASKS : "contains (CASCADE)"
    EMPLOYEES ||--o{ TASKS : "primary assignee (SET NULL)"
    TASKS ||--o{ TASK_COLLABORATORS : "has collaborators (CASCADE)"
    EMPLOYEES ||--o{ TASK_COLLABORATORS : "collaborates on (CASCADE)"
    TASKS ||--o{ TASK_COMMENTS : "has comments (CASCADE)"
    USERS ||--o{ TASK_COMMENTS : "author (SET NULL)"
```

| Table | Key Columns & Constraints | Foreign Key / Delete Behavior |
| :--- | :--- | :--- |
| **`employees`** | `name(120)`, `email(255) UNIQUE` (trimmed/lowercased), `role(120)`, `vertical` (`CHECK` in 5 verticals), `capacity_limit` (`CHECK >= 1`, API validates `1..50`), `created_at` | — |
| **`users`** | `email(255) UNIQUE`, `name(120)`, `password_digest(255)`, `role` (`CHECK` in `admin`/`ceo`/`pm`/`member`), `employee_id UNIQUE`, `is_active`, `created_at` | `employee_id → employees.id` (`ON DELETE SET NULL`) |
| **`projects`** | `name(160)`, `description`, `vertical` (`CHECK`), `status` (`CHECK` in `active`/`archived`), `due_date`, `created_at`, `updated_at` | — |
| **`project_members`** | `project_id`, `employee_id`, `allocation_percent` (`CHECK 5..100`, default `50`), `assigned_at`, `UNIQUE (project_id, employee_id)` | `project_id`, `employee_id` (`ON DELETE CASCADE`) |
| **`tasks`** | `project_id`, `assignee_id`, `title(200)`, `description`, `status` (`CHECK` in `todo`/`in_progress`/`completed`), `priority` (`CHECK` in `low`/`medium`/`high`), `due_date`, `created_at`, `updated_at` | `project_id` (`CASCADE`), `assignee_id` (`SET NULL`) |
| **`task_collaborators`** | `task_id`, `employee_id`, `added_at`, `UNIQUE (task_id, employee_id)` | `task_id`, `employee_id` (`ON DELETE CASCADE`) |
| **`task_comments`** | `task_id`, `author_user_id`, `author_name(120)` (snapshot), `body`, `created_at` | `task_id` (`CASCADE`), `author_user_id` (`SET NULL`) |
| **`activity_logs`** | `event_type(40)`, `entity_type(32)` (`project`/`task`/`employee`/`user`), `entity_id`, `summary(280)`, `created_at` | — |

**Valid Verticals:** `product`, `infrastructure`, `automation`, `cloud_native`, `leadership`  
**Core Verticals (shown in `vertical_stats`):** `product`, `infrastructure`, `automation`, `cloud_native`

---

## Authentication & RBAC

- **JWT Algorithm:** `HS256` using `JWT_SECRET`
- **Expiration:** `JWT_EXPIRE_MINUTES` (default `720` min / 12 hours)
- **Claims:** `{ sub: "<user.id>", email, name, role, employee_id, iat, exp }`
- **Header:** `Authorization: Bearer <access_token>`
- **Live DB Verification:** Every protected request queries `User.find_by(id: claims["sub"])`:
  - Returns **`401`** if the user is missing or `is_active == false` (instant revocation on deactivation).
  - Authorizes against the **live database `role`**, not the token's `role` claim.
- **`can_manage`:** `true` when `role` is `admin`, `ceo`, or `pm`.

### Permissions Matrix

| Action | `admin` | `ceo` / `pm` | `member` |
| :--- | :---: | :---: | :---: |
| Workspace `GET` endpoints (dashboard, projects, tasks, employees, search, activity) | ✅ | ✅ | ✅ |
| Manage Access (`GET/PATCH/POST /api/v1/auth/users*`) | ✅ | ❌ (`403`) | ❌ (`403`) |
| Create / Update / Delete Projects & Allocations | ✅ | ✅ | ❌ (`403`) |
| Create / Update / Delete Employees (auto-provisions `member` login on create) | ✅ | ✅ | ❌ (`403`) |
| Delete Tasks & Manage Collaborators | ✅ | ✅ | ❌ (`403`) |
| Create Task | Any project / assignee | Any project / assignee | **Allocated projects only**, auto-assigned to self (`403` otherwise) |
| Update Task (`PATCH /api/v1/tasks/:id`) | Any field | Any field | **`status` key only** on own or collaborated tasks (`403` otherwise) |
| Post Comment | ✅ | ✅ | ✅ |
| Delete Comment | Any comment | Any comment | **Own comments only** (`403` otherwise) |

---

## Complete REST API Reference (`/api/v1`)

All timestamps are ISO-8601 UTC strings; `due_date` fields are `"YYYY-MM-DD"` or `null`.

### Health & Root

| Method | Path | Auth | Response |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | `200` `{ "name": "avancerPI Pulse API", "version": "2.0.0", "docs": "/docs" }` |
| `GET` | `/api/v1/health` | Public | `200` `{ "status": "ok", "database": "connected" }` (runs `SELECT 1`) |

### Auth & Access Control

| Method | Path | Auth | Request Body / Notes | Response |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/login` | Public | `{ email, password }` (email trimmed & lowercased) | `200` `{ access_token, token_type: "bearer", user }` |
| `GET` | `/api/v1/auth/me` | Any | — | `200` `UserOut` |
| `POST` | `/api/v1/auth/change-password` | Any | `{ current_password, new_password (6..128) }` (`400` if wrong or same) | `200` `{ message }` |
| `GET` | `/api/v1/auth/users` | `admin` | Ordered by `role ASC, name ASC` | `200` `UserOut[]` |
| `PATCH` | `/api/v1/auth/users/:user_id/role` | `admin` | `{ role: "admin"\|"ceo"\|"pm"\|"member" }` (`400` on self-demotion) | `200` `UserOut` |
| `POST` | `/api/v1/auth/users/:user_id/reset-password` | `admin` | `{ new_password (6..128) }` | `200` `{ message }` |
| `PATCH` | `/api/v1/auth/users/:user_id/status` | `admin` | `{ is_active: boolean }` (`400` on self-deactivation) | `200` `UserOut` |

> `UserOut`: `{ id, email, name, role, employee_id, is_active, can_manage, created_at }`

### Dashboard, Activity & Global Search

| Method | Path | Auth | Query Params / Notes | Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/dashboard/summary` | Any | Returns KPIs, 4 core `vertical_stats` (with `lead_name`), `employee_workload` (sorted by `[utilization_percent, active_load_points]` DESC), and `needs_attention` (`high_priority_todo` limit 5, `unassigned_tasks` limit 5, `empty_projects`) | `200` `DashboardSummary` |
| `GET` | `/api/v1/activity` | Any | `limit` (`1..50`, default `12`) | `200` `ActivityLog[]` |
| `GET` | `/api/v1/search` | Any | `q` (max `120`; case-insensitive `ILIKE`; blank returns empty arrays). Limits: projects `5`, tasks `6`, employees `6` | `200` `{ query, projects, tasks, employees }` |

### Projects & Allocations

| Method | Path | Auth | Request Body / Notes | Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/projects` | Any | Optional `?status=&vertical=`. Ordered `created_at DESC, id DESC` | `200` `ProjectOut[]` |
| `POST` | `/api/v1/projects` | Manager | `{ name (2..160), description (max 2000), vertical ("product"), status ("active"), due_date? }` | `201` `ProjectOut` |
| `GET` | `/api/v1/projects/:id` | Any | Includes `tasks` sorted by `priority DESC, created_at DESC, id DESC` | `200` `ProjectDetailOut` |
| `PATCH` | `/api/v1/projects/:id` | Manager | Partial update (`null` clears optional fields) | `200` `ProjectOut` |
| `DELETE` | `/api/v1/projects/:id` | Manager | Cascades tasks, members, collaborators, and comments | `204 No Content` |
| `POST` | `/api/v1/projects/:project_id/members` | Manager | `{ employee_id (>=1), allocation_percent (5..100, default 50) }` (`409` duplicate) | `201` `ProjectMemberChip` |
| `PATCH` | `/api/v1/projects/:project_id/members/:employee_id` | Manager | `{ allocation_percent (5..100) }` | `200` `ProjectMemberChip` |
| `DELETE` | `/api/v1/projects/:project_id/members/:employee_id` | Manager | Removes allocation | `204 No Content` |

> `ProjectOut`: `{ id, name, description, vertical, status, health, due_date, created_at, updated_at, counts: { total, todo, in_progress, completed, completion_rate, overdue }, members: [{ id, name, role, vertical, allocation_percent }] }`

### Tasks, Collaborators, Comments & History

| Method | Path | Auth | Params / Body | Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/tasks` | Any | `q`, `project_id` (`>=1`), `vertical`, `status`, `assignee_id` (int or `"unassigned"`), `priority`, `sort_by` (`created_at`\|`priority`\|`due_date`), `order` (`desc`\|`asc`). Invalid filter/sort → `400` | `200` `TaskOut[]` |
| `POST` | `/api/v1/tasks` | Any (see RBAC) | `{ project_id (>=1), title (2..200), description (max 3000), status ("todo"), priority ("medium"), assignee_id?, due_date? }` | `201` `TaskOut` |
| `GET` | `/api/v1/tasks/:id` | Any | — | `200` `TaskOut` |
| `PATCH` | `/api/v1/tasks/:id` | Any (see RBAC) | Partial update; logs separate `activity_logs` entry for each changed field (`status`, `priority`, `assignee_id`, `due_date`, `title`) | `200` `TaskOut` |
| `DELETE` | `/api/v1/tasks/:id` | Manager | Cascades collaborators and comments | `204 No Content` |
| `POST` | `/api/v1/tasks/:id/collaborators` | Manager | `{ employee_id (>=1) }` (`409` if owner or already collaborating) | `201` `TaskOut` |
| `DELETE` | `/api/v1/tasks/:id/collaborators/:employee_id` | Manager | Removes collaborator & logs activity | `200` `TaskOut` |
| `GET` | `/api/v1/tasks/:id/comments` | Any | Ordered `created_at ASC, id ASC` | `200` `TaskCommentOut[]` |
| `POST` | `/api/v1/tasks/:id/comments` | Any | `{ body (1..2000 trimmed) }` | `201` `TaskCommentOut` |
| `DELETE` | `/api/v1/tasks/:id/comments/:comment_id` | Author or Manager | — | `204 No Content` |
| `GET` | `/api/v1/tasks/:id/history` | Any | `limit` (`1..200`, default `50`) | `200` `ActivityLog[]` |

**SQL Sorting Guarantees:**
- `priority` uses an explicit SQL `CASE` (`high=3`, `medium=2`, `low=1`), tie-broken by `created_at DESC, id DESC` (never alphabetical).
- `due_date` keeps `NULL` dates **always last**, regardless of `asc` or `desc`.

### Employees

| Method | Path | Auth | Request Body / Notes | Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/employees` | Any | Includes workload, allocation %, project count & status | `200` `EmployeeOut[]` |
| `POST` | `/api/v1/employees` | Manager | `{ name (2..120), email, role (2..120), vertical ("product"), capacity_limit (1..50, default 8) }`. Auto-provisions `member` user login (`Welcome@2026`); `409` on duplicate email | `201` `EmployeeOut` |
| `GET` | `/api/v1/employees/:id/profile` | Any | Returns `{ employee, allocations, tasks, efficiency_percent, high_active_count, medium_active_count, low_active_count }` | `200` `EmployeeProfile` |
| `PATCH` | `/api/v1/employees/:id` | Manager | Partial update (`409` on duplicate email) | `200` `EmployeeOut` |
| `DELETE` | `/api/v1/employees/:id` | Manager | Unassigns tasks (`SET NULL`) and cascades memberships/collaborations | `204 No Content` |

---

## Uniform Error Format

Every error response uses this JSON envelope (consumed directly by `frontend/src/api/client.ts`):

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "title: must be at least 2 characters",
    "details": [{ "field": "title", "message": "must be at least 2 characters" }]
  }
}
```

| HTTP Status | `error.code` | When Returned |
| :--- | :--- | :--- |
| `400 Bad Request` | `BAD_REQUEST` | Invalid task filter/sort param, wrong current password, same new password, self-demotion, self-deactivation |
| `401 Unauthorized` | `UNAUTHORIZED` | Missing/malformed/tampered/expired JWT, bad credentials, inactive or deleted user |
| `403 Forbidden` | `FORBIDDEN` | Insufficient role or member ownership rule failed |
| `404 Not Found` | `NOT_FOUND` | Missing record or unknown route |
| `409 Conflict` | `CONFLICT` | Duplicate employee email, duplicate project allocation, collaborator already on task or already primary owner |
| `422 Unprocessable Content` | `VALIDATION_ERROR` | Schema/type/length/regex/enum/range validation error (includes `details` array) |

---

## Business Logic Formulas

- **Priority Weights:** `high = 3`, `medium = 2`, `low = 1`
- **`active_load_points`:** Sum of weights for non-completed (`status != 'completed'`) assigned tasks
- **`utilization_percent`:** `capacity_limit > 0 ? round(active_load_points / capacity_limit * 100) : 0`
- **`workload_status`:**
  - `> 100%` → `"overloaded"`
  - `60% – 100%` → `"balanced"`
  - `< 60%` → `"available"`
- **`efficiency_percent`:** `total_tasks > 0 ? round(completed_tasks / total_tasks * 100) : 0`
- **Project `completion_rate`:** `total > 0 ? round(completed / total * 100) : 0`
- **Project `overdue`:** Count of tasks where `status != 'completed'` and `due_date < Date.today`
- **Project `health`:**
  - `total == 0` → `"empty"`
  - `status == 'active' && (overdue > 0 || member_count == 0)` → `"at_risk"`
  - otherwise → `"on_track"`

---

## Frontend Pages & Routes

| Route | Page | Description |
| :--- | :--- | :--- |
| `/` | **Overview** | KPIs, vertical progress cards, active workload, needs attention, recent activity |
| `/projects` | **Projects** | All projects filtered by vertical/status with task counts and CSV export |
| `/projects/:id` | **Project Detail** | Overview strip + `Board`, `List`, and `Team (N)` allocation tabs + quick-add |
| `/projects/:projectId/tasks/:id` | **Task Overview** | Metadata, primary owner + collaborators, comments, and task change history (`/tasks/:id` alias supported) |
| `/board` (`/tasks`) | **All Tasks** | Cross-project task views (`By project`, `Board`, `List`), filters, search, priority/due-date sorting, bulk actions, CSV export |
| `/allocate` | **Resource Planner** | Drag crew onto projects (`25% / 50% / 75% / 100%`), bandwidth bars, CSV export |
| `/team` | **Team** | 2×2 vertical grid, member picker, drag between verticals, **Member Drawer** profile |
| *(Profile menu)* | **Manage Access** | Admin-only modal to list all 41 accounts, change roles, reset passwords, deactivate/reactivate |

---

## Quick Start (Docker Compose)

1. **Ensure `.env` exists** (copy from `.env.example` if needed):
   ```powershell
   Copy-Item .env.example .env
   ```
   Set a strong `JWT_SECRET` (and `POSTGRES_PASSWORD` for non-dev environments).

2. **Build and start all 3 containers:**
   ```powershell
   docker compose up --build -d
   ```
   On first boot, `pm-rails-backend` runs `db:prepare` and idempotent `db:seed` automatically.

3. **Open:**
   - **Web App:** `http://localhost:3000`
   - **API via Nginx:** `http://localhost:3000/api/v1`
   - **Direct Rails API:** `http://localhost:8000/api/v1`
   - **Healthcheck:** `http://localhost:8000/api/v1/health`

### Useful Docker Commands

```powershell
docker compose ps                 # check container health & ports
docker compose logs -f backend    # tail Rails Puma logs
docker compose down               # stop containers (keeps PostgreSQL volume)
docker compose down -v            # stop and wipe database volume
```

> **Note:** In `docker-compose.yml`, container names are set to `pm-rails-db`, `pm-rails-backend`, and `pm-rails-frontend` (with Compose service names `db`, `backend`, `frontend`) so this stack can run side-by-side without conflicting with a separate `cadence-*` stack.

---

## Seeded Dataset & Login Accounts

Running `db/seeds.rb` is **idempotent**: it skips core seeding if employees already exist and always backfills missing `project_members`, starter `activity_logs`, and `users`.

- **40 Employees:** Leadership (`3`), Product (`9`), Infrastructure (`10`), Automation (`9`), Cloud Native (`9`)
- **10 Projects:** `Veloce — Migration Engine`, `Praxis — Intent Deploy`, `Allocent — Workforce OS`, `Nutanix HCI Refresh`, `Multi-Site DR Failover`, `Terraform Module Hub`, `Ansible Patch Pipeline`, `NKP Platform Rollout`, `Observability Mesh`, and `Q1 Security Audit` *(empty — 0 tasks)*
- **37 Tasks** across `todo`, `in_progress`, `completed`, priorities, due dates, and 2 unassigned items (`Girish Kumar` starts overloaded at `9/7` load points)
- **37 Project Allocations** (`50%` derived from task assignees + `Sharadhi VK` at `25%` on the first 4 projects)
- **5 Starter Activity Logs**
- **41 Login Accounts:**

| Role | Email | Default Password |
| :--- | :--- | :--- |
| **Admin** | `admin@avancerpi.local` | `Admin@2026` |
| **CEO** | `akmal.waheed@avancerpi.local` | `Avancer@2026` |
| **PM** | `sharadhi.vk@avancerpi.local` | `Avancer@2026` |
| **Member** (38 employees) | `<first.last>@avancerpi.local` | `Welcome@2026` |

> Change default passwords before deploying to a shared or production network.

---

## Environment Variables

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `POSTGRES_USER` | `cadence` | PostgreSQL username |
| `POSTGRES_PASSWORD` | `cadence_dev` | PostgreSQL password |
| `POSTGRES_DB` | `cadence` | PostgreSQL database name |
| `DB_PORT` | `5432` | Host port mapped to PostgreSQL |
| `DATABASE_URL` | `postgresql://cadence:cadence_dev@db:5432/cadence` | ActiveRecord connection URL (Compose builds this automatically) |
| `BACKEND_PORT` | `8000` | Host port mapped to Rails Puma |
| `FRONTEND_PORT` | `3000` | Host port mapped to Nginx |
| `CORS_ORIGINS` | `http://localhost:3000,http://localhost:5173` | Comma-separated allowed CORS origins (`credentials: true`) |
| `JWT_SECRET` | *(dev fallback)* | HS256 signing secret — replace with a strong random secret in production |
| `JWT_EXPIRE_MINUTES` | `720` | JWT lifetime in minutes (default 12 hours) |
| `SECRET_KEY_BASE` | *(dev fallback)* | Rails `secret_key_base` |
| `SEED_ON_START` | `true` | Runs `bundle exec rails db:seed` on container startup when `true` |
| `RAILS_ENV` | `production` | Rails environment inside Docker |

---

## Running Tests

### Backend (RSpec on PostgreSQL 17)

If running via Docker without a local Ruby installation:

```powershell
docker network create pm-rails-test-net
docker run -d --name pm-rails-test-db --network pm-rails-test-net `
  -e POSTGRES_USER=cadence -e POSTGRES_PASSWORD=cadence_dev -e POSTGRES_DB=cadence_test `
  postgres:17-alpine
docker run --rm --network pm-rails-test-net `
  -e RAILS_ENV=test `
  -e TEST_DATABASE_URL=postgresql://cadence:cadence_dev@pm-rails-test-db:5432/cadence_test `
  --entrypoint bash pm-rails-backend `
  -c "bundle exec rails db:prepare && bundle exec rspec"
docker rm -f pm-rails-test-db
docker network rm pm-rails-test-net
```

Covers: `401` unauthenticated/tampered/expired/revoked tokens, live DB role checks, `403` member restrictions (task creation, status-only update, own-comment delete), admin-only user management (with self-demotion/self-deactivation guards), employee/project/task CRUD, duplicate `409` conflicts, cascade vs `SET NULL` deletes, SQL `CASE` priority sorting, `NULLS LAST` due-date sorting, workload/efficiency math, dashboard empty-project edge case, and global search.

### Frontend Type-Check & Build

```powershell
cd frontend
npm run build   # runs: tsc --noEmit && vite build
```

---

## Folder Structure

```text
PM-Rails/
├── backend/                          # Ruby on Rails 8.1 API-only backend
│   ├── app/
│   │   ├── controllers/
│   │   │   ├── application_controller.rb   # Uniform error handling, JWT guards, strict JSON validators
│   │   │   ├── root_controller.rb          # GET /
│   │   │   └── api/v1/                     # health, auth, dashboard, projects, tasks, employees
│   │   ├── errors/api_errors.rb            # Typed API exceptions (400/401/403/404/409/422)
│   │   ├── models/                         # 8 ActiveRecord models & associations
│   │   ├── serializers/                    # Explicit JSON serializers matching frontend types
│   │   └── services/                       # jwt, activity_logger, employee, project, task, dashboard
│   ├── config/
│   │   ├── initializers/cors.rb            # rack-cors configured via CORS_ORIGINS
│   │   ├── environments/production.rb      # Plain HTTP behind Nginx, stdout logging, hosts cleared
│   │   ├── database.yml                    # PostgreSQL DATABASE_URL config
│   │   ├── puma.rb                         # Binds 0.0.0.0:8000
│   │   └── routes.rb                       # / and /api/v1/* routes + JSON 404 catch-all
│   ├── db/
│   │   ├── migrate/20261228000001_create_pulse_schema.rb
│   │   └── seeds.rb                        # Idempotent dataset (40/10/37/37/5/41)
│   ├── spec/requests/                      # RSpec suite (23 examples)
│   ├── Gemfile
│   ├── Dockerfile
│   └── entrypoint.sh
├── frontend/                         # Unmodified React 18 + Vite 6 + TypeScript + Tailwind SPA
│   ├── src/
│   │   ├── api/client.ts                   # Typed fetch wrapper, JWT header, 401 handler
│   │   ├── components/                     # Modals, drawers, TaskViews, Badges, CommandPalette
│   │   ├── context/                        # AuthContext, ThemeContext, ToastContext
│   │   ├── pages/                          # Overview, Projects, ProjectDetail, TaskDetail, AllTasks, Allocate, Team, Login
│   │   ├── types/index.ts                  # TypeScript interfaces matching API JSON contract
│   │   └── utils/                          # Formatting, vertical/status metadata, CSV export
│   ├── Dockerfile
│   └── nginx.conf                          # Serves SPA & proxies /api/* → http://backend:8000/api/
├── postman/                          # Postman API collection
├── docker-compose.yml                # 3-container topology (pm-rails-db, pm-rails-backend, pm-rails-frontend)
├── .env.example
└── README.md
```

---

## Notes & Related Docs

- **Postman collection:** available under [postman/](postman/).
- **Assignment brief:** [product_development_assignment.pdf](product_development_assignment.pdf).
- **Ubuntu VM deployment:** set `CORS_ORIGINS=http://<VM_IP>:3000,http://localhost:3000`, strong `JWT_SECRET`, `SECRET_KEY_BASE`, & `POSTGRES_PASSWORD` in `.env`, run `docker compose up --build -d`, and expose port `3000` (keep `5432` firewalled).

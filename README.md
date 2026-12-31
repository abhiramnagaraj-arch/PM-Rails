# avancerPI · Pulse

Visual, role-based **Project, Task, Issue & Resource Management** workspace for **AvancerPI Solutions** — built with **React 18**, **Ruby on Rails 8.1.4 (API-only)**, **PostgreSQL 17**, **CanCanCan**, and **Docker Compose**.

> **Team Walkthrough:** Scroll through the 5 diagrams below for the full app flow in 30 seconds, then open [docs/GIT_WORKFLOW.md](docs/GIT_WORKFLOW.md) for the visual Git branch & PR history.

---

## 1. System Architecture

```mermaid
flowchart LR
    User["Browser"] --> Nginx["Nginx SPA + Proxy :3000"]
    Nginx --> UI["React 18 + Vite + Tailwind"]
    Nginx --> API["Rails 8 Puma API :8000"]
    API --> DB[("PostgreSQL 17 :5432")]
    API --> Vol[("Docker Volume /app/storage")]
```

- **Frontend** serves the SPA on `:3000` and proxies `/api/*` directly to `backend:8000`.
- **Backend** handles JWT auth (`HS256`), CanCanCan RBAC, services, and uniform `{ "error": { "code", "message" } }` JSON.
- **Storage** persists uploaded images/PDFs in Docker volume `pm_rails_attachments` (never committed to Git).

---

## 2. How Roles & Project Privacy Work

```mermaid
flowchart TD
    SA["super_admin (System Account)"] --> AllProj["All Public & Private Projects"]
    SA --> ManageAll["Manage Admin & Member Accounts"]

    Admin["admin (CEO / PM)"] --> OwnProj["Owned Projects: Full Control"]
    Admin --> PubRead["Other Public Projects: View Only"]
    Admin --> PrivHide["Other Private Projects: 404 Hidden"]
    Admin --> ManageMem["Manage Member Accounts Only"]

    Mem["member (Employees)"] --> MemProj["Assigned Active Projects: Collaborate"]
    Mem --> MemPub["Other Public Projects: View Only"]
    Mem --> MemPriv["Other Private Projects: 404 Hidden"]
```

- **Strict isolation:** `ProjectAccessScope` filters projects, tasks, issues, search, dashboard KPIs, activity logs, notifications, and file downloads — inaccessible private records always return **`404 NOT_FOUND`**.
- **Live auth:** Every request checks PostgreSQL for live `role` and `is_active` (deactivating a user triggers instant **`401`** revocation).

---

## 3. Project Lifecycle & Resource Auto-Release

```mermaid
stateDiagram-v2
    [*] --> Initiated
    Initiated --> InProgress : Any task starts or completes
    InProgress --> Completed : ALL tasks completed
    Completed --> InProgress : Owner or super_admin reopens
    InProgress --> Archived : Owner archives (tasks frozen)
    Completed --> Archived : Owner archives
    Archived --> InProgress : Restore (keeps delivery status)
```

- **Auto-complete + auto-release:** When every task in a project is `completed`, the project marks itself **`Completed`** and soft-releases all active members — immediately freeing their allocation `%` while preserving them as **Past Delivery Team** alumni.
- **Load-point reset:** Completing a task (`high = 3`, `medium = 2`, `low = 1`) immediately subtracts those points from the assignee's active workload.
- **Reopen anytime:** Only the **Project Owner** or **`super_admin`** can reopen a completed project (manually, by adding an `enhancement`/`escalation` task, or by reopening a task) and re-allocate alumni in 1 click. See [docs/ARCHIVE_POLICY.md](docs/ARCHIVE_POLICY.md).

---

## 4. Feature Flow — Kanban, Issues, Attachments & Notifications

```mermaid
flowchart LR
    P["Project (Public or Private)"] --> K["4-Column Kanban"]
    K --> K1["Todo -> In Progress -> Review -> Completed"]

    P --> I["Issues (Active Project Team Only)"]
    I --> I1["Open -> In Progress -> Resolved / Closed -> Reopen"]
    I1 --> E["1-Click Promote to Escalation Task"]

    P --> A["Attachments (Project or Task)"]
    A --> A1["Magic-Byte Check | PNG/JPEG/GIF/WebP/PDF | Max 10 MB"]

    K1 --> N["Notifications & @mentions"]
    I1 --> N
    P --> N
    N --> Bell["Bell UI (Polls 30s | No Self-Alerts | Private-Safe)"]
```

| Feature | Key Behavior |
| :--- | :--- |
| **4-Column Kanban** | Drag cards across `todo`, `in_progress`, `review`, `completed` with persisted `board_position`. |
| **Issues** | Bound strictly to the project's **Owner + active members** (dropdowns & backend `403`/`422`). Severity (`critical`–`low`) does **not** block project completion. |
| **Attachments** | Sniffs binary file headers (rejects spoofed files with `422`), stores UUID keys in `/app/storage`, enforces `nosniff`, and deletes orphan blobs on DB error. |
| **Notifications** | Fires on task assign/status, project complete/reopen, issue create/assign/status/severity/reopen/promote/comment, and `@mentions`. Skips the actor (so `admin` won't self-notify) and filters private projects. |

---

## 5. Data Model Overview (12 Tables)

```mermaid
erDiagram
    EMPLOYEES ||--o| USERS : "linked login"
    EMPLOYEES ||--o{ PROJECT_MEMBERS : "allocated to"
    PROJECTS ||--o{ PROJECT_MEMBERS : "active or released"
    PROJECTS ||--o{ TASKS : "contains"
    PROJECTS ||--o{ ISSUES : "tracks"
    TASKS ||--o{ ISSUES : "optional link"
    TASKS ||--o{ TASK_COLLABORATORS : "helpers"
    TASKS ||--o{ TASK_COMMENTS : "comments"
    ISSUES ||--o{ ISSUE_COMMENTS : "comments"
    PROJECTS ||--o{ ATTACHMENTS : "project files"
    TASKS ||--o{ ATTACHMENTS : "task files"
    USERS ||--o{ NOTIFICATIONS : "receives"
```

*(Plus `activity_logs` for the workspace, task, issue, attachment, and account audit trail.)*

---

## Quick Start (Docker Compose)

```powershell
Copy-Item .env.example .env      # set strong JWT_SECRET & SECRET_KEY_BASE
docker compose up --build -d     # starts pm-rails-db, pm-rails-backend, pm-rails-frontend
```

| Service | URL |
| :--- | :--- |
| **Web App** | `http://localhost:3000` |
| **API (via Nginx)** | `http://localhost:3000/api/v1` |
| **Direct Rails API** | `http://localhost:8000/api/v1` |
| **Healthcheck** | `http://localhost:8000/api/v1/health` |

### Default Seeded Logins
| Role | Email | Password |
| :--- | :--- | :--- |
| **Super Admin** *(system account)* | `admin@avancerpi.local` | `Admin@2026` |
| **Admin** *(CEO)* | `akmal.waheed@avancerpi.local` | `Avancer@2026` |
| **Admin** *(PM)* | `sharadhi.vk@avancerpi.local` | `Avancer@2026` |
| **Member** *(38 employees)* | `<first.last>@avancerpi.local` | `Welcome@2026` |

---

## API Groups (`/api/v1`)

| Group | Endpoints |
| :--- | :--- |
| **Root & Health** | `GET /` (`version: "3.0.0"`), `GET /api/v1/health` |
| **Auth & RBAC** | `POST /auth/login`, `GET /auth/me`, `POST /auth/change-password`, `GET /auth/users`, `PATCH /auth/users/:id/role`, `POST /auth/users/:id/reset-password`, `PATCH /auth/users/:id/status` |
| **Workspace** | `GET /dashboard/summary`, `GET /activity?limit=12`, `GET /search?q=`, `GET/PATCH/POST /notifications*` |
| **Projects** | `GET/POST /projects`, `GET/PATCH/DELETE /projects/:id`, `POST /reopen`, `POST /archive`, `POST /restore`, `POST/PATCH/DELETE /members*`, `POST /members/reallocate-alumni` |
| **Tasks & Kanban** | `GET/POST /tasks`, `GET/PATCH/DELETE /tasks/:id`, `PATCH /tasks/:id/move`, `/collaborators`, `/comments`, `/history` |
| **Issues** | `GET /issues`, `GET/POST /projects/:id/issues`, `GET/PATCH/DELETE /issues/:id`, `POST /reopen`, `POST /promote-to-task`, `/comments`, `/history` |
| **Attachments** | `GET/POST /projects/:id/attachments`, `GET/POST /tasks/:id/attachments`, `GET /attachments/:id/download`, `DELETE /attachments/:id` |
| **Employees** | `GET/POST /employees`, `PATCH/DELETE /employees/:id`, `GET /employees/:id/profile` |

*(Full request collection in [postman/](postman/).)*

---

## Running Tests

```powershell
# Backend RSpec — 10 spec files, 35 examples, 0 failures
docker run --rm --network pm-rails_default `
  -e RAILS_ENV=test `
  -e TEST_DATABASE_URL=postgresql://cadence:cadence_dev@db:5432/cadence_test `
  --entrypoint bash pm-rails-backend `
  -c "bundle exec rails db:prepare && bundle exec rspec"
```

---

## Project Layout & Docs

```text
PM-Rails/
├── backend/          # Rails 8.1.4 API, CanCanCan, 12 models, services, serializers, 10 RSpec files
├── frontend/         # React 18 + TypeScript + Vite 6 + Tailwind CSS + Nginx
├── docs/
│   ├── GIT_WORKFLOW.md     # Visual Git Flow & real PR/rebase/cherry-pick/revert walkthrough
│   └── ARCHIVE_POLICY.md   # Archive & frozen-task policy
├── postman/          # API test collection
└── docker-compose.yml
```

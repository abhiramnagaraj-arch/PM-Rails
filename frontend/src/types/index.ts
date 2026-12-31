export type ProjectStatus = 'active' | 'archived';
export type ProjectDeliveryStatus = 'initiated' | 'in_progress' | 'completed';
export type ProjectVisibility = 'public' | 'private';
export type ProjectHealth = 'on_track' | 'at_risk' | 'empty';
export type UserRole = 'super_admin' | 'admin' | 'member';
export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'completed';
export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskType = 'standard' | 'enhancement' | 'escalation';
export type WorkloadHealth = 'available' | 'balanced' | 'overloaded';
export type Vertical = 'product' | 'infrastructure' | 'automation' | 'cloud_native' | 'leadership';

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  employee_id: number | null;
  employee_role?: string | null;
  is_active: boolean;
  is_super_admin?: boolean;
  is_admin?: boolean;
  can_manage: boolean;
  created_at: string;
}

export interface Employee {
  id: number;
  name: string;
  email: string;
  role: string;
  vertical: Vertical;
  capacity_limit: number;
  created_at: string;
  active_task_count: number;
  completed_task_count: number;
  active_load_points: number;
  project_count: number;
  allocated_percent: number;
  workload_status: WorkloadHealth;
}

export interface EmployeeProjectAllocation {
  project_id: number;
  project_name: string;
  vertical: Vertical;
  status: ProjectStatus;
  allocation_percent: number;
}

export interface EmployeeProfile {
  employee: Employee;
  allocations: EmployeeProjectAllocation[];
  tasks: Task[];
  efficiency_percent: number;
  high_active_count: number;
  medium_active_count: number;
  low_active_count: number;
}

export interface ProjectCounts {
  total: number;
  todo: number;
  in_progress: number;
  review?: number;
  completed: number;
  completion_rate: number;
  overdue: number;
}

export interface ProjectMemberChip {
  id: number;
  name: string;
  role: string;
  vertical: Vertical;
  allocation_percent: number;
}

export interface ReleasedMemberChip extends ProjectMemberChip {
  released_at: string | null;
  release_reason: string | null;
}

export interface LoadDelta {
  employee_id: number;
  employee_name: string;
  released_points: number;
  restored_points: number;
  before_points: number;
  after_points: number;
  new_utilization_percent: number;
}

export interface ProjectLifecycleResult {
  delivery_status: ProjectDeliveryStatus;
  transition: 'in_progress' | 'completed' | null;
  released_count: number;
  freed_percent: number;
}

export interface Project {
  id: number;
  name: string;
  description: string | null;
  vertical: Vertical;
  status: ProjectStatus;
  delivery_status: ProjectDeliveryStatus;
  visibility: ProjectVisibility;
  is_archived?: boolean;
  archived_at?: string | null;
  archived_by_user_id?: number | null;
  archived_by_name?: string | null;
  archive_reason?: string | null;
  owner_id: number | null;
  owner_name: string | null;
  owner_role: string | null;
  can_manage_project?: boolean;
  can_participate?: boolean;
  can_reopen_project?: boolean;
  can_archive_project?: boolean;
  completed_at?: string | null;
  reopen_count?: number;
  reopened_at?: string | null;
  reopened_reason?: string | null;
  health: ProjectHealth;
  due_date: string | null;
  created_at: string;
  updated_at: string;
  counts: ProjectCounts;
  members: ProjectMemberChip[];
  released_members?: ReleasedMemberChip[];
}

export interface ActivityLog {
  id: number;
  event_type: string;
  entity_type: string;
  entity_id: number | null;
  summary: string;
  created_at: string;
}

export interface TaskCollaboratorChip {
  id: number;
  name: string;
  role: string;
  vertical: Vertical;
}

export interface TaskComment {
  id: number;
  task_id: number;
  author_user_id: number | null;
  author_name: string;
  body: string;
  created_at: string;
}

export interface Task {
  id: number;
  project_id: number;
  project_name: string;
  project_vertical: Vertical;
  assignee_id: number | null;
  assignee_name: string | null;
  assignee_role: string | null;
  assignee_vertical: Vertical | null;
  collaborators: TaskCollaboratorChip[];
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  task_type: TaskType;
  board_position?: number;
  completed_at?: string | null;
  completed_load_points?: number | null;
  due_date: string | null;
  created_at: string;
  updated_at: string;
  load_delta?: LoadDelta | null;
  project_lifecycle?: ProjectLifecycleResult;
}

export interface ProjectDetail extends Project {
  tasks: Task[];
}

export interface DashboardKPIs {
  total_projects: number;
  active_projects: number;
  total_employees: number;
  total_tasks: number;
  completed_tasks: number;
  pending_tasks: number;
  in_progress_tasks: number;
  unassigned_tasks: number;
  completion_rate: number;
}

export interface VerticalStat {
  vertical: Vertical;
  member_count: number;
  project_count: number;
  todo_count: number;
  in_progress_count: number;
  completed_count: number;
  total_count: number;
  completion_rate: number;
  lead_name: string | null;
}

export interface EmployeeWorkload {
  employee_id: number;
  name: string;
  role: string;
  vertical: Vertical;
  capacity_limit: number;
  todo_count: number;
  in_progress_count: number;
  completed_count: number;
  total_count: number;
  active_load_points: number;
  utilization_percent: number;
  health_status: WorkloadHealth;
}

export interface EmptyProjectItem {
  id: number;
  name: string;
  vertical: Vertical;
  status: ProjectStatus;
}

export interface DashboardSummary {
  kpis: DashboardKPIs;
  vertical_stats: VerticalStat[];
  employee_workload: EmployeeWorkload[];
  needs_attention: {
    high_priority_todo: Task[];
    unassigned_tasks: Task[];
    empty_projects: EmptyProjectItem[];
  };
}

export interface SearchResultItem {
  id: number;
  label: string;
  subtitle: string;
  type: 'project' | 'task' | 'employee';
  project_id: number | null;
  status: string | null;
  priority: string | null;
  vertical: Vertical | null;
}

export interface GlobalSearchResponse {
  query: string;
  projects: SearchResultItem[];
  tasks: SearchResultItem[];
  employees: SearchResultItem[];
}

export interface AppNotification {
  id: number;
  event_type: string;
  entity_type: string;
  entity_id: number | null;
  title: string;
  message: string;
  link_path: string | null;
  actor_name: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface NotificationsResponse {
  unread_count: number;
  notifications: AppNotification[];
}

export interface AttachmentItem {
  id: number;
  project_id: number | null;
  task_id: number | null;
  original_filename: string;
  content_type: string;
  byte_size: number;
  is_image: boolean;
  uploaded_by_user_id: number | null;
  uploader_name: string;
  download_url: string;
  preview_url: string | null;
  created_at: string;
}

export type IssueSeverity = 'critical' | 'high' | 'medium' | 'low';
export type IssueStatus = 'open' | 'in_progress' | 'resolved' | 'closed';

export interface Issue {
  id: number;
  project_id: number;
  project_name: string;
  project_vertical: Vertical;
  project_visibility?: ProjectVisibility;
  is_archived?: boolean;
  task_id: number | null;
  task_title: string | null;
  reporter_user_id: number | null;
  reporter_name: string;
  assignee_id: number | null;
  assignee_name: string | null;
  title: string;
  description: string | null;
  severity: IssueSeverity;
  status: IssueStatus;
  reopen_count: number;
  resolved_at: string | null;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
  can_manage_project?: boolean;
  can_participate?: boolean;
  can_edit?: boolean;
  can_reopen?: boolean;
  can_comment?: boolean;
  can_promote?: boolean;
  can_delete?: boolean;
}

export interface IssueComment {
  id: number;
  issue_id: number;
  author_user_id: number | null;
  author_name: string;
  body: string;
  created_at: string;
}

export interface TaskQueryParams {
  q?: string;
  project_id?: number;
  vertical?: string;
  status?: string;
  assignee_id?: string;
  priority?: string;
  sort_by?: 'created_at' | 'priority' | 'due_date';
  order?: 'asc' | 'desc';
}

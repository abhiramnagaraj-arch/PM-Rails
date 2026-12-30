import type {
  ActivityLog,
  AppNotification,
  AttachmentItem,
  AuthUser,
  DashboardSummary,
  Employee,
  EmployeeProfile,
  GlobalSearchResponse,
  Issue,
  IssueComment,
  IssueSeverity,
  IssueStatus,
  NotificationsResponse,
  Project,
  ProjectDetail,
  ProjectMemberChip,
  ProjectStatus,
  ProjectVisibility,
  Task,
  TaskComment,
  TaskPriority,
  TaskQueryParams,
  TaskStatus,
  TaskType,
  UserRole,
  Vertical,
} from '../types';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';
export const TOKEN_STORAGE_KEY = 'avancerpi-jwt-token';

let onUnauthorizedHandler: (() => void) | null = null;
export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorizedHandler = fn;
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
    ...options,
  });

  if (response.status === 204) return undefined as T;

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // non-json
  }

  if (!response.ok) {
    const errObj = (data as { error?: { message?: string; code?: string } } | null)?.error;
    if (response.status === 401 && path !== '/auth/login') {
      onUnauthorizedHandler?.();
    }
    throw new ApiError(
      errObj?.message || `Request failed (${response.status})`,
      response.status,
      errObj?.code,
    );
  }

  return data as T;
}

function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      qs.set(key, String(value));
    }
  });
  const encoded = qs.toString();
  return encoded ? `?${encoded}` : '';
}

export const api = {
  auth: {
    login: (email: string, password: string) =>
      request<{ access_token: string; token_type: string; user: AuthUser }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }),
    me: () => request<AuthUser>('/auth/me'),
    changePassword: (current_password: string, new_password: string) =>
      request<{ message: string }>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ current_password, new_password }),
      }),
    listUsers: () => request<AuthUser[]>('/auth/users'),
    updateRole: (userId: number, role: UserRole) =>
      request<AuthUser>(`/auth/users/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      }),
    resetPassword: (userId: number, new_password: string) =>
      request<{ message: string }>(`/auth/users/${userId}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ new_password }),
      }),
    updateStatus: (userId: number, is_active: boolean) =>
      request<AuthUser>(`/auth/users/${userId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active }),
      }),
  },
  dashboard: {
    getSummary: () => request<DashboardSummary>('/dashboard/summary'),
  },
  activity: {
    list: (limit = 10) => request<ActivityLog[]>(`/activity${buildQuery({ limit })}`),
  },
  notifications: {
    list: (unread = false, limit = 30) =>
      request<NotificationsResponse>(`/notifications${buildQuery({ unread: unread ? 'true' : undefined, limit })}`),
    unreadCount: () => request<{ unread_count: number }>('/notifications/unread-count'),
    markRead: (id: number) =>
      request<AppNotification>(`/notifications/${id}/read`, { method: 'PATCH' }),
    markAllRead: () =>
      request<{ marked_read: number; unread_count: number }>('/notifications/read-all', { method: 'POST' }),
  },
  search: (q: string) => request<GlobalSearchResponse>(`/search${buildQuery({ q })}`),
  attachments: {
    listForProject: (projectId: number) =>
      request<AttachmentItem[]>(`/projects/${projectId}/attachments`),
    uploadToProject: async (projectId: number, file: File): Promise<AttachmentItem> => {
      const token = localStorage.getItem(TOKEN_STORAGE_KEY);
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`${API_BASE}/projects/${projectId}/attachments`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const errObj = (data as { error?: { message?: string; code?: string } } | null)?.error;
        throw new ApiError(errObj?.message || `Upload failed (${res.status})`, res.status, errObj?.code);
      }
      return data as AttachmentItem;
    },
    listForTask: (taskId: number) =>
      request<AttachmentItem[]>(`/tasks/${taskId}/attachments`),
    uploadToTask: async (taskId: number, file: File): Promise<AttachmentItem> => {
      const token = localStorage.getItem(TOKEN_STORAGE_KEY);
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`${API_BASE}/tasks/${taskId}/attachments`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const errObj = (data as { error?: { message?: string; code?: string } } | null)?.error;
        throw new ApiError(errObj?.message || `Upload failed (${res.status})`, res.status, errObj?.code);
      }
      return data as AttachmentItem;
    },
    fetchBlob: async (id: number, preview = false): Promise<Blob> => {
      const token = localStorage.getItem(TOKEN_STORAGE_KEY);
      const res = await fetch(`${API_BASE}/attachments/${id}/download${preview ? '?preview=1' : ''}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        throw new ApiError(`Download failed (${res.status})`, res.status);
      }
      return res.blob();
    },
    remove: (id: number) => request<void>(`/attachments/${id}`, { method: 'DELETE' }),
  },
  issues: {
    list: (params?: {
      project_id?: number;
      task_id?: number;
      severity?: string;
      status?: string;
      assignee_id?: string;
      q?: string;
    }) => request<Issue[]>(`/issues${buildQuery(params || {})}`),
    listForProject: (projectId: number) => request<Issue[]>(`/projects/${projectId}/issues`),
    get: (id: number) => request<Issue>(`/issues/${id}`),
    create: (
      projectId: number,
      payload: {
        title: string;
        description?: string | null;
        task_id?: number | null;
        assignee_id?: number | null;
        severity?: IssueSeverity;
      },
    ) =>
      request<Issue>(`/projects/${projectId}/issues`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    update: (
      id: number,
      payload: Partial<{
        title: string;
        description: string | null;
        task_id: number | null;
        assignee_id: number | null;
        severity: IssueSeverity;
        status: IssueStatus;
      }>,
    ) => request<Issue>(`/issues/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
    reopen: (id: number, reason?: string) =>
      request<Issue>(`/issues/${id}/reopen`, {
        method: 'POST',
        body: JSON.stringify({ reason: reason || null }),
      }),
    promoteToTask: (id: number) =>
      request<{ issue: Issue; task: Task }>(`/issues/${id}/promote-to-task`, { method: 'POST' }),
    remove: (id: number) => request<void>(`/issues/${id}`, { method: 'DELETE' }),
    listComments: (id: number) => request<IssueComment[]>(`/issues/${id}/comments`),
    addComment: (id: number, body: string) =>
      request<IssueComment>(`/issues/${id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body }),
      }),
    deleteComment: (id: number, commentId: number) =>
      request<void>(`/issues/${id}/comments/${commentId}`, { method: 'DELETE' }),
    listHistory: (id: number, limit = 50) =>
      request<ActivityLog[]>(`/issues/${id}/history${buildQuery({ limit })}`),
  },
  projects: {
    list: (params?: { status?: string; vertical?: string; archived?: 'true' | 'false' | 'all' }) =>
      request<Project[]>(`/projects${buildQuery(params || {})}`),
    get: (id: number) => request<ProjectDetail>(`/projects/${id}`),
    create: (payload: {
      name: string;
      description?: string | null;
      vertical?: Vertical;
      status?: ProjectStatus;
      visibility?: ProjectVisibility;
      owner_id?: number | null;
      member_ids?: number[];
      due_date?: string | null;
    }) => request<Project>('/projects', { method: 'POST', body: JSON.stringify(payload) }),
    update: (
      id: number,
      payload: Partial<{
        name: string;
        description: string | null;
        vertical: Vertical;
        status: ProjectStatus;
        visibility: ProjectVisibility;
        owner_id: number | null;
        due_date: string | null;
      }>,
    ) => request<Project>(`/projects/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
    remove: (id: number) => request<void>(`/projects/${id}`, { method: 'DELETE' }),
    archive: (id: number, reason?: string) =>
      request<ProjectDetail>(`/projects/${id}/archive`, {
        method: 'POST',
        body: JSON.stringify({ reason: reason || null }),
      }),
    restore: (id: number) =>
      request<ProjectDetail>(`/projects/${id}/restore`, { method: 'POST' }),
    reopen: (id: number, reason?: string) =>
      request<ProjectDetail>(`/projects/${id}/reopen`, {
        method: 'POST',
        body: JSON.stringify({ reason: reason || null }),
      }),
    reallocateAlumni: (id: number, employee_ids?: number[]) =>
      request<ProjectDetail & { restored_count: number }>(`/projects/${id}/members/reallocate-alumni`, {
        method: 'POST',
        body: JSON.stringify(employee_ids ? { employee_ids } : {}),
      }),
    addMember: (projectId: number, employee_id: number, allocation_percent = 50) =>
      request<ProjectMemberChip>(`/projects/${projectId}/members`, {
        method: 'POST',
        body: JSON.stringify({ employee_id, allocation_percent }),
      }),
    updateMember: (projectId: number, employeeId: number, allocation_percent: number) =>
      request<ProjectMemberChip>(`/projects/${projectId}/members/${employeeId}`, {
        method: 'PATCH',
        body: JSON.stringify({ allocation_percent }),
      }),
    removeMember: (projectId: number, employeeId: number) =>
      request<void>(`/projects/${projectId}/members/${employeeId}`, {
        method: 'DELETE',
      }),
  },
  tasks: {
    list: (params: TaskQueryParams = {}) =>
      request<Task[]>(`/tasks${buildQuery(params as Record<string, string | number | undefined>)}`),
    get: (id: number) => request<Task>(`/tasks/${id}`),
    create: (payload: {
      project_id: number;
      assignee_id?: number | null;
      title: string;
      description?: string | null;
      status?: TaskStatus;
      priority?: TaskPriority;
      task_type?: TaskType;
      due_date?: string | null;
    }) => request<Task>('/tasks', { method: 'POST', body: JSON.stringify(payload) }),
    update: (
      id: number,
      payload: Partial<{
        project_id: number;
        assignee_id: number | null;
        title: string;
        description: string | null;
        status: TaskStatus;
        priority: TaskPriority;
        task_type: TaskType;
        due_date: string | null;
      }>,
    ) => request<Task>(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
    remove: (id: number) => request<void>(`/tasks/${id}`, { method: 'DELETE' }),
    move: (id: number, status: TaskStatus, board_position: number) =>
      request<Task>(`/tasks/${id}/move`, {
        method: 'PATCH',
        body: JSON.stringify({ status, board_position }),
      }),
    addCollaborator: (taskId: number, employee_id: number) =>
      request<Task>(`/tasks/${taskId}/collaborators`, {
        method: 'POST',
        body: JSON.stringify({ employee_id }),
      }),
    removeCollaborator: (taskId: number, employeeId: number) =>
      request<Task>(`/tasks/${taskId}/collaborators/${employeeId}`, {
        method: 'DELETE',
      }),
    listComments: (taskId: number) => request<TaskComment[]>(`/tasks/${taskId}/comments`),
    addComment: (taskId: number, body: string) =>
      request<TaskComment>(`/tasks/${taskId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body }),
      }),
    deleteComment: (taskId: number, commentId: number) =>
      request<void>(`/tasks/${taskId}/comments/${commentId}`, {
        method: 'DELETE',
      }),
    listHistory: (taskId: number, limit = 50) =>
      request<ActivityLog[]>(`/tasks/${taskId}/history${buildQuery({ limit })}`),
  },
  employees: {
    list: () => request<Employee[]>('/employees'),
    getProfile: (id: number) => request<EmployeeProfile>(`/employees/${id}/profile`),
    create: (payload: {
      name: string;
      email: string;
      role: string;
      vertical?: Vertical;
      capacity_limit?: number;
    }) => request<Employee>('/employees', { method: 'POST', body: JSON.stringify(payload) }),
    update: (
      id: number,
      payload: Partial<{
        name: string;
        email: string;
        role: string;
        vertical: Vertical;
        capacity_limit: number;
      }>,
    ) => request<Employee>(`/employees/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
    remove: (id: number) => request<void>(`/employees/${id}`, { method: 'DELETE' }),
  },
};

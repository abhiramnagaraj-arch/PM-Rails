import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, AlertCircle, Kanban, List, Paperclip, Pencil, Plus, Trash2, Users, X } from 'lucide-react';
import type {
  Employee,
  Issue,
  Project,
  ProjectDetail,
  Task,
  TaskPriority,
  TaskStatus,
} from '../types';
import { api, ApiError } from '../api/client';
import { useToast } from '../context/ToastContext';
import { VERTICAL_META, getDueChip } from '../utils/format';
import { Avatar, AvatarStack, ProjectHealthBadge, ProjectProgressBar, VerticalBadge, VisibilityBadge } from '../components/Badges';
import { DeliveryStatusBadge, LifecycleRibbon } from '../components/project/LifecycleRibbon';
import { ArchiveBanner } from '../components/project/ArchiveBanner';
import { AttachmentSection } from '../components/attachments/AttachmentSection';
import { IssueStatusBadge, SeverityBadge } from '../components/issues/IssueBadges';
import { IssueModal } from '../components/issues/IssueModal';
import { CrewStrip } from '../components/CrewStrip';
import { MemberDrawer } from '../components/MemberDrawer';
import { TaskBoardView, TaskListView } from '../components/TaskViews';
import { ConfirmDialog } from '../components/Modal';

const ALLOC_STEPS = [25, 50, 75, 100] as const;
const ALLOC_BAR: Record<number, string> = {
  25: 'bg-sky-500',
  50: 'bg-teal-500',
  75: 'bg-amber-500',
  100: 'bg-violet-500',
};
const ALLOC_PILL: Record<number, string> = {
  25: 'bg-sky-50 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300',
  50: 'bg-teal-50 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300',
  75: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  100: 'bg-violet-50 text-violet-800 dark:bg-violet-500/15 dark:text-violet-300',
};

function getAllocKey(pct: number): number {
  if (pct >= 100) return 100;
  if (pct >= 75) return 75;
  if (pct >= 50) return 50;
  return 25;
}

export function ProjectDetailPage({
  projects,
  employees,
  refreshToken,
  canManage,
  currentEmployeeId,
  onEditProject,
  onDeleteProject,
  onSelectTask,
  onDeleteTask,
  onOpenNewTask,
  onWorkspaceChange,
}: {
  projects: Project[];
  employees: Employee[];
  refreshToken: number;
  canManage: boolean;
  currentEmployeeId: number | null;
  onEditProject: (project: Project) => void;
  onDeleteProject: (project: Project) => Promise<void>;
  onSelectTask: (task: Task) => void;
  onDeleteTask: (task: Task, onAfter: () => void) => void;
  onOpenNewTask: (projectId: number, status?: TaskStatus) => void;
  onWorkspaceChange: () => void;
}) {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const projectId = Number(id);

  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<'board' | 'list' | 'team' | 'files' | 'issues'>('board');
  const [projectIssues, setProjectIssues] = useState<Issue[]>([]);
  const [issueModalOpen, setIssueModalOpen] = useState(false);

  useEffect(() => {
    if (view === 'issues' && Number.isFinite(projectId)) {
      api.issues.listForProject(projectId).then(setProjectIssues).catch(() => {});
    }
  }, [view, projectId]);
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'' | TaskPriority>('');
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [selectedEmpId, setSelectedEmpId] = useState<number | null>(null);

  const [quickTitle, setQuickTitle] = useState('');
  const [quickPriority, setQuickPriority] = useState<TaskPriority>('medium');
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      setProject(await api.projects.get(projectId));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Not found');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load, refreshToken]);

  const handleQuickAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!canAddTask || quickTitle.trim().length < 2) return;
    setAdding(true);
    try {
      await api.tasks.create({
        project_id: projectId,
        title: quickTitle.trim(),
        priority: quickPriority,
        status: 'todo',
        assignee_id: canManage ? null : currentEmployeeId,
      });
      setQuickTitle('');
      showToast('Task added', 'success');
      await load();
      onWorkspaceChange();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed', 'error');
    } finally {
      setAdding(false);
    }
  };

  const handleInlineUpdate = async (
    task: Task,
    patch: Partial<{ title: string; status: TaskStatus; priority: TaskPriority; assignee_id: number | null }>,
  ) => {
    if (!project) return;
    const isOwnTask = currentEmployeeId !== null && task.assignee_id === currentEmployeeId;
    const keys = Object.keys(patch);
    if (!canManage && (!isOwnTask || keys.some((k) => k !== 'status'))) {
      showToast('Read-only access. You can only change status on your own tasks.', 'error');
      return;
    }
    const prev = project;
    const nextTasks = project.tasks.map((t) => {
      if (t.id !== task.id) return t;
      const emp =
        'assignee_id' in patch ? employees.find((e) => e.id === patch.assignee_id) ?? null : undefined;
      return {
        ...t,
        ...patch,
        assignee_name: emp === undefined ? t.assignee_name : emp?.name ?? null,
      };
    });
    const completed = nextTasks.filter((t) => t.status === 'completed').length;
    const review = nextTasks.filter((t) => t.status === 'review').length;
    const inProgress = nextTasks.filter((t) => t.status === 'in_progress').length;
    const todo = nextTasks.filter((t) => t.status === 'todo').length;
    setProject({
      ...project,
      tasks: nextTasks,
      counts: {
        total: nextTasks.length,
        todo,
        in_progress: inProgress,
        review,
        completed,
        completion_rate: nextTasks.length ? Math.round((completed / nextTasks.length) * 100) : 0,
        overdue: project.counts.overdue,
      },
    });
    try {
      const updated = await api.tasks.update(task.id, patch);
      if (updated.load_delta?.released_points) {
        const d = updated.load_delta;
        showToast(
          `−${d.released_points} pt${d.released_points === 1 ? '' : 's'} freed for ${d.employee_name} (${d.before_points} → ${d.after_points} pts)`,
          'success',
        );
      } else if (updated.load_delta?.restored_points) {
        const d = updated.load_delta;
        showToast(
          `+${d.restored_points} pt${d.restored_points === 1 ? '' : 's'} added back to ${d.employee_name} (${d.before_points} → ${d.after_points} pts)`,
          'info',
        );
      }
      if (updated.project_lifecycle?.transition === 'completed') {
        const lc = updated.project_lifecycle;
        showToast(
          lc.released_count > 0
            ? `Project completed! Released ${lc.released_count} member${lc.released_count === 1 ? '' : 's'} (${lc.freed_percent}% freed)`
            : 'All tasks completed — project marked Done!',
          'success',
        );
      }
      await load();
      onWorkspaceChange();
    } catch (err) {
      setProject(prev);
      showToast(err instanceof ApiError ? err.message : 'Update failed', 'error');
    }
  };

  const handleAddMember = async (employeeId: number) => {
    if (!canManage || !project) return;
    try {
      await api.projects.addMember(project.id, employeeId, 50);
      showToast('Added teammate (50%)', 'success');
      await load();
      onWorkspaceChange();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Could not add member', 'error');
    }
  };

  const handleUpdateMemberAlloc = async (employeeId: number, pct: number) => {
    if (!canManage || !project) return;
    try {
      await api.projects.updateMember(project.id, employeeId, pct);
      await load();
      onWorkspaceChange();
    } catch {
      showToast('Could not update allocation', 'error');
    }
  };

  const handleRemoveMember = async (employeeId: number, name: string) => {
    if (!canManage || !project) return;
    try {
      await api.projects.removeMember(project.id, employeeId);
      showToast(`Removed ${name}`, 'info');
      await load();
      onWorkspaceChange();
    } catch {
      showToast('Could not remove member', 'error');
    }
  };

  const handleBulkUpdate = async (
    taskIds: number[],
    patch: Partial<{ status: TaskStatus; priority: TaskPriority; assignee_id: number | null }>,
  ) => {
    await Promise.all(taskIds.map((tid) => api.tasks.update(tid, patch)));
    showToast(`Updated ${taskIds.length} tasks`, 'success');
    await load();
    onWorkspaceChange();
  };

  const handleBulkDelete = async (taskIds: number[]) => {
    await Promise.all(taskIds.map((tid) => api.tasks.remove(tid)));
    showToast(`Deleted ${taskIds.length} tasks`, 'info');
    await load();
    onWorkspaceChange();
  };

  if (loading && !project) {
    return <div className="h-64 rounded-xl bg-zinc-200/70 animate-pulse dark:bg-zinc-800/60" />;
  }

  if (error || !project) {
    return (
      <div className="tile p-12 text-center">
        <p className="text-sm font-medium text-[#18181B] dark:text-white">{error || 'Project not found'}</p>
        <Link to="/projects" className="btn-ghost mt-4 inline-flex">
          <ArrowLeft className="h-4 w-4" /> Back to projects
        </Link>
      </div>
    );
  }

  const isArchived = Boolean(project.is_archived || project.status === 'archived');
  const due = getDueChip(project.due_date);
  const canManageProject = !isArchived && (project.can_manage_project ?? canManage);
  const isOnProject =
    project.can_participate ??
    (currentEmployeeId !== null &&
      (project.owner_id === currentEmployeeId || project.members.some((m) => m.id === currentEmployeeId)));
  const canAddTask = !isArchived && (canManageProject || isOnProject);
  const totalFte = (
    project.members.reduce((sum, m) => sum + m.allocation_percent, 0) / 100
  ).toFixed(2);
  const unassignedEmployees = employees.filter(
    (e) => !project.members.some((m) => m.id === e.id),
  );
  const shownTasks = project.tasks.filter((t) => {
    const matchAssignee = !assigneeFilter
      ? true
      : assigneeFilter === 'unassigned'
        ? t.assignee_id === null
        : t.assignee_id === Number(assigneeFilter);
    const matchPriority = !priorityFilter || t.priority === priorityFilter;
    return matchAssignee && matchPriority;
  });

  const handleMoveCard = async (task: Task, newStatus: TaskStatus, boardPosition: number) => {
    if (!project) return;
    try {
      const updated = await api.tasks.move(task.id, newStatus, boardPosition);
      if (updated.load_delta?.released_points) {
        const d = updated.load_delta;
        showToast(
          `−${d.released_points} pt${d.released_points === 1 ? '' : 's'} freed for ${d.employee_name} (${d.before_points} → ${d.after_points} pts)`,
          'success',
        );
      } else if (updated.load_delta?.restored_points) {
        const d = updated.load_delta;
        showToast(
          `+${d.restored_points} pt${d.restored_points === 1 ? '' : 's'} added back to ${d.employee_name} (${d.before_points} → ${d.after_points} pts)`,
          'info',
        );
      }
      if (updated.project_lifecycle?.transition === 'completed') {
        const lc = updated.project_lifecycle;
        showToast(
          lc.released_count > 0
            ? `Project completed! Released ${lc.released_count} member${lc.released_count === 1 ? '' : 's'} (${lc.freed_percent}% freed)`
            : 'All tasks completed — project marked Done!',
          'success',
        );
      }
      await load();
      onWorkspaceChange();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Could not move task', 'error');
    }
  };

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-[#6B6862] dark:text-[#9A9AA3]">
        <Link
          to="/projects"
          className="inline-flex items-center gap-1.5 transition hover:text-[#18181B] dark:hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Projects
        </Link>
        <span className="text-[#D4D1C8] dark:text-zinc-600">/</span>
        <span className="truncate text-[#18181B] dark:text-[#F4F4F5]">{project.name}</span>
      </div>

      <ArchiveBanner
        project={project}
        onRestore={async () => {
          try {
            await api.projects.restore(project.id);
            showToast('Project restored', 'success');
            await load();
            onWorkspaceChange();
          } catch (err) {
            showToast(err instanceof ApiError ? err.message : 'Could not restore project', 'error');
          }
        }}
      />

      {/* Clean Total Project Overview Card */}
      <section className="tile p-6 sm:p-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <VerticalBadge vertical={project.vertical} />
              <DeliveryStatusBadge status={project.delivery_status} />
              <ProjectHealthBadge health={project.health} />
              <VisibilityBadge visibility={project.visibility} />
              {project.owner_name && (
                <span className="text-xs text-[#6B6862] dark:text-[#9A9AA3]">
                  Owner: <strong className="font-semibold text-[#18181B] dark:text-zinc-200">{project.owner_name}</strong>
                </span>
              )}
              <span className={`text-xs tabular-nums ${due.cls}`}>Due {due.label}</span>
            </div>
            <h1 className="page-title mt-3">{project.name}</h1>
            {project.description && (
              <p className="page-subtitle max-w-2xl leading-relaxed">{project.description}</p>
            )}
          </div>

          {canManageProject && (
            <div className="flex shrink-0 items-center gap-2">
              <button type="button" onClick={() => onEditProject(project)} className="btn-ghost">
                <Pencil className="h-3.5 w-3.5" /> Edit
              </button>
              <button
                type="button"
                onClick={() => setShowDelete(true)}
                className="btn-ghost text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Hairline-divided Overview Strip */}
        <div className="mt-6 grid grid-cols-2 gap-4 border-t border-[#ECEAE4] pt-5 sm:grid-cols-4 sm:gap-0 sm:divide-x sm:divide-[#ECEAE4] dark:border-[#242429] dark:sm:divide-[#242429]">
          <div className="sm:pr-5">
            <p className="text-xs text-[#8A8780] dark:text-[#7E7E87]">Progress</p>
            <p className="mt-1 text-2xl font-semibold text-[#18181B] tabular-nums dark:text-white">
              {project.counts.completion_rate}%
            </p>
          </div>
          <div className="sm:px-5">
            <p className="text-xs text-[#8A8780] dark:text-[#7E7E87]">Tasks</p>
            <p className="mt-1 text-2xl font-semibold text-[#18181B] tabular-nums dark:text-white">
              {project.counts.completed}/{project.counts.total}
            </p>
          </div>
          <div className="sm:px-5">
            <p className="text-xs text-[#8A8780] dark:text-[#7E7E87]">Active · Todo</p>
            <p className="mt-1 text-2xl font-semibold text-[#18181B] tabular-nums dark:text-white">
              {project.counts.in_progress} · {project.counts.todo}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setView('team')}
            className="group text-left sm:pl-5"
          >
            <p className="text-xs text-[#8A8780] transition group-hover:text-teal-700 dark:text-[#7E7E87] dark:group-hover:text-teal-400">
              Team · {totalFte} FTE
            </p>
            <div className="mt-2 flex items-center gap-2">
              <AvatarStack members={project.members} max={5} />
              <span className="text-xs font-medium text-[#6B6862] group-hover:underline dark:text-[#9A9AA3]">
                {project.members.length}
              </span>
            </div>
          </button>
        </div>

        <div className="mt-5">
          <ProjectProgressBar counts={project.counts} height="h-1.5" />
        </div>

        <LifecycleRibbon
          project={project}
          onReopen={async (reason) => {
            try {
              await api.projects.reopen(project.id, reason);
              showToast('Project reopened — you can now reassign the team', 'info');
              await load();
              onWorkspaceChange();
            } catch (err) {
              showToast(err instanceof ApiError ? err.message : 'Could not reopen project', 'error');
            }
          }}
          onReallocateAlumni={async () => {
            try {
              const res = await api.projects.reallocateAlumni(project.id);
              showToast(`Re-assigned ${res.restored_count} previous team member${res.restored_count === 1 ? '' : 's'}`, 'success');
              await load();
              onWorkspaceChange();
            } catch (err) {
              showToast(err instanceof ApiError ? err.message : 'Could not reassign crew', 'error');
            }
          }}
        />
      </section>

      {/* Clean View Switcher: Board | List | Team (N) */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex self-start rounded-lg bg-[#ECEAE4] p-0.5 dark:bg-[#1A1A1F]">
          <button
            type="button"
            onClick={() => setView('board')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition ${
              view === 'board'
                ? 'bg-white text-[#18181B] shadow-sm dark:bg-[#2A2A32] dark:text-white'
                : 'text-[#66635D] hover:text-[#18181B] dark:text-[#9A9AA3]'
            }`}
          >
            <Kanban className="h-3.5 w-3.5" /> Board
          </button>
          <button
            type="button"
            onClick={() => setView('list')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition ${
              view === 'list'
                ? 'bg-white text-[#18181B] shadow-sm dark:bg-[#2A2A32] dark:text-white'
                : 'text-[#66635D] hover:text-[#18181B] dark:text-[#9A9AA3]'
            }`}
          >
            <List className="h-3.5 w-3.5" /> List
          </button>
          <button
            type="button"
            onClick={() => setView('team')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition ${
              view === 'team'
                ? 'bg-white text-[#18181B] shadow-sm dark:bg-[#2A2A32] dark:text-white'
                : 'text-[#66635D] hover:text-[#18181B] dark:text-[#9A9AA3]'
            }`}
          >
            <Users className="h-3.5 w-3.5" /> Team ({project.members.length})
          </button>
          <button
            type="button"
            onClick={() => setView('files')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition ${
              view === 'files'
                ? 'bg-white text-[#18181B] shadow-sm dark:bg-[#2A2A32] dark:text-white'
                : 'text-[#66635D] hover:text-[#18181B] dark:text-[#9A9AA3]'
            }`}
          >
            <Paperclip className="h-3.5 w-3.5" /> Files
          </button>
          <button
            type="button"
            onClick={() => setView('issues')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition ${
              view === 'issues'
                ? 'bg-white text-[#18181B] shadow-sm dark:bg-[#2A2A32] dark:text-white'
                : 'text-[#66635D] hover:text-[#18181B] dark:text-[#9A9AA3]'
            }`}
          >
            <AlertCircle className="h-3.5 w-3.5" /> Issues
          </button>
        </div>

        {view !== 'team' && view !== 'files' && view !== 'issues' && canAddTask && (
          <form onSubmit={handleQuickAdd} className="tile flex flex-1 items-center gap-2 px-3 py-1.5 sm:max-w-lg">
            <Plus className="h-4 w-4 shrink-0 text-[#8A8780]" />
            <input
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder={canManage ? 'Add a task and press Enter...' : 'Add your task to this project...'}
              className="flex-1 bg-transparent py-1 text-sm text-[#18181B] placeholder:text-zinc-400 focus:outline-none focus-visible:ring-0 dark:text-white"
            />
            <select
              value={quickPriority}
              onChange={(e) => setQuickPriority(e.target.value as TaskPriority)}
              className="field w-auto py-1 text-xs font-medium"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
            <button type="submit" disabled={adding || quickTitle.trim().length < 2} className="btn-primary py-1.5">
              Add
            </button>
          </form>
        )}
      </div>

      {/* TEAM TAB — Who is working on this project + % allocation + task counts */}
      {view === 'issues' ? (
        <section className="tile p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#18181B] dark:text-white">
              Project Issues ({projectIssues.length})
            </h2>
            {!isArchived && (canManageProject || isOnProject) && (
              <button type="button" onClick={() => setIssueModalOpen(true)} className="btn-primary py-1.5 text-xs">
                <Plus className="h-3.5 w-3.5" /> Raise issue
              </button>
            )}
          </div>
          {projectIssues.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#8A8780]">No issues raised for this project yet.</p>
          ) : (
            <div className="divide-y divide-[#ECEAE4] dark:divide-[#242429]">
              {projectIssues.map((iss) => (
                <Link
                  key={iss.id}
                  to={`/projects/${project.id}/issues/${iss.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 transition hover:text-teal-700"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <SeverityBadge severity={iss.severity} />
                    <IssueStatusBadge status={iss.status} />
                    <span className="text-sm font-medium text-[#18181B] dark:text-white">{iss.title}</span>
                  </div>
                  <span className="text-[11px] text-[#8A8780]">
                    {iss.assignee_name || 'Unassigned'}
                  </span>
                </Link>
              ))}
            </div>
          )}
          <IssueModal
            open={issueModalOpen}
            onClose={() => setIssueModalOpen(false)}
            projects={projects}
            employees={employees}
            defaultProjectId={project.id}
            projectTasks={project.tasks}
            onCreated={(created) => setProjectIssues((prev) => [created, ...prev])}
          />
        </section>
      ) : view === 'files' ? (
        <AttachmentSection
          scope="project"
          entityId={project.id}
          canUpload={!isArchived && (canManageProject || isOnProject)}
          canManageAll={canManageProject}
        />
      ) : view === 'team' ? (
        <section className="tile p-6 sm:p-7">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="section-title">Project team</h2>
              <p className="mt-0.5 text-xs text-[#8A8780] tabular-nums dark:text-[#7E7E87]">
                {project.members.length} member{project.members.length === 1 ? '' : 's'} · {totalFte} FTE allocated
              </p>
            </div>
            {canManage && unassignedEmployees.length > 0 && (
              <select
                defaultValue=""
                onChange={(e) => {
                  if (!e.target.value) return;
                  handleAddMember(Number(e.target.value));
                  e.target.value = '';
                }}
                className="field w-auto min-w-[230px] py-2 text-[13px]"
              >
                <option value="">+ Add member to project...</option>
                {unassignedEmployees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} · {emp.role} ({emp.allocated_percent}%)
                  </option>
                ))}
              </select>
            )}
          </div>

          {project.members.length === 0 ? (
            <div className="tonal py-12 text-center text-sm text-[#8A8780]">
              No one is allocated to this project yet.
            </div>
          ) : (
            <div className="divide-y divide-[#ECEAE4] dark:divide-[#242429]">
              {project.members.map((m) => {
                const vMeta = VERTICAL_META[m.vertical] ?? VERTICAL_META.product;
                const allocKey = getAllocKey(m.allocation_percent);
                const memberTasks = project.tasks.filter((t) => t.assignee_id === m.id);
                const doneCount = memberTasks.filter((t) => t.status === 'completed').length;
                const openCount = memberTasks.length - doneCount;

                return (
                  <div key={m.id} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <button
                        type="button"
                        onClick={() => setSelectedEmpId(m.id)}
                        className="group flex min-w-0 items-center gap-3 text-left"
                      >
                        <Avatar name={m.name} size="md" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-medium text-[#18181B] group-hover:text-teal-700 dark:text-[#F4F4F5] dark:group-hover:text-teal-400">
                              {m.name}
                            </span>
                            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${vMeta.dot}`} title={vMeta.label} />
                          </div>
                          <p className="truncate text-xs text-[#8A8780] dark:text-[#7E7E87]">
                            {m.role} · {openCount} open, {doneCount} done on this project
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-2">
                        {canManage ? (
                          <>
                            <div className="inline-flex rounded-lg bg-[#F4F3EF] p-0.5 dark:bg-[#1D1D23]">
                              {ALLOC_STEPS.map((step) => (
                                <button
                                  key={step}
                                  type="button"
                                  onClick={() => m.allocation_percent !== step && handleUpdateMemberAlloc(m.id, step)}
                                  className={`rounded-md px-2.5 py-1 text-xs font-medium tabular-nums transition ${
                                    m.allocation_percent === step
                                      ? 'bg-[#18181B] text-white dark:bg-[#F4F4F5] dark:text-[#0C0C0E]'
                                      : 'text-[#66635D] hover:text-[#18181B] dark:text-zinc-400 dark:hover:text-white'
                                  }`}
                                >
                                  {step}%
                                </button>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveMember(m.id, m.name)}
                              aria-label={`Remove ${m.name}`}
                              className="icon-btn hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </>
                        ) : (
                          <span className={`rounded-md px-2.5 py-1 text-xs font-semibold tabular-nums ${ALLOC_PILL[allocKey]}`}>
                            {m.allocation_percent}%
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EEECE7] dark:bg-[#232328]">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${ALLOC_BAR[allocKey]}`}
                        style={{ width: `${Math.min(100, m.allocation_percent)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {(project.released_members?.length ?? 0) > 0 && (
            <div className="mt-6 border-t border-[#ECEAE4] pt-5 dark:border-[#242429]">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#8A8780]">
                  Released / Past Delivery Team ({project.released_members!.length})
                </p>
                {canManageProject && project.delivery_status !== 'completed' && (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await api.projects.reallocateAlumni(project.id);
                      showToast(`Restored ${res.restored_count} member(s)`, 'success');
                      await load();
                      onWorkspaceChange();
                    }}
                    className="text-xs font-semibold text-teal-600 hover:underline dark:text-teal-400"
                  >
                    Re-assign all
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {project.released_members!.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center gap-2 rounded-full border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
                  >
                    <Avatar name={m.name} size="xs" />
                    <span className="font-medium">{m.name}</span>
                    <span className="text-[10px] text-slate-400">was {m.allocation_percent}%</span>
                    {canManageProject && project.delivery_status !== 'completed' && (
                      <button
                        type="button"
                        onClick={() => handleAddMember(m.id)}
                        className="ml-1 font-semibold text-teal-600 hover:text-teal-700 dark:text-teal-400"
                      >
                        + Restore
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <CrewStrip
                employees={employees}
                activeAssigneeId={assigneeFilter}
                canManage={canManageProject}
                currentEmployeeId={currentEmployeeId}
                onToggleFilter={setAssigneeFilter}
              />
            </div>
            <select
              aria-label="Filter by priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as '' | TaskPriority)}
              className="field w-auto py-1.5 text-xs font-medium"
            >
              <option value="">All priorities</option>
              <option value="high">High priority</option>
              <option value="medium">Medium priority</option>
              <option value="low">Low priority</option>
            </select>
          </div>

          {project.tasks.length === 0 ? (
            <div className="tile py-16 text-center">
              <p className="text-base font-medium text-[#18181B] dark:text-white">No tasks yet</p>
              <p className="mt-1 text-sm text-[#6B6862] dark:text-[#9A9AA3]">
                {canAddTask
                  ? 'Use the quick-add box above to add the first task.'
                  : 'This project does not have any tasks yet.'}
              </p>
              {canManage && (
                <button type="button" onClick={() => onOpenNewTask(project.id)} className="btn-primary mt-5">
                  <Plus className="h-4 w-4" /> Add first task
                </button>
              )}
            </div>
          ) : view === 'board' ? (
            <TaskBoardView
              tasks={shownTasks}
              canManage={canManageProject}
              currentEmployeeId={currentEmployeeId}
              onMoveStatus={(task, status) => handleInlineUpdate(task, { status })}
              onMoveCard={isArchived ? undefined : handleMoveCard}
              onAssignEmployee={(task, employeeId) => {
                if (!canManage) return;
                const emp = employees.find((e) => e.id === employeeId);
                handleInlineUpdate(task, { assignee_id: employeeId });
                if (emp) showToast(`Assigned to ${emp.name}`, 'success');
              }}
              onSelectTask={onSelectTask}
              onQuickAdd={canManage ? (status) => onOpenNewTask(project.id, status) : undefined}
            />
          ) : (
            <TaskListView
              tasks={shownTasks}
              employees={employees}
              canManage={canManage}
              currentEmployeeId={currentEmployeeId}
              showProjectColumn={false}
              onInlineUpdate={handleInlineUpdate}
              onBulkUpdate={canManage ? handleBulkUpdate : undefined}
              onBulkDelete={canManage ? handleBulkDelete : undefined}
              onSelectTask={onSelectTask}
              onDeleteTask={(task) => onDeleteTask(task, load)}
            />
          )}
        </>
      )}

      <MemberDrawer
        employeeId={selectedEmpId}
        projects={projects}
        canManage={canManage}
        onClose={() => setSelectedEmpId(null)}
        onChanged={async () => {
          await load();
          onWorkspaceChange();
        }}
      />

      <ConfirmDialog
        open={showDelete}
        onClose={() => setShowDelete(false)}
        onConfirm={async () => {
          setDeleting(true);
          try {
            await onDeleteProject(project);
            navigate('/projects');
          } finally {
            setDeleting(false);
          }
        }}
        loading={deleting}
        title="Delete project?"
        confirmLabel="Delete"
        message={`"${project.name}" and its ${project.counts.total} tasks will be removed.`}
      />
    </div>
  );
}

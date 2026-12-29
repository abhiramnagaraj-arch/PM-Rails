import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Search,
  List,
  Kanban,
  FolderKanban,
  RotateCcw,
  Plus,
  ArrowUpDown,
  Download,
  ArrowUpRight,
  Check,
} from 'lucide-react';
import type { Employee, Project, Task, TaskPriority, TaskStatus } from '../types';
import { api, ApiError } from '../api/client';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useToast } from '../context/ToastContext';
import { CORE_VERTICALS, STATUS_META, VERTICAL_META, getDueChip } from '../utils/format';
import { downloadCsv } from '../utils/csv';
import { Avatar, PriorityPill } from '../components/Badges';
import { CrewStrip } from '../components/CrewStrip';
import { TaskBoardView, TaskListView } from '../components/TaskViews';

export function TasksPage({
  projects,
  employees,
  refreshToken,
  canManage,
  currentEmployeeId,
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
  onSelectTask: (task: Task) => void;
  onDeleteTask: (task: Task, onAfter: () => void) => void;
  onOpenNewTask: (projectId?: number, status?: TaskStatus) => void;
  onWorkspaceChange: () => void;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast } = useToast();

  const statusFilter = searchParams.get('status') ?? '';
  const assigneeFilter = searchParams.get('assignee_id') ?? '';
  const priorityFilter = searchParams.get('priority') ?? '';
  const verticalFilter = searchParams.get('vertical') ?? '';
  const projectFilter = searchParams.get('project_id') ?? '';
  const sortBy = (searchParams.get('sort_by') as 'created_at' | 'priority' | 'due_date') || 'priority';
  const order = (searchParams.get('order') as 'asc' | 'desc') || 'desc';
  const viewParam = searchParams.get('view');
  const view: 'grouped' | 'board' | 'list' =
    viewParam === 'board' || viewParam === 'list' || viewParam === 'grouped' ? viewParam : 'grouped';

  const [searchInput, setSearchInput] = useState(searchParams.get('q') ?? '');
  const debouncedSearch = useDebouncedValue(searchInput, 200);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);

  const updateParam = useCallback(
    (key: string, value: string) => {
      const next = new URLSearchParams(searchParams);
      if (value) next.set(key, value);
      else next.delete(key);
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  useEffect(() => {
    if (debouncedSearch.trim() !== (searchParams.get('q') ?? '')) {
      updateParam('q', debouncedSearch.trim());
    }
  }, [debouncedSearch, searchParams, updateParam]);

  const fetchTasks = useCallback(async () => {
    setLoading(true);
    try {
      setTasks(
        await api.tasks.list({
          q: debouncedSearch.trim() || undefined,
          vertical: verticalFilter || undefined,
          status: statusFilter || undefined,
          assignee_id: assigneeFilter || undefined,
          priority: priorityFilter || undefined,
          project_id: projectFilter ? Number(projectFilter) : undefined,
          sort_by: sortBy,
          order,
        }),
      );
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to load tasks', 'error');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, verticalFilter, statusFilter, assigneeFilter, priorityFilter, projectFilter, sortBy, order, showToast]);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks, refreshToken]);

  const hasFilters = Boolean(
    searchInput.trim() || verticalFilter || statusFilter || assigneeFilter || priorityFilter || projectFilter,
  );

  const clearFilters = () => {
    setSearchInput('');
    const next = new URLSearchParams();
    if (view !== 'grouped') next.set('view', view);
    setSearchParams(next, { replace: true });
  };

  const groupedByProject = useMemo(() => {
    const map = new Map<
      number,
      { projectId: number; name: string; vertical: Project['vertical']; tasks: Task[] }
    >();
    tasks.forEach((t) => {
      const existing = map.get(t.project_id);
      if (existing) existing.tasks.push(t);
      else
        map.set(t.project_id, {
          projectId: t.project_id,
          name: t.project_name,
          vertical: t.project_vertical,
          tasks: [t],
        });
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [tasks]);

  const activeProject = projectFilter
    ? projects.find((p) => p.id === Number(projectFilter)) ?? null
    : null;

  const handleInlineUpdate = async (
    task: Task,
    patch: Partial<{ title: string; status: TaskStatus; priority: TaskPriority; assignee_id: number | null }>,
  ) => {
    const isOwnTask = currentEmployeeId !== null && task.assignee_id === currentEmployeeId;
    const keys = Object.keys(patch);
    if (!canManage && (!isOwnTask || keys.some((k) => k !== 'status'))) {
      showToast('Read-only access. You can only change status on your own tasks.', 'error');
      return;
    }

    const prev = tasks;
    setTasks((curr) =>
      curr.map((t) => {
        if (t.id !== task.id) return t;
        const emp =
          'assignee_id' in patch ? employees.find((e) => e.id === patch.assignee_id) ?? null : undefined;
        return {
          ...t,
          ...patch,
          assignee_name: emp === undefined ? t.assignee_name : emp?.name ?? null,
        };
      }),
    );
    try {
      await api.tasks.update(task.id, patch);
      onWorkspaceChange();
      if (
        ('status' in patch && statusFilter && patch.status !== statusFilter) ||
        ('priority' in patch && priorityFilter && patch.priority !== priorityFilter) ||
        ('assignee_id' in patch && assigneeFilter)
      ) {
        fetchTasks();
      }
    } catch (err) {
      setTasks(prev);
      showToast(err instanceof ApiError ? err.message : 'Update failed', 'error');
    }
  };

  const handleBulkUpdate = async (
    taskIds: number[],
    patch: Partial<{ status: TaskStatus; priority: TaskPriority; assignee_id: number | null }>,
  ) => {
    await Promise.all(taskIds.map((id) => api.tasks.update(id, patch)));
    showToast(`Updated ${taskIds.length} tasks`, 'success');
    await fetchTasks();
    onWorkspaceChange();
  };

  const handleBulkDelete = async (taskIds: number[]) => {
    await Promise.all(taskIds.map((id) => api.tasks.remove(id)));
    showToast(`Deleted ${taskIds.length} tasks`, 'info');
    await fetchTasks();
    onWorkspaceChange();
  };

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">
            {activeProject ? activeProject.name : 'All tasks'}
          </h1>
          <p className="page-subtitle tabular-nums">
            {activeProject ? (
              <>
                {tasks.length} task{tasks.length === 1 ? '' : 's'} in this project ·{' '}
                <Link
                  to={`/projects/${activeProject.id}`}
                  className="font-medium text-teal-700 hover:underline dark:text-teal-400"
                >
                  Open project →
                </Link>
              </>
            ) : (
              <>
                {tasks.length} task{tasks.length === 1 ? '' : 's'} across {groupedByProject.length}{' '}
                project{groupedByProject.length === 1 ? '' : 's'}
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-lg bg-[#ECEAE4] p-0.5 dark:bg-[#1A1A1F]">
            <button
              type="button"
              onClick={() => updateParam('view', 'grouped')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                view === 'grouped'
                  ? 'bg-white text-[#18181B] shadow-sm dark:bg-[#2A2A32] dark:text-white'
                  : 'text-[#66635D] dark:text-[#9A9AA3]'
              }`}
            >
              <FolderKanban className="h-3.5 w-3.5" /> By project
            </button>
            <button
              type="button"
              onClick={() => updateParam('view', 'board')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                view === 'board'
                  ? 'bg-white text-[#18181B] shadow-sm dark:bg-[#2A2A32] dark:text-white'
                  : 'text-[#66635D] dark:text-[#9A9AA3]'
              }`}
            >
              <Kanban className="h-3.5 w-3.5" /> Board
            </button>
            <button
              type="button"
              onClick={() => updateParam('view', 'list')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                view === 'list'
                  ? 'bg-white text-[#18181B] shadow-sm dark:bg-[#2A2A32] dark:text-white'
                  : 'text-[#66635D] dark:text-[#9A9AA3]'
              }`}
            >
              <List className="h-3.5 w-3.5" /> List
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              downloadCsv(
                'avancerpi-tasks.csv',
                ['ID', 'Task', 'Project', 'Vertical', 'Status', 'Priority', 'Owner', 'Due Date'],
                tasks.map((t) => [
                  t.id,
                  t.title,
                  t.project_name,
                  t.project_vertical,
                  t.status,
                  t.priority,
                  t.assignee_name || 'Unassigned',
                  t.due_date || '',
                ]),
              );
              showToast('Exported avancerpi-tasks.csv', 'success');
            }}
            className="btn-ghost"
          >
            <Download className="h-4 w-4" /> Export CSV
          </button>
          {canManage && (
            <button
              type="button"
              onClick={() => onOpenNewTask(projectFilter ? Number(projectFilter) : undefined)}
              className="btn-primary"
            >
              <Plus className="h-4 w-4" /> New task
            </button>
          )}
        </div>
      </div>

      {/* Vertical Filter Row */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => updateParam('vertical', '')}
          className={`rounded-lg px-3 py-1.5 text-[13px] font-medium transition ${
            !verticalFilter
              ? 'bg-[#18181B] text-white dark:bg-[#F4F4F5] dark:text-[#0C0C0E]'
              : 'text-[#66635D] hover:bg-[#ECEAE4] dark:text-[#9A9AA3] dark:hover:bg-[#1E1E24]'
          }`}
        >
          All
        </button>
        {CORE_VERTICALS.map((v) => {
          const meta = VERTICAL_META[v];
          const active = verticalFilter === v;
          return (
            <button
              key={v}
              type="button"
              onClick={() => updateParam('vertical', active ? '' : v)}
              className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-[13px] font-medium transition ${
                active
                  ? 'bg-[#18181B] text-white dark:bg-[#F4F4F5] dark:text-[#0C0C0E]'
                  : 'text-[#66635D] hover:bg-[#ECEAE4] dark:text-[#9A9AA3] dark:hover:bg-[#1E1E24]'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
              {meta.label}
            </button>
          );
        })}
      </div>

      <CrewStrip
        employees={employees}
        activeAssigneeId={assigneeFilter}
        canManage={canManage}
        currentEmployeeId={currentEmployeeId}
        onToggleFilter={(id) => updateParam('assignee_id', id)}
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search tasks..."
            className="field py-1.5 pl-8 text-xs"
          />
        </div>

        <select
          value={projectFilter}
          onChange={(e) => updateParam('project_id', e.target.value)}
          className="field w-auto py-1.5 text-xs font-semibold"
        >
          <option value="">All projects</option>
          {projects.map((p) => (
            <option key={p.id} value={String(p.id)}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          value={priorityFilter}
          onChange={(e) => updateParam('priority', e.target.value)}
          className="field w-auto py-1.5 text-xs font-semibold"
        >
          <option value="">Any priority</option>
          <option value="high">High</option>
          <option value="medium">Med</option>
          <option value="low">Low</option>
        </select>

        <div className="inline-flex items-center gap-1 rounded-xl border border-slate-300/80 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-[#0d111a]">
          <ArrowUpDown className="h-3 w-3 text-slate-400" />
          <select
            value={sortBy}
            onChange={(e) => updateParam('sort_by', e.target.value)}
            className="bg-transparent font-semibold text-slate-900 focus:outline-none dark:text-slate-100"
          >
            <option value="priority">Priority</option>
            <option value="created_at">Created</option>
            <option value="due_date">Due</option>
          </select>
          <button
            type="button"
            onClick={() => updateParam('order', order === 'desc' ? 'asc' : 'desc')}
            className="ml-1 rounded px-1.5 font-bold text-teal-600 hover:bg-teal-500/10 dark:text-teal-400"
          >
            {order === 'desc' ? '↓' : '↑'}
          </button>
        </div>

        {hasFilters && (
          <button type="button" onClick={clearFilters} className="btn-ghost py-1.5">
            <RotateCcw className="h-3 w-3" /> Reset
          </button>
        )}
      </div>

      {loading && tasks.length === 0 ? (
        <div className="h-72 rounded-2xl bg-slate-200/70 animate-pulse dark:bg-slate-800/50" />
      ) : view === 'grouped' ? (
        groupedByProject.length === 0 ? (
          <div className="tile py-14 text-center text-sm text-[#8A8780]">
            No tasks match your current filters.
          </div>
        ) : (
          <div className="space-y-4">
            {groupedByProject.map((group) => {
              const vMeta = VERTICAL_META[group.vertical] ?? VERTICAL_META.product;
              const doneCount = group.tasks.filter((t) => t.status === 'completed').length;
              return (
                <section key={group.projectId} className="tile overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECEAE4] bg-[#FAF9F6] px-5 py-3.5 dark:border-[#242429] dark:bg-[#17171C]">
                    <Link
                      to={`/projects/${group.projectId}`}
                      className="group flex min-w-0 items-center gap-2.5"
                    >
                      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${vMeta.dot}`} />
                      <h2 className="truncate text-[14.5px] font-semibold text-[#18181B] transition group-hover:text-teal-700 dark:text-[#F4F4F5] dark:group-hover:text-teal-400">
                        {group.name}
                      </h2>
                      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#9A9790] transition group-hover:text-teal-600" />
                      <span className="rounded-md bg-[#ECEAE4] px-2 py-0.5 text-[11px] font-medium text-[#66635D] tabular-nums dark:bg-[#23232A] dark:text-zinc-300">
                        {doneCount}/{group.tasks.length} done
                      </span>
                    </Link>

                    <div className="flex items-center gap-2">
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => onOpenNewTask(group.projectId)}
                          className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-[#66635D] transition hover:bg-[#ECEAE4] hover:text-[#18181B] dark:text-[#9A9AA3] dark:hover:bg-[#23232A] dark:hover:text-white"
                        >
                          <Plus className="h-3 w-3" /> Add task
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="divide-y divide-[#ECEAE4] dark:divide-[#242429]">
                    {group.tasks.map((task) => {
                      const isDone = task.status === 'completed';
                      const dueChip = getDueChip(task.due_date, task.status);
                      const isCollab =
                        currentEmployeeId !== null &&
                        task.collaborators?.some((c) => c.id === currentEmployeeId);
                      const canChangeStatus =
                        canManage ||
                        (currentEmployeeId !== null && task.assignee_id === currentEmployeeId) ||
                        isCollab;

                      return (
                        <div
                          key={task.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 transition hover:bg-[#FAF9F6] dark:hover:bg-[#19191F]"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            <button
                              type="button"
                              disabled={!canChangeStatus}
                              onClick={() =>
                                canChangeStatus &&
                                handleInlineUpdate(task, { status: isDone ? 'todo' : 'completed' })
                              }
                              title={canChangeStatus ? (isDone ? 'Reopen task' : 'Mark done') : 'Read-only'}
                              className={`flex shrink-0 items-center justify-center rounded-full border transition disabled:cursor-default disabled:opacity-60 ${
                                isDone
                                  ? 'border-emerald-500 bg-emerald-500 text-white'
                                  : 'border-slate-300 hover:border-emerald-500 dark:border-slate-600 dark:hover:border-emerald-400'
                              }`}
                              style={{ width: 17, height: 17 }}
                            >
                              {isDone && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                            </button>

                            <button
                              type="button"
                              onClick={() => onSelectTask(task)}
                              className={`min-w-0 flex-1 truncate text-left text-[13.5px] font-medium transition hover:text-teal-700 dark:hover:text-teal-400 ${
                                isDone
                                  ? 'text-[#8A8780] line-through'
                                  : 'text-[#18181B] dark:text-[#F4F4F5]'
                              }`}
                            >
                              {task.title}
                            </button>
                          </div>

                          <div className="flex shrink-0 flex-wrap items-center gap-3">
                            <span className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${STATUS_META[task.status].badge}`}>
                              {STATUS_META[task.status].label}
                            </span>
                            <PriorityPill priority={task.priority} />
                            <div className="flex w-32 items-center gap-1.5">
                              <Avatar name={task.assignee_name} size="xs" />
                              <span className="truncate text-xs text-[#6B6862] dark:text-[#9A9AA3]">
                                {task.assignee_name ?? 'Open'}
                              </span>
                            </div>
                            <span className={`w-16 text-right text-[11px] tabular-nums ${dueChip.cls}`}>
                              {dueChip.label}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )
      ) : view === 'board' ? (
        <TaskBoardView
          tasks={tasks}
          canManage={canManage}
          currentEmployeeId={currentEmployeeId}
          onMoveStatus={(task, status) => handleInlineUpdate(task, { status })}
          onAssignEmployee={(task, employeeId) => {
            if (!canManage) return;
            const emp = employees.find((e) => e.id === employeeId);
            const previousAssigneeId = task.assignee_id;
            const previousName = task.assignee_name;
            handleInlineUpdate(task, { assignee_id: employeeId });
            if (emp) {
              const msg =
                previousName && previousAssigneeId !== employeeId
                  ? `Owner: ${previousName} → ${emp.name}`
                  : `Assigned to ${emp.name}`;
              showToast(msg, 'success', {
                actionLabel: previousAssigneeId !== employeeId ? 'Undo' : undefined,
                onAction:
                  previousAssigneeId !== employeeId
                    ? () => handleInlineUpdate(task, { assignee_id: previousAssigneeId })
                    : undefined,
              });
            }
          }}
          onSelectTask={onSelectTask}
          onQuickAdd={canManage ? (status) => onOpenNewTask(projectFilter ? Number(projectFilter) : undefined, status) : undefined}
        />
      ) : (
        <TaskListView
          tasks={tasks}
          employees={employees}
          canManage={canManage}
          currentEmployeeId={currentEmployeeId}
          showProjectColumn
          onInlineUpdate={handleInlineUpdate}
          onBulkUpdate={canManage ? handleBulkUpdate : undefined}
          onBulkDelete={canManage ? handleBulkDelete : undefined}
          onSelectTask={onSelectTask}
          onDeleteTask={(task) => onDeleteTask(task, fetchTasks)}
        />
      )}
    </div>
  );
}

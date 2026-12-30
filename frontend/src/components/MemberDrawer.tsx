import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { X, Minus, Plus, Lock, ArrowUpRight, Mail } from 'lucide-react';
import { api, ApiError } from '../api/client';
import { useToast } from '../context/ToastContext';
import type {
  EmployeeProfile,
  Project,
  Task,
  TaskPriority,
  TaskStatus,
} from '../types';
import {
  HEALTH_META,
  PRIORITY_META,
  STATUS_META,
  VERTICAL_META,
  getDueChip,
} from '../utils/format';
import { Avatar, HealthBadge, VerticalBadge } from './Badges';

const ALLOC_STEPS = [25, 50, 75, 100] as const;
const WEIGHT: Record<TaskPriority, number> = { low: 1, medium: 2, high: 3 };

export function MemberDrawer({
  employeeId,
  projects,
  canManage,
  onClose,
  onChanged,
}: {
  employeeId: number | null;
  projects: Project[];
  canManage: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { showToast } = useToast();
  const [profile, setProfile] = useState<EmployeeProfile | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!employeeId) return;
    setLoading(true);
    try {
      setProfile(await api.employees.getProfile(employeeId));
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to load profile', 'error');
    } finally {
      setLoading(false);
    }
  }, [employeeId, showToast]);

  useEffect(() => {
    if (employeeId) load();
    else setProfile(null);
  }, [employeeId, load]);

  useEffect(() => {
    if (!employeeId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [employeeId, onClose]);

  if (!employeeId) return null;

  const adjustCapacity = async (delta: number) => {
    if (!profile || !canManage) return;
    const next = Math.max(1, Math.min(50, profile.employee.capacity_limit + delta));
    if (next === profile.employee.capacity_limit) return;
    try {
      await api.employees.update(profile.employee.id, { capacity_limit: next });
      await load();
      onChanged();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Update failed', 'error');
    }
  };

  const updateAllocation = async (projectId: number, pct: number) => {
    if (!profile || !canManage) return;
    try {
      await api.projects.updateMember(projectId, profile.employee.id, pct);
      await load();
      onChanged();
    } catch {
      showToast('Failed to update allocation', 'error');
    }
  };

  const removeAllocation = async (projectId: number, projectName: string) => {
    if (!profile || !canManage) return;
    try {
      await api.projects.removeMember(projectId, profile.employee.id);
      showToast(`Removed from ${projectName}`, 'info');
      await load();
      onChanged();
    } catch {
      showToast('Remove failed', 'error');
    }
  };

  const addAllocation = async (projectId: number) => {
    if (!profile || !canManage) return;
    try {
      await api.projects.addMember(projectId, profile.employee.id, 50);
      showToast('Added to project (50%)', 'success');
      await load();
      onChanged();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Add failed', 'error');
    }
  };

  const updateTask = async (
    task: Task,
    patch: Partial<{ status: TaskStatus; priority: TaskPriority }>,
  ) => {
    if (!canManage) return;
    try {
      await api.tasks.update(task.id, patch);
      await load();
      onChanged();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Task update failed', 'error');
    }
  };

  const emp = profile?.employee;
  const hMeta = emp ? HEALTH_META[emp.workload_status] : null;
  const loadPct = emp
    ? Math.min(100, (emp.active_load_points / Math.max(emp.capacity_limit, emp.active_load_points, 1)) * 100)
    : 0;
  const availableProjects = profile
    ? projects.filter(
        (p) =>
          p.status === 'active' &&
          !profile.allocations.some((a) => a.project_id === p.id),
      )
    : [];

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/35 backdrop-blur-[2px]" onClick={onClose} />
      <aside className="relative flex h-full w-full max-w-xl animate-slide-r flex-col border-l border-[#E6E4DE] bg-white shadow-elevated dark:border-[#26262B] dark:bg-[#131316] dark:shadow-elevated-dark">
        {/* Top Bar */}
        <div className="flex items-center justify-between border-b border-[#E6E4DE] px-6 py-4 dark:border-[#26262B]">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-medium text-[#6B6862] dark:text-[#9A9AA3]">
              Member profile
            </span>
            {!canManage && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#ECEAE4] px-2 py-0.5 text-[11px] font-medium text-[#5C5A55] dark:bg-[#222228] dark:text-zinc-300">
                <Lock className="h-3 w-3" /> View only
              </span>
            )}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="icon-btn">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {loading && !profile ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-16 rounded-xl bg-zinc-200/70 dark:bg-zinc-800/60" />
              <div className="h-28 rounded-xl bg-zinc-200/70 dark:bg-zinc-800/60" />
              <div className="h-48 rounded-xl bg-zinc-200/70 dark:bg-zinc-800/60" />
            </div>
          ) : profile && emp && hMeta ? (
            <div className="space-y-7">
              {/* Identity Header */}
              <div className="flex items-start gap-4">
                <Avatar name={emp.name} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-xl font-semibold tracking-[-0.02em] text-[#18181B] dark:text-[#F4F4F5]">
                      {emp.name}
                    </h2>
                    <VerticalBadge vertical={emp.vertical} />
                  </div>
                  <p className="mt-0.5 text-sm text-[#6B6862] dark:text-[#9A9AA3]">{emp.role}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-[#8A8780] dark:text-[#71717A]">
                    <Mail className="h-3.5 w-3.5" /> {emp.email}
                  </p>
                </div>
              </div>

              {/* 3 Calm KPI Metrics */}
              <div className="grid grid-cols-3 divide-x divide-[#E6E4DE] rounded-xl border border-[#E6E4DE] bg-[#FAF9F6] py-4 dark:divide-[#26262B] dark:border-[#26262B] dark:bg-[#19191D]">
                <div className="px-4 text-center">
                  <p className="text-2xl font-semibold text-[#18181B] tabular-nums dark:text-white">
                    {profile.allocations.length}
                  </p>
                  <p className="text-xs text-[#8A8780] dark:text-[#7E7E87]">Projects</p>
                </div>
                <div className="px-4 text-center">
                  <p
                    className={`text-2xl font-semibold tabular-nums ${
                      emp.allocated_percent > 100
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-[#18181B] dark:text-white'
                    }`}
                  >
                    {emp.allocated_percent}%
                  </p>
                  <p className="text-xs text-[#8A8780] dark:text-[#7E7E87]">Allocated</p>
                </div>
                <div className="px-4 text-center">
                  <p className="text-2xl font-semibold text-[#18181B] tabular-nums dark:text-white">
                    {profile.efficiency_percent}%
                  </p>
                  <p className="text-xs text-[#8A8780] dark:text-[#7E7E87]">Tasks done</p>
                </div>
              </div>

              {/* Workload & Efficiency Block (Explains Max Load clearly + live controls for Managers!) */}
              <section className="rounded-xl border border-[#E6E4DE] p-5 dark:border-[#26262B]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                      Workload & efficiency
                    </h3>
                    <p className="mt-0.5 text-xs text-[#8A8780] dark:text-[#7E7E87] tabular-nums">
                      {profile.high_active_count} High (×3) · {profile.medium_active_count} Med (×2) · {profile.low_active_count} Low (×1)
                    </p>
                  </div>
                  <HealthBadge health={emp.workload_status} />
                </div>

                <div className="mt-4 flex items-center justify-between gap-4">
                  <div className="flex-1">
                    <div className="mb-1.5 flex items-center justify-between text-xs tabular-nums">
                      <span className="font-medium text-[#3F3E3A] dark:text-zinc-200">
                        Active load: {emp.active_load_points} / {emp.capacity_limit} pts
                      </span>
                      <span className="text-[#8A8780] dark:text-[#7E7E87]">
                        {Math.round((emp.active_load_points / Math.max(emp.capacity_limit, 1)) * 100)}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#EEECE7] dark:bg-[#232328]">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${hMeta.bar}`}
                        style={{ width: `${emp.active_load_points > 0 ? Math.max(loadPct, 6) : 0}%` }}
                      />
                    </div>
                  </div>

                  {canManage && (
                    <div className="flex shrink-0 flex-col items-end">
                      <span className="mb-1 text-[10px] font-medium text-[#8A8780]">
                        Max pts
                      </span>
                      <div className="inline-flex items-center rounded-lg border border-[#E2DFD9] bg-[#FAF9F6] dark:border-[#2C2C32] dark:bg-[#1C1C21]">
                        <button
                          type="button"
                          onClick={() => adjustCapacity(-1)}
                          aria-label="Decrease max load"
                          className="px-2 py-1 text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-300 dark:hover:bg-zinc-700"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-7 text-center text-xs font-semibold tabular-nums text-[#18181B] dark:text-white">
                          {emp.capacity_limit}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustCapacity(1)}
                          aria-label="Increase max load"
                          className="px-2 py-1 text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-300 dark:hover:bg-zinc-700"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-4 border-t border-[#ECEAE4] pt-3.5 dark:border-[#242429]">
                  <div className="mb-1.5 flex items-center justify-between text-xs tabular-nums">
                    <span className="text-[#6B6862] dark:text-[#9A9AA3]">Completion efficiency</span>
                    <span className="font-medium text-[#18181B] dark:text-white">
                      {emp.completed_task_count} of {emp.completed_task_count + emp.active_task_count} tasks done
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EEECE7] dark:bg-[#232328]">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                      style={{ width: `${profile.efficiency_percent}%` }}
                    />
                  </div>
                </div>
              </section>

              {/* Projects & Allocations */}
              <section>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                    Projects ({profile.allocations.length})
                  </h3>
                </div>

                {profile.allocations.length === 0 ? (
                  <p className="tonal px-4 py-5 text-center text-sm text-[#8A8780]">
                    Not allocated to any projects yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[#ECEAE4] rounded-xl border border-[#E6E4DE] px-4 dark:divide-[#242429] dark:border-[#26262B]">
                    {profile.allocations.map((alloc) => {
                      const vMeta = VERTICAL_META[alloc.vertical] ?? VERTICAL_META.product;
                      return (
                        <div key={alloc.project_id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                          <Link
                            to={`/projects/${alloc.project_id}`}
                            onClick={onClose}
                            className="group flex min-w-0 items-center gap-2.5"
                          >
                            <span className={`h-2 w-2 shrink-0 rounded-full ${vMeta.dot}`} />
                            <span className="truncate text-sm font-medium text-[#18181B] group-hover:text-teal-700 dark:text-[#F4F4F5] dark:group-hover:text-teal-400">
                              {alloc.project_name}
                            </span>
                            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#A09D96]" />
                          </Link>

                          <div className="flex items-center gap-1.5">
                            {canManage ? (
                              <>
                                <div className="inline-flex rounded-lg bg-[#F4F3EF] p-0.5 dark:bg-[#1D1D23]">
                                  {ALLOC_STEPS.map((step) => (
                                    <button
                                      key={step}
                                      type="button"
                                      onClick={() => alloc.allocation_percent !== step && updateAllocation(alloc.project_id, step)}
                                      className={`rounded-md px-2 py-0.5 text-[11px] font-medium tabular-nums transition ${
                                        alloc.allocation_percent === step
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
                                  onClick={() => removeAllocation(alloc.project_id, alloc.project_name)}
                                  aria-label={`Remove from ${alloc.project_name}`}
                                  className="icon-btn hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </>
                            ) : (
                              <span className="rounded-md bg-[#F4F3EF] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#3F3E3A] dark:bg-[#222228] dark:text-zinc-200">
                                {alloc.allocation_percent}%
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {canManage && availableProjects.length > 0 && (
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (!e.target.value) return;
                      addAllocation(Number(e.target.value));
                      e.target.value = '';
                    }}
                    className="field mt-2.5 py-2 text-[13px]"
                  >
                    <option value="">+ Assign to another project...</option>
                    {availableProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({VERTICAL_META[p.vertical].label})
                      </option>
                    ))}
                  </select>
                )}
              </section>

              {/* Assigned Tasks — Grouped under parent Project */}
              <section>
                <h3 className="mb-3 text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  Tasks by project ({profile.tasks.length})
                </h3>

                {profile.tasks.length === 0 ? (
                  <p className="tonal px-4 py-5 text-center text-sm text-[#8A8780]">
                    No tasks assigned.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {Array.from(
                      profile.tasks.reduce((map, task) => {
                        const group = map.get(task.project_id) ?? {
                          projectId: task.project_id,
                          projectName: task.project_name,
                          vertical: task.project_vertical,
                          tasks: [] as Task[],
                        };
                        group.tasks.push(task);
                        map.set(task.project_id, group);
                        return map;
                      }, new Map<number, { projectId: number; projectName: string; vertical: Task['project_vertical']; tasks: Task[] }>()).values(),
                    ).map((group) => {
                      const vMeta = VERTICAL_META[group.vertical] ?? VERTICAL_META.product;
                      return (
                        <div
                          key={group.projectId}
                          className="overflow-hidden rounded-xl border border-[#E6E4DE] dark:border-[#26262B]"
                        >
                          <Link
                            to={`/projects/${group.projectId}`}
                            onClick={onClose}
                            className="flex items-center justify-between border-b border-[#ECEAE4] bg-[#FAF9F6] px-4 py-2.5 text-xs font-semibold text-[#18181B] transition hover:text-teal-700 dark:border-[#242429] dark:bg-[#19191E] dark:text-[#F4F4F5] dark:hover:text-teal-400"
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${vMeta.dot}`} />
                              <span className="truncate">{group.projectName}</span>
                            </span>
                            <span className="shrink-0 tabular-nums text-[#8A8780]">
                              {group.tasks.length} task{group.tasks.length === 1 ? '' : 's'} →
                            </span>
                          </Link>

                          <div className="divide-y divide-[#ECEAE4] px-4 dark:divide-[#242429]">
                            {group.tasks.map((task) => {
                              const due = getDueChip(task.due_date, task.status);
                              const isDone = task.status === 'completed';
                              return (
                                <div key={task.id} className="space-y-2 py-3">
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                      <Link
                                        to={`/projects/${task.project_id}/tasks/${task.id}`}
                                        onClick={onClose}
                                        className={`block text-sm font-medium transition hover:text-teal-700 dark:hover:text-teal-400 ${
                                          isDone
                                            ? 'text-[#8A8780] line-through'
                                            : 'text-[#18181B] dark:text-[#F4F4F5]'
                                        }`}
                                      >
                                        {task.title}
                                      </Link>
                                      <p className={`mt-0.5 text-xs ${due.cls}`}>{due.label}</p>
                                    </div>
                                    <span className="shrink-0 rounded-md bg-[#F4F3EF] px-2 py-0.5 text-[11px] font-medium text-[#6B6862] tabular-nums dark:bg-[#222228] dark:text-zinc-300">
                                      {WEIGHT[task.priority]} pt{WEIGHT[task.priority] === 1 ? '' : 's'}
                                    </span>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2">
                                    {canManage ? (
                                      <>
                                        <select
                                          value={task.status}
                                          onChange={(e) => updateTask(task, { status: e.target.value as TaskStatus })}
                                          className={`rounded-md border px-2 py-0.5 text-xs font-medium ${STATUS_META[task.status].selectCls}`}
                                        >
                                          <option value="todo">Todo</option>
                                          <option value="in_progress">In Progress</option>
                        <option value="review">Review</option>
                                          <option value="completed">Done</option>
                                        </select>
                                        <select
                                          value={task.priority}
                                          onChange={(e) => updateTask(task, { priority: e.target.value as TaskPriority })}
                                          className={`rounded-md border px-2 py-0.5 text-xs font-medium ${PRIORITY_META[task.priority].selectCls}`}
                                        >
                                          <option value="low">Low (1 pt)</option>
                                          <option value="medium">Med (2 pts)</option>
                                          <option value="high">High (3 pts)</option>
                                        </select>
                                      </>
                                    ) : (
                                      <>
                                        <span className={`rounded-md border px-2 py-0.5 text-xs font-medium ${STATUS_META[task.status].badge}`}>
                                          {STATUS_META[task.status].label}
                                        </span>
                                        <span className={`rounded-md border px-2 py-0.5 text-xs font-medium ${PRIORITY_META[task.priority].badge}`}>
                                          {PRIORITY_META[task.priority].label}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          ) : null}
        </div>
      </aside>
    </div>
  );
}

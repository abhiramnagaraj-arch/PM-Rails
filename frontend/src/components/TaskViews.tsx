import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  Plus,
  Trash2,
  ArrowRight,
  UserPlus,
  Pencil,
  X,
} from 'lucide-react';
import type { Employee, Task, TaskPriority, TaskStatus } from '../types';
import {
  PRIORITY_META,
  STATUS_META,
  VERTICAL_META,
  getDueChip,
} from '../utils/format';
import { Avatar, AvatarStack, PriorityPill } from './Badges';
import { EMPLOYEE_DRAG_MIME } from './CrewStrip';

export const TASK_DRAG_MIME = 'application/x-avancerpi-task';
const COLUMNS: TaskStatus[] = ['todo', 'in_progress', 'review', 'completed'];
const PRIORITY_POINTS: Record<TaskPriority, number> = { high: 3, medium: 2, low: 1 };

export function TaskBoardView({
  tasks,
  canManage = true,
  currentEmployeeId = null,
  onMoveStatus,
  onMoveCard,
  onAssignEmployee,
  onSelectTask,
  onQuickAdd,
}: {
  tasks: Task[];
  canManage?: boolean;
  currentEmployeeId?: number | null;
  onMoveStatus: (task: Task, newStatus: TaskStatus) => void;
  onMoveCard?: (task: Task, newStatus: TaskStatus, boardPosition: number) => void;
  onAssignEmployee: (task: Task, employeeId: number) => void;
  onSelectTask: (task: Task) => void;
  onQuickAdd?: (status: TaskStatus) => void;
}) {
  const [draggingTaskId, setDraggingTaskId] = useState<number | null>(null);
  const [hoverCol, setHoverCol] = useState<TaskStatus | null>(null);
  const [hoverCardId, setHoverCardId] = useState<number | null>(null);
  const [dropBeforeTaskId, setDropBeforeTaskId] = useState<number | null>(null);

  const grouped = COLUMNS.reduce<Record<TaskStatus, Task[]>>(
    (acc, status) => {
      acc[status] = tasks
        .filter((t) => t.status === status)
        .sort((a, b) => (a.board_position ?? 0) - (b.board_position ?? 0));
      return acc;
    },
    { todo: [], in_progress: [], review: [], completed: [] },
  );

  const nextStatus: Record<TaskStatus, TaskStatus | null> = {
    todo: 'in_progress',
    in_progress: 'review',
    review: 'completed',
    completed: null,
  };

  const canMoveTask = (task: Task) =>
    canManage ||
    (currentEmployeeId !== null && task.assignee_id === currentEmployeeId) ||
    Boolean(task.collaborators?.some((c) => c.id === currentEmployeeId));

  const performDrop = (taskIdStr: string, targetStatus: TaskStatus, targetIndex: number) => {
    setHoverCol(null);
    setDropBeforeTaskId(null);
    const task = tasks.find((t) => t.id === Number(taskIdStr));
    setDraggingTaskId(null);
    if (!task || !canMoveTask(task)) return;

    if (onMoveCard) {
      if (task.status === targetStatus && (task.board_position ?? 0) === targetIndex) return;
      onMoveCard(task, targetStatus, targetIndex);
    } else if (task.status !== targetStatus) {
      onMoveStatus(task, targetStatus);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-4">
      {COLUMNS.map((status) => {
        const meta = STATUS_META[status];
        const colTasks = grouped[status];
        const isColOver = hoverCol === status;
        const colPoints = colTasks.reduce((sum, t) => sum + (PRIORITY_POINTS[t.priority] ?? 1), 0);

        return (
          <div
            key={status}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes(TASK_DRAG_MIME)) {
                e.preventDefault();
                setHoverCol(status);
              }
            }}
            onDragLeave={() => {
              setHoverCol((c) => (c === status ? null : c));
              setDropBeforeTaskId(null);
            }}
            onDrop={(e) => {
              const taskIdStr = e.dataTransfer.getData(TASK_DRAG_MIME);
              if (!taskIdStr) return;
              performDrop(taskIdStr, status, colTasks.length);
            }}
            className={`flex min-h-[360px] flex-col rounded-2xl p-3 transition-all duration-150 ${
              isColOver
                ? 'bg-teal-500/[0.10] ring-2 ring-teal-500/60'
                : `${meta.dropBg}`
            }`}
          >
            <div className="mb-3 flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <span className={`h-2.5 w-2.5 rounded-full ${meta.dot}`} />
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                  {meta.label}
                </h3>
                <span className="rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-bold text-slate-700 shadow-sm tabular-nums dark:bg-[#1a2234] dark:text-slate-200">
                  {colTasks.length}
                </span>
                {status !== 'completed' && colPoints > 0 && (
                  <span className="text-[10px] font-semibold text-slate-400 tabular-nums">
                    {colPoints} pts
                  </span>
                )}
              </div>
              {onQuickAdd && (
                <button
                  type="button"
                  onClick={() => onQuickAdd(status)}
                  aria-label={`Add task to ${meta.label}`}
                  title={`Add to ${meta.label}`}
                  className="icon-btn bg-white/80 dark:bg-[#1a2234]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-1 flex-col gap-2.5">
              {colTasks.length === 0 && (
                <div className="flex flex-1 items-center justify-center rounded-2xl border border-dashed border-slate-300/90 py-10 text-xs font-medium text-slate-400 dark:border-slate-700">
                  Drop task here
                </div>
              )}

              {colTasks.map((task, idx) => {
                const vMeta = VERTICAL_META[task.project_vertical] ?? VERTICAL_META.product;
                const dueChip = getDueChip(task.due_date, task.status);
                const next = nextStatus[task.status];
                const isCardTarget = hoverCardId === task.id;
                const showInsertLine = dropBeforeTaskId === task.id && draggingTaskId !== task.id;
                const isDone = task.status === 'completed';
                const canChangeStatus = canMoveTask(task);

                return (
                  <div
                    key={task.id}
                    draggable={canChangeStatus}
                    onDragStart={(e) => {
                      if (!canChangeStatus) return;
                      e.dataTransfer.setData(TASK_DRAG_MIME, String(task.id));
                      e.dataTransfer.effectAllowed = 'move';
                      setDraggingTaskId(task.id);
                    }}
                    onDragEnd={() => {
                      setDraggingTaskId(null);
                      setHoverCol(null);
                      setDropBeforeTaskId(null);
                    }}
                    onDragOver={(e) => {
                      if (e.dataTransfer.types.includes(TASK_DRAG_MIME)) {
                        e.preventDefault();
                        e.stopPropagation();
                        setHoverCol(status);
                        setDropBeforeTaskId(task.id);
                      } else if (canManage && e.dataTransfer.types.includes(EMPLOYEE_DRAG_MIME)) {
                        e.preventDefault();
                        e.stopPropagation();
                        setHoverCardId(task.id);
                      }
                    }}
                    onDragLeave={() => {
                      setHoverCardId((id) => (id === task.id ? null : id));
                      setDropBeforeTaskId((id) => (id === task.id ? null : id));
                    }}
                    onDrop={(e) => {
                      const taskIdStr = e.dataTransfer.getData(TASK_DRAG_MIME);
                      if (taskIdStr) {
                        e.preventDefault();
                        e.stopPropagation();
                        performDrop(taskIdStr, status, idx);
                        return;
                      }
                      if (!canManage) return;
                      const empIdStr = e.dataTransfer.getData(EMPLOYEE_DRAG_MIME);
                      if (!empIdStr) return;
                      e.preventDefault();
                      e.stopPropagation();
                      setHoverCardId(null);
                      onAssignEmployee(task, Number(empIdStr));
                    }}
                    className={`tile tile-hover group relative overflow-hidden p-3.5 transition-all ${
                      canChangeStatus ? 'cursor-grab active:cursor-grabbing' : ''
                    } ${
                      draggingTaskId === task.id ? 'scale-[0.97] opacity-40' : ''
                    } ${
                      isCardTarget
                        ? 'scale-[1.02] ring-2 ring-teal-500'
                        : showInsertLine
                          ? 'border-t-2 border-t-teal-500'
                          : ''
                    }`}
                  >
                    <span className={`absolute bottom-0 left-0 top-0 w-1 ${vMeta.bar}`} />

                    {isCardTarget && (
                      <div className="mb-2 inline-flex items-center gap-1 rounded-full bg-teal-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        <UserPlus className="h-3 w-3" />
                        Drop to assign
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pl-1.5">
                      <Link
                        to={`/projects/${task.project_id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="truncate text-[10px] font-bold uppercase tracking-wider text-slate-500 transition hover:text-teal-600 hover:underline dark:text-slate-400 dark:hover:text-teal-400"
                      >
                        {task.project_name}
                      </Link>
                      <div className="flex shrink-0 items-center gap-1">
                        {task.task_type && task.task_type !== 'standard' && (
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${
                              task.task_type === 'escalation'
                                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                            }`}
                          >
                            {task.task_type === 'escalation' ? 'Esc' : 'Enh'}
                          </span>
                        )}
                        {!canManage && currentEmployeeId !== null && task.assignee_id === currentEmployeeId && (
                          <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                            Yours
                          </span>
                        )}
                        <PriorityPill priority={task.priority} />
                      </div>
                    </div>

                    <div className="mt-2 flex items-start gap-2.5 pl-1.5">
                      {/* One-Click Done Checkbox (only when allowed) */}
                      <button
                        type="button"
                        disabled={!canChangeStatus}
                        onClick={() => canChangeStatus && onMoveStatus(task, isDone ? 'todo' : 'completed')}
                        title={canChangeStatus ? (isDone ? 'Reopen task' : 'Mark done') : 'Read-only'}
                        className={`mt-0.5 flex shrink-0 items-center justify-center rounded-full border transition disabled:cursor-default disabled:opacity-60 ${
                          isDone
                            ? 'border-emerald-500 bg-emerald-500 text-white'
                            : 'border-slate-300 hover:border-emerald-500 dark:border-slate-600 dark:hover:border-emerald-400'
                        }`}
                        style={{ width: 18, height: 18 }}
                      >
                        {isDone && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => onSelectTask(task)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p
                          className={`text-[13px] font-semibold leading-snug transition group-hover:text-teal-600 dark:group-hover:text-teal-300 ${
                            isDone
                              ? 'text-slate-400 line-through'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {task.title}
                        </p>
                      </button>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-200/70 pl-1.5 pt-2.5 dark:border-slate-800/80">
                      <div className="flex min-w-0 items-center gap-2">
                        {task.collaborators && task.collaborators.length > 0 ? (
                          <AvatarStack
                            members={[
                              ...(task.assignee_id && task.assignee_name
                                ? [{ id: task.assignee_id, name: task.assignee_name }]
                                : []),
                              ...task.collaborators.map((c) => ({ id: c.id, name: c.name })),
                            ]}
                            max={3}
                          />
                        ) : (
                          <>
                            <Avatar name={task.assignee_name} size="xs" />
                            <span className="truncate text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                              {task.assignee_name ?? 'Open'}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className={`text-[10px] tabular-nums ${dueChip.cls}`}>
                          {dueChip.label}
                        </span>
                        {next && canChangeStatus && (
                          <button
                            type="button"
                            onClick={() => onMoveStatus(task, next)}
                            title={`Move to ${STATUS_META[next].label}`}
                            className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-slate-100 text-slate-700 transition hover:bg-teal-600 hover:text-white dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-teal-500"
                          >
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function TaskListView({
  tasks,
  employees,
  canManage = true,
  currentEmployeeId = null,
  showProjectColumn = true,
  onInlineUpdate,
  onBulkUpdate,
  onBulkDelete,
  onSelectTask,
  onDeleteTask,
}: {
  tasks: Task[];
  employees: Employee[];
  canManage?: boolean;
  currentEmployeeId?: number | null;
  showProjectColumn?: boolean;
  onInlineUpdate: (
    task: Task,
    patch: Partial<{ title: string; status: TaskStatus; priority: TaskPriority; assignee_id: number | null }>,
  ) => void;
  onBulkUpdate?: (
    taskIds: number[],
    patch: Partial<{ status: TaskStatus; priority: TaskPriority; assignee_id: number | null }>,
  ) => Promise<void>;
  onBulkDelete?: (taskIds: number[]) => Promise<void>;
  onSelectTask: (task: Task) => void;
  onDeleteTask: (task: Task) => void;
}) {
  const [hoverRowId, setHoverRowId] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

  const allSelected = tasks.length > 0 && selectedIds.length === tasks.length;

  const toggleOne = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleAll = () => {
    setSelectedIds(allSelected ? [] : tasks.map((t) => t.id));
  };

  const commitInlineTitle = (task: Task) => {
    const trimmed = editingTitle.trim();
    setEditingId(null);
    if (trimmed.length >= 2 && trimmed !== task.title) {
      onInlineUpdate(task, { title: trimmed });
    }
  };

  return (
    <div className="space-y-3">
      <div className="tile overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/90 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-[#0e121b] dark:text-slate-400">
                {canManage && (
                  <th className="w-10 px-4 py-2.5">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleAll}
                      aria-label="Select all tasks"
                      className="h-3.5 w-3.5 cursor-pointer rounded accent-teal-600"
                    />
                  </th>
                )}
                <th className="px-3 py-2.5">Task</th>
                {showProjectColumn && <th className="px-3 py-2.5">Project</th>}
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Priority</th>
                <th className="px-3 py-2.5">Owner</th>
                <th className="px-3 py-2.5">Due</th>
                {canManage && <th className="w-20 px-3 py-2.5 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/70">
              {tasks.map((task) => {
                const vMeta = VERTICAL_META[task.project_vertical] ?? VERTICAL_META.product;
                const dueChip = getDueChip(task.due_date, task.status);
                const isDropTarget = hoverRowId === task.id;
                const isSelected = selectedIds.includes(task.id);
                const isDone = task.status === 'completed';
                const canChangeStatus =
                  canManage ||
                  (currentEmployeeId !== null && task.assignee_id === currentEmployeeId) ||
                  Boolean(task.collaborators?.some((c) => c.id === currentEmployeeId));

                return (
                  <tr
                    key={task.id}
                    onDragOver={(e) => {
                      if (canManage && e.dataTransfer.types.includes(EMPLOYEE_DRAG_MIME)) {
                        e.preventDefault();
                        setHoverRowId(task.id);
                      }
                    }}
                    onDragLeave={() => setHoverRowId((id) => (id === task.id ? null : id))}
                    onDrop={(e) => {
                      if (!canManage) return;
                      const empIdStr = e.dataTransfer.getData(EMPLOYEE_DRAG_MIME);
                      if (!empIdStr) return;
                      e.preventDefault();
                      setHoverRowId(null);
                      onInlineUpdate(task, { assignee_id: Number(empIdStr) });
                    }}
                    className={`transition ${
                      isDropTarget
                        ? 'bg-teal-500/15 ring-1 ring-inset ring-teal-500'
                        : isSelected
                          ? 'bg-teal-500/[0.06] dark:bg-teal-400/[0.08]'
                          : 'hover:bg-slate-50/90 dark:hover:bg-[#171d2c]/70'
                    }`}
                  >
                    {canManage && (
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleOne(task.id)}
                          aria-label={`Select ${task.title}`}
                          className="h-3.5 w-3.5 cursor-pointer rounded accent-teal-600"
                        />
                      </td>
                    )}

                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          disabled={!canChangeStatus}
                          onClick={() => canChangeStatus && onInlineUpdate(task, { status: isDone ? 'todo' : 'completed' })}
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
                        <span className={`h-2 w-2 shrink-0 rounded-full ${vMeta.dot}`} />

                        {editingId === task.id && canManage ? (
                          <input
                            autoFocus
                            value={editingTitle}
                            onChange={(e) => setEditingTitle(e.target.value)}
                            onBlur={() => commitInlineTitle(task)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitInlineTitle(task);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            className="field py-1 text-xs font-semibold"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => onSelectTask(task)}
                            onDoubleClick={() => {
                              if (!canManage) return;
                              setEditingId(task.id);
                              setEditingTitle(task.title);
                            }}
                            className={`text-left text-[13px] font-semibold transition hover:text-teal-600 dark:hover:text-teal-300 ${
                              isDone
                                ? 'text-slate-400 line-through'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {task.title}
                          </button>
                        )}
                        {!canManage && currentEmployeeId !== null && task.assignee_id === currentEmployeeId && (
                          <span className="shrink-0 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                            Yours
                          </span>
                        )}
                      </div>
                    </td>

                    {showProjectColumn && (
                      <td className="px-3 py-3">
                        <Link
                          to={`/projects/${task.project_id}`}
                          className="inline-flex max-w-[160px] truncate rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 transition hover:bg-teal-500/15 hover:text-teal-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:text-teal-300"
                        >
                          {task.project_name}
                        </Link>
                      </td>
                    )}

                    <td className="px-3 py-3">
                      <select
                        disabled={!canChangeStatus}
                        value={task.status}
                        onChange={(e) =>
                          onInlineUpdate(task, { status: e.target.value as TaskStatus })
                        }
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold disabled:cursor-default disabled:opacity-75 ${STATUS_META[task.status].selectCls} ${canChangeStatus ? 'cursor-pointer' : ''}`}
                      >
                        <option value="todo">Todo</option>
                        <option value="in_progress">In Progress</option>
                <option value="review">Review</option>
                        <option value="completed">Done</option>
                      </select>
                    </td>

                    <td className="px-3 py-3">
                      <select
                        disabled={!canManage}
                        value={task.priority}
                        onChange={(e) =>
                          onInlineUpdate(task, { priority: e.target.value as TaskPriority })
                        }
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold disabled:cursor-default disabled:opacity-75 ${PRIORITY_META[task.priority].selectCls} ${canManage ? 'cursor-pointer' : ''}`}
                      >
                        <option value="low">Low</option>
                        <option value="medium">Med</option>
                        <option value="high">High</option>
                      </select>
                    </td>

                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2">
                        <Avatar name={task.assignee_name} size="xs" />
                        {canManage ? (
                          <select
                            value={task.assignee_id ?? ''}
                            onChange={(e) =>
                              onInlineUpdate(task, {
                                assignee_id: e.target.value ? Number(e.target.value) : null,
                              })
                            }
                            className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-xs font-semibold text-slate-800 hover:border-teal-400 dark:border-slate-700 dark:bg-[#141925] dark:text-slate-100"
                          >
                            <option value="">Unassigned</option>
                            {employees.map((emp) => (
                              <option key={emp.id} value={emp.id}>
                                {emp.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            {task.assignee_name ?? 'Unassigned'}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-3 py-3">
                      <span className={`whitespace-nowrap text-[11px] tabular-nums ${dueChip.cls}`}>
                        {dueChip.label}
                      </span>
                    </td>

                    {canManage && (
                      <td className="px-3 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(task.id);
                              setEditingTitle(task.title);
                            }}
                            aria-label={`Rename ${task.title}`}
                            title="Rename inline"
                            className="icon-btn"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTask(task)}
                            aria-label={`Delete ${task.title}`}
                            title="Delete task"
                            className="icon-btn hover:bg-rose-500/15 hover:text-rose-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Floating Multi-Select Bulk Action Bar */}
      {selectedIds.length > 0 && (onBulkUpdate || onBulkDelete) && (
        <div className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 animate-rise flex-wrap items-center gap-2 rounded-2xl border border-teal-400/50 bg-[#0f131f]/95 px-4 py-2.5 text-xs text-white shadow-elevated-dark backdrop-blur-xl">
          <span className="font-bold text-teal-300 tabular-nums">
            {selectedIds.length} selected
          </span>
          <span className="h-4 w-px bg-slate-700" />
          {onBulkUpdate && (
            <>
              <select
                defaultValue=""
                onChange={async (e) => {
                  const val = e.target.value as TaskStatus;
                  if (!val) return;
                  await onBulkUpdate(selectedIds, { status: val });
                  setSelectedIds([]);
                }}
                className="rounded-lg border border-slate-600 bg-[#1a2234] px-2.5 py-1 text-xs font-semibold text-white"
              >
                <option value="">Set status...</option>
                <option value="todo">Todo</option>
                <option value="in_progress">In Progress</option>
                <option value="review">Review</option>
                <option value="completed">Done</option>
              </select>

              <select
                defaultValue=""
                onChange={async (e) => {
                  const val = e.target.value as TaskPriority;
                  if (!val) return;
                  await onBulkUpdate(selectedIds, { priority: val });
                  setSelectedIds([]);
                }}
                className="rounded-lg border border-slate-600 bg-[#1a2234] px-2.5 py-1 text-xs font-semibold text-white"
              >
                <option value="">Set priority...</option>
                <option value="high">High</option>
                <option value="medium">Med</option>
                <option value="low">Low</option>
              </select>

              <select
                defaultValue=""
                onChange={async (e) => {
                  const val = e.target.value;
                  if (!val) return;
                  await onBulkUpdate(selectedIds, {
                    assignee_id: val === 'unassigned' ? null : Number(val),
                  });
                  setSelectedIds([]);
                }}
                className="max-w-[160px] rounded-lg border border-slate-600 bg-[#1a2234] px-2.5 py-1 text-xs font-semibold text-white"
              >
                <option value="">Assign to...</option>
                <option value="unassigned">Unassigned</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name}
                  </option>
                ))}
              </select>
            </>
          )}

          {onBulkDelete && (
            <button
              type="button"
              onClick={async () => {
                await onBulkDelete(selectedIds);
                setSelectedIds([]);
              }}
              className="btn-danger py-1"
            >
              <Trash2 className="h-3 w-3" /> Delete
            </button>
          )}

          <button
            type="button"
            onClick={() => setSelectedIds([])}
            aria-label="Clear selection"
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

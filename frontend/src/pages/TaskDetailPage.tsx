import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Copy, History, Lock, MessageSquare, Send, Trash2, X } from 'lucide-react';
import type { ActivityLog, Employee, Project, Task, TaskComment, TaskPriority, TaskStatus } from '../types';
import { api, ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PRIORITY_META, STATUS_META, VERTICAL_META, formatRelativeTime, getDueChip } from '../utils/format';
import { Avatar, VerticalBadge } from '../components/Badges';
import { MemberDrawer } from '../components/MemberDrawer';
import { AttachmentSection } from '../components/attachments/AttachmentSection';
import { ConfirmDialog } from '../components/Modal';

const WEIGHT: Record<TaskPriority, number> = { low: 1, medium: 2, high: 3 };

export function TaskDetailPage({
  projects,
  employees,
  canManage,
  currentEmployeeId,
  onWorkspaceChange,
}: {
  projects: Project[];
  employees: Employee[];
  canManage: boolean;
  currentEmployeeId: number | null;
  onWorkspaceChange: () => void;
}) {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();
  const { showToast } = useToast();
  const taskId = Number(id);

  const [task, setTask] = useState<Task | null>(null);
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [history, setHistory] = useState<ActivityLog[]>([]);
  const [feedTab, setFeedTab] = useState<'comments' | 'history'>('comments');
  const [commentBody, setCommentBody] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedEmpId, setSelectedEmpId] = useState<number | null>(null);
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Manager edit draft
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [saving, setSaving] = useState(false);

  const loadFeed = useCallback(async () => {
    try {
      const [cList, hList] = await Promise.all([
        api.tasks.listComments(taskId),
        api.tasks.listHistory(taskId, 50),
      ]);
      setComments(cList);
      setHistory(hList);
    } catch {
      // non-fatal; keep existing task overview visible
    }
  }, [taskId]);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [data, cList, hList] = await Promise.all([
        api.tasks.get(taskId),
        api.tasks.listComments(taskId),
        api.tasks.listHistory(taskId, 50),
      ]);
      setTask(data);
      setComments(cList);
      setHistory(hList);
      setTitle(data.title);
      setDescription(data.description ?? '');
      setDueDate(data.due_date ?? '');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Task not found');
    } finally {
      setLoading(false);
    }
  }, [taskId]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !task) {
    return <div className="h-72 rounded-xl bg-zinc-200/70 animate-pulse dark:bg-zinc-800/60" />;
  }

  if (error || !task) {
    return (
      <div className="tile p-12 text-center">
        <p className="text-sm font-medium text-[#18181B] dark:text-white">{error || 'Task not found'}</p>
        <Link to="/projects" className="btn-ghost mt-4 inline-flex">
          <ArrowLeft className="h-4 w-4" /> Back to projects
        </Link>
      </div>
    );
  }

  const isOwner = currentEmployeeId !== null && task.assignee_id === currentEmployeeId;
  const isCollaborator =
    currentEmployeeId !== null && task.collaborators.some((c) => c.id === currentEmployeeId);
  const canChangeStatus = canManage || isOwner || isCollaborator;
  const due = getDueChip(task.due_date, task.status);

  const totalPeople = (task.assignee_id ? 1 : 0) + task.collaborators.length;
  const availableToAdd = employees.filter(
    (e) => e.id !== task.assignee_id && !task.collaborators.some((c) => c.id === e.id),
  );

  const patchTask = async (
    patch: Partial<{
      title: string;
      description: string | null;
      status: TaskStatus;
      priority: TaskPriority;
      assignee_id: number | null;
      due_date: string | null;
    }>,
  ) => {
    try {
      const updated = await api.tasks.update(task.id, patch);
      setTask(updated);
      await loadFeed();
      onWorkspaceChange();
      showToast('Updated', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Update failed', 'error');
    }
  };

  const handlePostComment = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = commentBody.trim();
    if (!cleaned) return;
    setPostingComment(true);
    try {
      const created = await api.tasks.addComment(task.id, cleaned);
      setComments((prev) => [...prev, created]);
      setCommentBody('');
      await loadFeed();
      onWorkspaceChange();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Could not post comment', 'error');
    } finally {
      setPostingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: number) => {
    try {
      await api.tasks.deleteComment(task.id, commentId);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      showToast('Comment removed', 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Could not delete comment', 'error');
    }
  };

  const handleSaveDetails = async (e: FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 2) return;
    setSaving(true);
    try {
      await patchTask({
        title: title.trim(),
        description: description.trim() || null,
        due_date: dueDate || null,
      });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const handleAddCollaborator = async (employeeId: number) => {
    try {
      const updated = await api.tasks.addCollaborator(task.id, employeeId);
      setTask(updated);
      await loadFeed();
      onWorkspaceChange();
      showToast('Added collaborator', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Could not add person', 'error');
    }
  };

  const handleRemoveCollaborator = async (employeeId: number) => {
    try {
      const updated = await api.tasks.removeCollaborator(task.id, employeeId);
      setTask(updated);
      await loadFeed();
      onWorkspaceChange();
      showToast('Removed collaborator', 'info');
    } catch {
      showToast('Remove failed', 'error');
    }
  };

  const handleDuplicate = async () => {
    try {
      const cloned = await api.tasks.create({
        project_id: task.project_id,
        assignee_id: task.assignee_id,
        title: `${task.title} (copy)`,
        description: task.description,
        status: 'todo',
        priority: task.priority,
        due_date: task.due_date,
      });
      showToast('Task duplicated', 'success');
      onWorkspaceChange();
      navigate(`/projects/${cloned.project_id}/tasks/${cloned.id}`);
    } catch {
      showToast('Duplicate failed', 'error');
    }
  };

  return (
    <div className="space-y-6 animate-rise">
      {/* Breadcrumb: Projects / Project / Task */}
      <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-[#6B6862] dark:text-[#9A9AA3]">
        <Link to="/projects" className="inline-flex items-center gap-1.5 hover:text-[#18181B] dark:hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" /> Projects
        </Link>
        <span className="text-[#D4D1C8] dark:text-zinc-600">/</span>
        <Link to={`/projects/${task.project_id}`} className="hover:text-[#18181B] dark:hover:text-white">
          {task.project_name}
        </Link>
        <span className="text-[#D4D1C8] dark:text-zinc-600">/</span>
        <span className="truncate text-[#18181B] dark:text-[#F4F4F5]">{task.title}</span>
      </div>

      {/* Main Overview Card */}
      <section className="tile p-6 sm:p-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <VerticalBadge vertical={task.project_vertical} />
              <span className="rounded-md bg-[#F4F3EF] px-2 py-0.5 text-[11px] font-medium text-[#6B6862] tabular-nums dark:bg-[#222228] dark:text-zinc-300">
                {WEIGHT[task.priority]} pt{WEIGHT[task.priority] === 1 ? '' : 's'}
              </span>
              {!canManage && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#ECEAE4] px-2 py-0.5 text-[11px] font-medium text-[#5C5A55] dark:bg-[#222228] dark:text-zinc-300">
                  <Lock className="h-3 w-3" />
                  {canChangeStatus ? 'Can update status' : 'View only'}
                </span>
              )}
            </div>

            {editing && canManage ? (
              <form onSubmit={handleSaveDetails} className="mt-4 space-y-3">
                <input
                  autoFocus
                  className="field text-lg font-semibold"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
                <textarea
                  className="field min-h-[100px] resize-y"
                  placeholder="Task notes or acceptance criteria..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="date"
                    className="field w-auto text-sm"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                  />
                  <button type="submit" disabled={saving} className="btn-primary">
                    {saving ? 'Saving...' : 'Save'}
                  </button>
                  <button type="button" onClick={() => setEditing(false)} className="btn-ghost">
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <>
                <h1 className="page-title mt-3">{task.title}</h1>
                <p className="page-subtitle max-w-2xl leading-relaxed">
                  {task.description || 'No description added yet.'}
                </p>
              </>
            )}
          </div>

          {canManage && !editing && (
            <div className="flex shrink-0 items-center gap-2">
              <button type="button" onClick={() => setEditing(true)} className="btn-ghost">
                Edit
              </button>
              <button type="button" onClick={handleDuplicate} className="btn-ghost" title="Duplicate task">
                <Copy className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowDelete(true)}
                className="btn-ghost text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* Hairline-divided Task Summary Strip */}
        <div className="mt-6 grid grid-cols-2 gap-4 border-t border-[#ECEAE4] pt-5 sm:grid-cols-4 sm:gap-0 sm:divide-x sm:divide-[#ECEAE4] dark:border-[#242429] dark:sm:divide-[#242429]">
          <div className="sm:pr-5">
            <p className="mb-1.5 text-xs text-[#8A8780] dark:text-[#7E7E87]">Status</p>
            {canChangeStatus ? (
              <select
                value={task.status}
                onChange={(e) => patchTask({ status: e.target.value as TaskStatus })}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium ${STATUS_META[task.status].selectCls}`}
              >
                <option value="todo">Todo</option>
                <option value="in_progress">In Progress</option>
            <option value="review">Review</option>
                <option value="completed">Done</option>
              </select>
            ) : (
              <span className={`inline-block rounded-md border px-2.5 py-1 text-xs font-medium ${STATUS_META[task.status].badge}`}>
                {STATUS_META[task.status].label}
              </span>
            )}
          </div>

          <div className="sm:px-5">
            <p className="mb-1.5 text-xs text-[#8A8780] dark:text-[#7E7E87]">Priority</p>
            {canManage ? (
              <select
                value={task.priority}
                onChange={(e) => patchTask({ priority: e.target.value as TaskPriority })}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium ${PRIORITY_META[task.priority].selectCls}`}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            ) : (
              <span className={`inline-block rounded-md border px-2.5 py-1 text-xs font-medium ${PRIORITY_META[task.priority].badge}`}>
                {PRIORITY_META[task.priority].label}
              </span>
            )}
          </div>

          <div className="sm:px-5">
            <p className="mb-1.5 text-xs text-[#8A8780] dark:text-[#7E7E87]">Due date</p>
            <p className={`text-sm font-medium tabular-nums ${due.cls}`}>{due.label}</p>
          </div>

          <div className="sm:pl-5">
            <p className="mb-1.5 text-xs text-[#8A8780] dark:text-[#7E7E87]">People</p>
            <p className="text-sm font-medium text-[#18181B] tabular-nums dark:text-white">
              {totalPeople} working
            </p>
          </div>
        </div>
      </section>

      {/* People Working on This Task */}
      <section className="tile p-6 sm:p-7">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="section-title">People on this task</h2>
            <p className="mt-0.5 text-xs text-[#8A8780] dark:text-[#7E7E87]">
              Primary owner plus anyone else collaborating
            </p>
          </div>

          {canManage && availableToAdd.length > 0 && (
            <select
              defaultValue=""
              onChange={(e) => {
                if (!e.target.value) return;
                handleAddCollaborator(Number(e.target.value));
                e.target.value = '';
              }}
              className="field w-auto min-w-[230px] py-2 text-[13px]"
            >
              <option value="">+ Add collaborator...</option>
              {availableToAdd.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} · {emp.role}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="divide-y divide-[#ECEAE4] dark:divide-[#242429]">
          {/* Primary Owner Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0">
            <div className="flex min-w-0 items-center gap-3">
              <Avatar name={task.assignee_name} size="md" />
              <div className="min-w-0">
                {task.assignee_id ? (
                  <button
                    type="button"
                    onClick={() => setSelectedEmpId(task.assignee_id)}
                    className="truncate text-sm font-medium text-[#18181B] hover:text-teal-700 dark:text-[#F4F4F5] dark:hover:text-teal-400"
                  >
                    {task.assignee_name}
                  </button>
                ) : (
                  <p className="text-sm font-medium text-[#8A8780]">Unassigned</p>
                )}
                <p className="truncate text-xs text-[#8A8780] dark:text-[#7E7E87]">
                  {task.assignee_role || 'No primary owner set'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="rounded-md bg-[#ECEAE4] px-2.5 py-0.5 text-[11px] font-medium text-[#3F3E3A] dark:bg-[#222228] dark:text-zinc-200">
                Owner
              </span>
              {canManage && (
                <select
                  aria-label="Change owner"
                  value={task.assignee_id ?? ''}
                  onChange={(e) =>
                    patchTask({ assignee_id: e.target.value ? Number(e.target.value) : null })
                  }
                  className="field w-auto py-1 text-xs"
                >
                  <option value="">Unassigned</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Collaborators */}
          {task.collaborators.map((collab) => {
            const vMeta = VERTICAL_META[collab.vertical] ?? VERTICAL_META.product;
            return (
              <div key={collab.id} className="flex items-center justify-between gap-3 py-3.5 last:pb-0">
                <button
                  type="button"
                  onClick={() => setSelectedEmpId(collab.id)}
                  className="group flex min-w-0 items-center gap-3 text-left"
                >
                  <Avatar name={collab.name} size="md" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-[#18181B] group-hover:text-teal-700 dark:text-[#F4F4F5] dark:group-hover:text-teal-400">
                        {collab.name}
                      </span>
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${vMeta.dot}`} />
                    </div>
                    <p className="truncate text-xs text-[#8A8780] dark:text-[#7E7E87]">
                      {collab.role}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-[#F4F3EF] px-2.5 py-0.5 text-[11px] font-medium text-[#6B6862] dark:bg-[#1D1D23] dark:text-zinc-300">
                    Collaborator
                  </span>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => handleRemoveCollaborator(collab.id)}
                      aria-label={`Remove ${collab.name}`}
                      className="icon-btn hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Attachments */}
      <AttachmentSection
        scope="task"
        entityId={task.id}
        canUpload={canManage || canChangeStatus}
        canManageAll={canManage}
      />

      {/* Updates & Per-Task History */}
      <section className="tile p-6 sm:p-7">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#ECEAE4] pb-3.5 dark:border-[#242429]">
          <div className="flex items-center gap-1 rounded-lg bg-[#F4F3EF] p-1 dark:bg-[#1A1A20]">
            <button
              type="button"
              onClick={() => setFeedTab('comments')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-medium transition ${
                feedTab === 'comments'
                  ? 'bg-white text-[#18181B] shadow-sm dark:bg-[#26262E] dark:text-white'
                  : 'text-[#6B6862] hover:text-[#18181B] dark:text-[#9A9AA3] dark:hover:text-white'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Comments
              <span className="ml-0.5 tabular-nums text-[11px] opacity-70">{comments.length}</span>
            </button>
            <button
              type="button"
              onClick={() => setFeedTab('history')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-medium transition ${
                feedTab === 'history'
                  ? 'bg-white text-[#18181B] shadow-sm dark:bg-[#26262E] dark:text-white'
                  : 'text-[#6B6862] hover:text-[#18181B] dark:text-[#9A9AA3] dark:hover:text-white'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              History
              <span className="ml-0.5 tabular-nums text-[11px] opacity-70">{history.length}</span>
            </button>
          </div>
          <p className="text-xs text-[#8A8780] dark:text-[#7E7E87]">
            {feedTab === 'comments'
              ? 'Post progress updates or blockers'
              : 'Recorded changes on this task'}
          </p>
        </div>

        {feedTab === 'comments' ? (
          <div className="space-y-5">
            {comments.length === 0 ? (
              <p className="py-4 text-center text-sm text-[#8A8780] dark:text-[#7E7E87]">
                No updates yet. Share a quick status note or blocker below.
              </p>
            ) : (
              <div className="divide-y divide-[#ECEAE4] dark:divide-[#242429]">
                {comments.map((comment) => {
                  const canDelete =
                    canManage || (currentUser !== null && comment.author_user_id === currentUser.id);
                  return (
                    <div key={comment.id} className="group flex items-start gap-3 py-4 first:pt-0">
                      <Avatar name={comment.author_name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex flex-wrap items-baseline gap-2">
                            <span className="text-[13px] font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                              {comment.author_name}
                            </span>
                            <span className="text-[11px] text-[#8A8780] dark:text-[#7E7E87]">
                              {formatRelativeTime(comment.created_at)}
                            </span>
                          </div>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDeleteComment(comment.id)}
                              aria-label="Delete comment"
                              className="icon-btn opacity-0 transition group-hover:opacity-100 focus:opacity-100 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-[13.5px] leading-relaxed text-[#3F3E3A] dark:text-zinc-200">
                          {comment.body}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <form onSubmit={handlePostComment} className="flex flex-col gap-2.5 pt-2 sm:flex-row sm:items-end">
              <textarea
                rows={2}
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault();
                    if (commentBody.trim() && !postingComment) {
                      void handlePostComment(e as unknown as FormEvent);
                    }
                  }
                }}
                placeholder="Write a comment or blocker... (Ctrl+Enter to post)"
                className="field min-h-[68px] flex-1 resize-y text-[13.5px]"
              />
              <button
                type="submit"
                disabled={postingComment || !commentBody.trim()}
                className="btn-primary shrink-0 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {postingComment ? 'Posting...' : 'Post'}
              </button>
            </form>
          </div>
        ) : history.length === 0 ? (
          <p className="py-4 text-center text-sm text-[#8A8780] dark:text-[#7E7E87]">
            No history entries recorded for this task yet.
          </p>
        ) : (
          <ol className="divide-y divide-[#ECEAE4] dark:divide-[#242429]">
            {history.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
                <div className="flex min-w-0 items-start gap-2.5">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-500/80" />
                  <p className="text-[13px] leading-snug text-[#3F3E3A] dark:text-zinc-200">
                    {item.summary}
                  </p>
                </div>
                <span className="shrink-0 text-[11px] tabular-nums text-[#8A8780] dark:text-[#7E7E87]">
                  {formatRelativeTime(item.created_at)}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>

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
            await api.tasks.remove(task.id);
            showToast('Task deleted', 'info');
            onWorkspaceChange();
            navigate(`/projects/${task.project_id}`);
          } finally {
            setDeleting(false);
          }
        }}
        loading={deleting}
        title="Delete task?"
        confirmLabel="Delete"
        message={`"${task.title}" will be permanently removed.`}
      />
    </div>
  );
}

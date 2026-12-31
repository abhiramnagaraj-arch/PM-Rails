import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, History, Lock, MessageSquare, RotateCcw, Send, Trash2, Zap } from 'lucide-react';
import type { ActivityLog, Employee, Issue, IssueComment, IssueSeverity, IssueStatus, Project } from '../types';
import { api, ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatRelativeTime } from '../utils/format';
import { IssueStatusBadge, SeverityBadge } from '../components/issues/IssueBadges';

export function IssueDetailPage({
  projects,
  employees,
  onWorkspaceChange,
}: {
  projects: Project[];
  employees: Employee[];
  onWorkspaceChange: () => void;
}) {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();
  const issueId = Number(id);

  const [issue, setIssue] = useState<Issue | null>(null);
  const [comments, setComments] = useState<IssueComment[]>([]);
  const [history, setHistory] = useState<ActivityLog[]>([]);
  const [feedTab, setFeedTab] = useState<'comments' | 'history'>('comments');
  const [commentBody, setCommentBody] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [iss, coms, hist] = await Promise.all([
        api.issues.get(issueId),
        api.issues.listComments(issueId),
        api.issues.listHistory(issueId),
      ]);
      setIssue(iss);
      setComments(coms);
      setHistory(hist);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Issue not found');
    } finally {
      setLoading(false);
    }
  }, [issueId]);

  useEffect(() => {
    load();
  }, [load]);

  const patchIssue = async (patch: Parameters<typeof api.issues.update>[1]) => {
    if (!issue) return;
    try {
      const updated = await api.issues.update(issue.id, patch);
      setIssue(updated);
      const hist = await api.issues.listHistory(issue.id);
      setHistory(hist);
      showToast('Issue updated', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Update failed', 'error');
    }
  };

  const handleReopen = async () => {
    if (!issue) return;
    try {
      const updated = await api.issues.reopen(issue.id, 'Reopened from issue view');
      setIssue(updated);
      const hist = await api.issues.listHistory(issue.id);
      setHistory(hist);
      showToast('Issue reopened', 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Could not reopen issue', 'error');
    }
  };

  const handlePromote = async () => {
    if (!issue) return;
    try {
      const res = await api.issues.promoteToTask(issue.id);
      setIssue(res.issue);
      showToast('Created linked escalation task!', 'success');
      onWorkspaceChange();
      navigate(`/projects/${res.task.project_id}/tasks/${res.task.id}`);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Could not promote issue', 'error');
    }
  };

  const handleComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!issue || !commentBody.trim()) return;
    try {
      const created = await api.issues.addComment(issue.id, commentBody.trim());
      setComments((prev) => [...prev, created]);
      setCommentBody('');
      const hist = await api.issues.listHistory(issue.id);
      setHistory(hist);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Could not post comment', 'error');
    }
  };

  const handleDeleteIssue = async () => {
    if (!issue || !window.confirm(`Delete issue "${issue.title}"?`)) return;
    try {
      await api.issues.remove(issue.id);
      showToast('Issue deleted', 'info');
      onWorkspaceChange();
      navigate('/issues');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Could not delete issue', 'error');
    }
  };

  const eligibleAssignees = useMemo(() => {
    if (!issue) return [];
    const proj = projects.find((p) => p.id === issue.project_id);
    if (!proj) return employees.filter((e) => e.id === issue.assignee_id);
    const allowedIds = new Set<number>(proj.members.map((m) => m.id));
    if (proj.owner_id != null) allowedIds.add(proj.owner_id);
    if (issue.assignee_id != null) allowedIds.add(issue.assignee_id);
    return employees.filter((emp) => allowedIds.has(emp.id));
  }, [issue, projects, employees]);

  if (loading && !issue) {
    return <div className="h-64 rounded-xl bg-zinc-200/70 animate-pulse dark:bg-zinc-800/60" />;
  }

  if (error || !issue) {
    return (
      <div className="tile p-12 text-center">
        <p className="text-sm font-medium">{error || 'Issue not found'}</p>
        <Link to="/issues" className="btn-ghost mt-4 inline-flex">
          <ArrowLeft className="h-4 w-4" /> Back to issues
        </Link>
      </div>
    );
  }

  const canManageProject = Boolean(issue.can_manage_project);
  const canEdit = Boolean(issue.can_edit);
  const canReopen = Boolean(issue.can_reopen);
  const canComment = Boolean(issue.can_comment);
  const canPromote = Boolean(issue.can_promote);
  const canDelete = Boolean(issue.can_delete);

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-[#6B6862] dark:text-[#9A9AA3]">
        <Link to="/issues" className="inline-flex items-center gap-1.5 hover:text-[#18181B] dark:hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" /> Issues
        </Link>
        <span>/</span>
        <Link to={`/projects/${issue.project_id}`} className="hover:text-[#18181B] dark:hover:text-white">
          {issue.project_name}
        </Link>
        <span>/</span>
        <span className="text-[#18181B] dark:text-white">#{issue.id}</span>
      </div>

      <section className="tile p-6 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <SeverityBadge severity={issue.severity} />
              <IssueStatusBadge status={issue.status} />
              {issue.reopen_count > 0 && (
                <span className="rounded-full bg-amber-500/12 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                  Reopened ×{issue.reopen_count}
                </span>
              )}
            </div>
            <h1 className="page-title mt-3">{issue.title}</h1>
            {issue.description && (
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#6B6862] dark:text-[#9A9AA3]">
                {issue.description}
              </p>
            )}
            <p className="mt-3 text-xs text-[#8A8780]">
              Reported by <strong>{issue.reporter_name}</strong> · {formatRelativeTime(issue.created_at)}
              {issue.resolved_at && ` · Resolved ${formatRelativeTime(issue.resolved_at)}`}
              {issue.closed_at && ` · Closed ${formatRelativeTime(issue.closed_at)}`}
            </p>
            {issue.task_id && (
              <Link
                to={`/projects/${issue.project_id}/tasks/${issue.task_id}`}
                className="mt-3 inline-flex items-center gap-1 rounded-lg bg-[#ECEAE4] px-2.5 py-1 text-xs font-medium text-[#18181B] hover:bg-[#DFDCD4] dark:bg-white/10 dark:text-white"
              >
                Linked task: {issue.task_title} <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canReopen && (
              <button type="button" onClick={handleReopen} className="btn-ghost text-xs">
                <RotateCcw className="h-3.5 w-3.5" /> Reopen issue
              </button>
            )}
            {canPromote && (
              <button type="button" onClick={handlePromote} className="btn-primary py-1.5 text-xs">
                <Zap className="h-3.5 w-3.5" /> Convert to Escalation Task
              </button>
            )}
            {canDelete && (
              <button type="button" onClick={handleDeleteIssue} className="icon-btn hover:text-rose-500" title="Delete issue">
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {(issue.is_archived || (!canEdit && !canComment)) && (
          <div className="mt-4 flex items-center gap-2 rounded-lg bg-[#F4F3EF] px-3 py-2 text-xs text-[#6B6862] dark:bg-[#1A1A20] dark:text-[#9A9AA3]">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>
              {issue.is_archived
                ? 'This project is archived. Restore it before modifying or commenting on issues.'
                : 'View only — only the Project Owner, active project members, or Super Admin can modify or comment on this issue.'}
            </span>
          </div>
        )}

        <div className="mt-6 grid grid-cols-1 gap-3 border-t border-[#ECEAE4] pt-5 sm:grid-cols-3 dark:border-[#242429]">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#8A8780]">Status</label>
            <select
              disabled={!canEdit}
              value={issue.status}
              onChange={(e) => patchIssue({ status: e.target.value as IssueStatus })}
              className="field py-1.5 text-xs disabled:opacity-60"
            >
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#8A8780]">Severity</label>
            <select
              disabled={!canEdit}
              value={issue.severity}
              onChange={(e) => patchIssue({ severity: e.target.value as IssueSeverity })}
              className="field py-1.5 text-xs disabled:opacity-60"
            >
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#8A8780]">Assignee (project team only)</label>
            <select
              disabled={!canEdit}
              value={issue.assignee_id ?? ''}
              onChange={(e) => patchIssue({ assignee_id: e.target.value ? Number(e.target.value) : null })}
              className="field py-1.5 text-xs disabled:opacity-60"
            >
              <option value="">Unassigned</option>
              {eligibleAssignees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <section className="tile p-6 sm:p-7">
        <div className="mb-4 flex gap-1 rounded-lg bg-[#F4F3EF] p-1 w-fit dark:bg-[#1A1A20]">
          <button
            type="button"
            onClick={() => setFeedTab('comments')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
              feedTab === 'comments' ? 'bg-white text-[#18181B] shadow-sm dark:bg-[#26262E] dark:text-white' : 'text-[#6B6862]'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" /> Comments ({comments.length})
          </button>
          <button
            type="button"
            onClick={() => setFeedTab('history')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
              feedTab === 'history' ? 'bg-white text-[#18181B] shadow-sm dark:bg-[#26262E] dark:text-white' : 'text-[#6B6862]'
            }`}
          >
            <History className="h-3.5 w-3.5" /> History ({history.length})
          </button>
        </div>

        {feedTab === 'comments' ? (
          <div className="space-y-4">
            <div className="divide-y divide-[#ECEAE4] dark:divide-[#242429]">
              {comments.length === 0 ? (
                <p className="py-4 text-xs text-[#8A8780]">No comments yet.</p>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className="flex items-start justify-between gap-3 py-3">
                    <div>
                      <p className="text-xs font-semibold text-[#18181B] dark:text-white">
                        {c.author_name}{' '}
                        <span className="font-normal text-[#8A8780]">· {formatRelativeTime(c.created_at)}</span>
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-[13px] text-[#3F3E3A] dark:text-zinc-200">{c.body}</p>
                    </div>
                    {!issue.is_archived && (canManageProject || c.author_user_id === user?.id) && (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.issues.deleteComment(issue.id, c.id);
                          setComments((prev) => prev.filter((item) => item.id !== c.id));
                        }}
                        className="icon-btn hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
            {canComment && (
              <form onSubmit={handleComment} className="flex gap-2">
                <input
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  placeholder="Add a comment... (use @name to mention a teammate)"
                  className="field flex-1 py-2 text-xs"
                />
                <button type="submit" disabled={!commentBody.trim()} className="btn-primary py-2 text-xs disabled:opacity-50">
                  <Send className="h-3.5 w-3.5" /> Post
                </button>
              </form>
            )}
          </div>
        ) : (
          <div className="divide-y divide-[#ECEAE4] dark:divide-[#242429]">
            {history.map((h) => (
              <div key={h.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                <span className="text-[#3F3E3A] dark:text-zinc-200">{h.summary}</span>
                <span className="shrink-0 text-[11px] text-[#8A8780]">{formatRelativeTime(h.created_at)}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

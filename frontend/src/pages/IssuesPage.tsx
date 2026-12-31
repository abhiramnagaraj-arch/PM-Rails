import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Plus, Search } from 'lucide-react';
import type { Employee, Issue, Project } from '../types';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { formatRelativeTime } from '../utils/format';
import { IssueStatusBadge, SeverityBadge } from '../components/issues/IssueBadges';
import { IssueModal } from '../components/issues/IssueModal';

export function IssuesPage({
  projects,
  employees,
}: {
  projects: Project[];
  employees: Employee[];
}) {
  const { user } = useAuth();
  const [issues, setIssues] = useState<Issue[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [severity, setSeverity] = useState('');
  const [status, setStatus] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const canRaiseAnyIssue = useMemo(
    () =>
      projects.some((p) => {
        if (p.is_archived || p.status === 'archived') return false;
        if (typeof p.can_participate === 'boolean') return p.can_participate;
        if (user?.role === 'super_admin') return true;
        if (user?.employee_id == null) return false;
        return p.owner_id === user.employee_id || p.members.some((m) => m.id === user.employee_id);
      }),
    [projects, user],
  );

  const q = useDebouncedValue(search, 250);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.issues.list({
        q: q || undefined,
        severity: severity || undefined,
        status: status || undefined,
      });
      setIssues(list);
    } finally {
      setLoading(false);
    }
  }, [q, severity, status]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">Issues</h1>
          <p className="page-subtitle">
            {issues.length} issue{issues.length === 1 ? '' : 's'} across accessible projects
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          disabled={!canRaiseAnyIssue}
          title={canRaiseAnyIssue ? undefined : 'Join or own an active project to raise an issue'}
          className="btn-primary disabled:opacity-50"
        >
          <Plus className="h-4 w-4" /> Raise issue
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search issues..."
            className="field py-1.5 pl-8 text-xs"
          />
        </div>
        <select value={severity} onChange={(e) => setSeverity(e.target.value)} className="field w-auto py-1.5 text-xs">
          <option value="">All severities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="field w-auto py-1.5 text-xs">
          <option value="">All statuses</option>
          <option value="open">Open</option>
          <option value="in_progress">In Progress</option>
          <option value="resolved">Resolved</option>
          <option value="closed">Closed</option>
        </select>
      </div>

      {loading ? (
        <div className="h-40 rounded-xl bg-zinc-200/70 animate-pulse dark:bg-zinc-800/60" />
      ) : issues.length === 0 ? (
        <div className="tile py-16 text-center">
          <AlertCircle className="mx-auto h-6 w-6 text-[#8A8780]" />
          <p className="mt-2 text-sm font-medium text-[#18181B] dark:text-white">No issues found</p>
          <p className="mt-1 text-xs text-[#8A8780]">Raise an issue against any project you belong to.</p>
        </div>
      ) : (
        <div className="tile divide-y divide-[#ECEAE4] overflow-hidden dark:divide-[#242429]">
          {issues.map((issue) => (
            <Link
              key={issue.id}
              to={`/projects/${issue.project_id}/issues/${issue.id}`}
              className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 transition hover:bg-[#FAF9F6] dark:hover:bg-[#17171B]"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <SeverityBadge severity={issue.severity} />
                  <IssueStatusBadge status={issue.status} />
                  <span className="text-[11px] font-medium text-[#8A8780]">{issue.project_name}</span>
                  {issue.task_title && (
                    <span className="rounded bg-[#ECEAE4] px-1.5 py-0.5 text-[10px] text-[#5C5A55] dark:bg-white/10 dark:text-zinc-300">
                      Task: {issue.task_title}
                    </span>
                  )}
                </div>
                <p className="mt-1.5 truncate text-sm font-semibold text-[#18181B] dark:text-white">
                  {issue.title}
                </p>
                <p className="mt-0.5 text-[11px] text-[#8A8780]">
                  Reported by {issue.reporter_name}
                  {issue.assignee_name ? ` · Assigned to ${issue.assignee_name}` : ' · Unassigned'}
                  {' · '}
                  {formatRelativeTime(issue.created_at)}
                </p>
              </div>
              {issue.reopen_count > 0 && (
                <span className="rounded-full bg-amber-500/12 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                  Reopened ×{issue.reopen_count}
                </span>
              )}
            </Link>
          ))}
        </div>
      )}

      <IssueModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        projects={projects}
        employees={employees}
        onCreated={(created) => setIssues((prev) => [created, ...prev])}
      />
    </div>
  );
}

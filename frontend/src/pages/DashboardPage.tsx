import { Link } from 'react-router-dom';
import { ArrowUpRight, Plus } from 'lucide-react';
import type { ActivityLog, DashboardSummary } from '../types';
import { useAuth } from '../context/AuthContext';
import { HEALTH_META, VERTICAL_META, firstName, getDueChip } from '../utils/format';
import { Avatar, HealthBadge } from '../components/Badges';

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export function DashboardPage({
  summary,
  activity,
  loading,
  canManage,
  onNewProject,
  onNewTask,
}: {
  summary: DashboardSummary | null;
  activity: ActivityLog[];
  loading: boolean;
  canManage: boolean;
  onNewProject: () => void;
  onNewTask: () => void;
}) {
  const { user } = useAuth();

  if (loading && !summary) {
    return (
      <div className="space-y-8 animate-pulse">
        <div className="h-14 w-72 rounded-xl bg-zinc-200/70 dark:bg-zinc-800/60" />
        <div className="h-32 rounded-xl bg-zinc-200/70 dark:bg-zinc-800/60" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="h-80 rounded-xl bg-zinc-200/70 dark:bg-zinc-800/60 lg:col-span-7" />
          <div className="h-80 rounded-xl bg-zinc-200/70 dark:bg-zinc-800/60 lg:col-span-5" />
        </div>
      </div>
    );
  }

  if (!summary) return null;
  const { kpis, vertical_stats, employee_workload, needs_attention } = summary;
  const donePct = kpis.total_tasks ? (kpis.completed_tasks / kpis.total_tasks) * 100 : 0;
  const activePct = kpis.total_tasks ? (kpis.in_progress_tasks / kpis.total_tasks) * 100 : 0;
  const topLoad = employee_workload.slice(0, 6);

  return (
    <div className="space-y-8 animate-rise">
      {/* Calm Greeting Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">
            Welcome back{user ? `, ${firstName(user.name)}` : ''}
          </h1>
          <p className="page-subtitle tabular-nums">
            {kpis.total_employees} people across {kpis.active_projects} active projects · {kpis.completion_rate}% of tasks complete
          </p>
        </div>

        {canManage && (
          <div className="flex items-center gap-2.5">
            <button type="button" onClick={onNewProject} className="btn-ghost">
              <Plus className="h-4 w-4" /> New project
            </button>
            <button type="button" onClick={onNewTask} className="btn-primary">
              <Plus className="h-4 w-4" /> New task
            </button>
          </div>
        )}
      </div>

      {/* Unified KPI Strip (Single Quiet Container — Hairline Dividers Only) */}
      <section className="tile p-6 sm:p-7">
        <div className="grid grid-cols-2 gap-6 sm:grid-cols-4 sm:gap-0 sm:divide-x sm:divide-[#E6E4DE] dark:sm:divide-[#26262B]">
          {[
            { label: 'Active projects', value: kpis.active_projects, note: `${needs_attention.empty_projects.length} without tasks`, to: '/projects' },
            { label: 'Completed tasks', value: kpis.completed_tasks, note: `${kpis.completion_rate}% delivery rate`, to: '/board?status=completed&view=grouped' },
            { label: 'In progress', value: kpis.in_progress_tasks, note: `${kpis.pending_tasks} in todo`, to: '/board?status=in_progress&view=grouped' },
            { label: 'Team size', value: kpis.total_employees, note: '4 delivery verticals', to: '/team' },
          ].map((stat, idx) => (
            <Link
              key={stat.label}
              to={stat.to}
              className={`group block ${idx > 0 ? 'sm:pl-7' : ''} ${idx < 3 ? 'sm:pr-6' : ''}`}
            >
              <span className="text-[13px] font-medium text-[#6B6862] dark:text-[#9A9AA3]">
                {stat.label}
              </span>
              <p className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-[#18181B] tabular-nums transition group-hover:text-teal-700 dark:text-[#F4F4F5] dark:group-hover:text-teal-400">
                {stat.value}
              </p>
              <span className="mt-1 block text-xs text-[#8A8780] dark:text-[#71717A]">
                {stat.note}
              </span>
            </Link>
          ))}
        </div>

        {/* Calm Full-Width Progress Bar */}
        <div className="mt-7 border-t border-[#ECEAE4] pt-5 dark:border-[#242429]">
          <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#EEECE7] dark:bg-[#232328]">
            {donePct > 0 && (
              <div
                className="h-full bg-emerald-500 transition-all duration-500"
                style={{ width: `${donePct}%` }}
              />
            )}
            {activePct > 0 && (
              <div
                className="h-full bg-amber-400 transition-all duration-500"
                style={{ width: `${activePct}%` }}
              />
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-5 text-xs text-[#6B6862] tabular-nums dark:text-[#9A9AA3]">
            <span className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Done ({kpis.completed_tasks})
            </span>
            <span className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              In progress ({kpis.in_progress_tasks})
            </span>
            <span className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#D6D3CB] dark:bg-[#3A3A42]" />
              Todo ({kpis.pending_tasks})
            </span>
          </div>
        </div>
      </section>

      {/* Spacious 2-Column Main Section */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Vertical Delivery + Team Workload */}
        <div className="space-y-6 lg:col-span-7">
          <section className="tile p-6 sm:p-7">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="section-title">Vertical progress</h2>
              <Link
                to="/projects"
                className="text-xs font-medium text-[#6B6862] transition hover:text-[#18181B] dark:text-[#9A9AA3] dark:hover:text-white"
              >
                View projects →
              </Link>
            </div>

            <div className="divide-y divide-[#ECEAE4] dark:divide-[#242429]">
              {vertical_stats.map((vs) => {
                const meta = VERTICAL_META[vs.vertical] ?? VERTICAL_META.product;
                return (
                  <Link
                    key={vs.vertical}
                    to={`/projects?vertical=${vs.vertical}`}
                    className="group block py-4 first:pt-0 last:pb-0"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${meta.dot}`} />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#18181B] transition group-hover:text-teal-700 dark:text-[#F4F4F5] dark:group-hover:text-teal-400">
                            {meta.label}
                          </p>
                          <p className="text-xs text-[#8A8780] dark:text-[#71717A]">
                            {vs.lead_name ? `Lead: ${vs.lead_name}` : `${vs.member_count} members`} · {vs.project_count} projects
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-3 tabular-nums">
                        <span className="text-xs text-[#8A8780] dark:text-[#71717A]">
                          {vs.completed_count}/{vs.total_count}
                        </span>
                        <span className="w-10 text-right text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                          {vs.completion_rate}%
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 flex h-1.5 w-full overflow-hidden rounded-full bg-[#EEECE7] dark:bg-[#232328]">
                      {vs.total_count > 0 && (
                        <>
                          <div
                            className="h-full bg-emerald-500 transition-all duration-500"
                            style={{ width: `${(vs.completed_count / vs.total_count) * 100}%` }}
                          />
                          <div
                            className="h-full bg-amber-400 transition-all duration-500"
                            style={{ width: `${(vs.in_progress_count / vs.total_count) * 100}%` }}
                          />
                        </>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>

          <section className="tile p-6 sm:p-7">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="section-title">Highest active workload</h2>
              <Link
                to="/allocate"
                className="text-xs font-medium text-[#6B6862] transition hover:text-[#18181B] dark:text-[#9A9AA3] dark:hover:text-white"
              >
                Open planner →
              </Link>
            </div>

            <div className="divide-y divide-[#ECEAE4] dark:divide-[#242429]">
              {topLoad.map((m) => {
                const maxBar = Math.max(m.capacity_limit, m.active_load_points, 1);
                const pct = Math.min(100, (m.active_load_points / maxBar) * 100);
                const hMeta = HEALTH_META[m.health_status];
                return (
                  <Link
                    key={m.employee_id}
                    to={`/board?assignee_id=${m.employee_id}`}
                    className="group flex items-center gap-3.5 py-3.5 first:pt-0 last:pb-0"
                  >
                    <Avatar name={m.name} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-medium text-[#18181B] group-hover:text-teal-700 dark:text-[#F4F4F5] dark:group-hover:text-teal-400">
                          {m.name}
                        </p>
                        <div className="flex shrink-0 items-center gap-2.5">
                          <span className="text-xs text-[#8A8780] tabular-nums dark:text-[#71717A]">
                            {m.active_load_points}/{m.capacity_limit} pts
                          </span>
                          <HealthBadge health={m.health_status} />
                        </div>
                      </div>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#EEECE7] dark:bg-[#232328]">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${hMeta.bar}`}
                          style={{ width: `${Math.max(pct, m.active_load_points > 0 ? 5 : 0)}%` }}
                        />
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right: Needs Attention + Activity */}
        <div className="space-y-6 lg:col-span-5">
          <section className="tile p-6 sm:p-7">
            <h2 className="section-title mb-5">Needs attention</h2>

            <div className="space-y-5">
              {needs_attention.high_priority_todo.length > 0 && (
                <div>
                  <p className="mb-2.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                    High-priority todo
                  </p>
                  <div className="divide-y divide-[#ECEAE4] dark:divide-[#242429]">
                    {needs_attention.high_priority_todo.slice(0, 4).map((t) => {
                      const due = getDueChip(t.due_date, t.status);
                      return (
                        <Link
                          key={t.id}
                          to={`/projects/${t.project_id}/tasks/${t.id}`}
                          className="group flex items-center justify-between gap-3 py-2.5 first:pt-0"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-[13.5px] font-medium text-[#18181B] group-hover:text-teal-700 dark:text-[#F4F4F5] dark:group-hover:text-teal-400">
                              {t.title}
                            </p>
                            <p className="truncate text-xs text-[#8A8780] dark:text-[#71717A]">
                              {t.project_name}
                            </p>
                          </div>
                          <span className={`shrink-0 text-xs tabular-nums ${due.cls}`}>
                            {due.label}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}

              {needs_attention.unassigned_tasks.length > 0 && (
                <div>
                  <p className="mb-2.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                    Unassigned tasks
                  </p>
                  <div className="divide-y divide-[#ECEAE4] dark:divide-[#242429]">
                    {needs_attention.unassigned_tasks.slice(0, 3).map((t) => (
                      <Link
                        key={t.id}
                        to={`/projects/${t.project_id}/tasks/${t.id}`}
                        className="group flex items-center justify-between gap-3 py-2.5 first:pt-0"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[13.5px] font-medium text-[#18181B] group-hover:text-teal-700 dark:text-[#F4F4F5]">
                            {t.title}
                          </p>
                          <p className="truncate text-xs text-[#8A8780] dark:text-[#71717A]">
                            {t.project_name}
                          </p>
                        </div>
                        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#9A9790]" />
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {needs_attention.empty_projects.length > 0 && (
                <div>
                  <p className="mb-2.5 text-xs font-medium text-violet-700 dark:text-violet-400">
                    Projects with no tasks
                  </p>
                  <div className="space-y-2">
                    {needs_attention.empty_projects.map((p) => (
                      <Link
                        key={p.id}
                        to={`/projects/${p.id}`}
                        className="tonal flex items-center justify-between px-3.5 py-2.5 text-[13px] font-medium text-[#18181B] transition hover:bg-[#EAE7E0] dark:text-zinc-200 dark:hover:bg-[#26262D]"
                      >
                        <span className="truncate">{p.name}</span>
                        <span className="shrink-0 text-xs text-[#6B6862] dark:text-zinc-400">
                          Open →
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>

          <section className="tile p-6 sm:p-7">
            <h2 className="section-title mb-5">Recent activity</h2>
            <div className="divide-y divide-[#ECEAE4] dark:divide-[#242429]">
              {activity.length === 0 ? (
                <p className="text-sm text-[#8A8780]">No activity yet.</p>
              ) : (
                activity.slice(0, 7).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0"
                  >
                    <p className="text-[13px] leading-snug text-[#3F3E3A] dark:text-zinc-300">
                      {item.summary}
                    </p>
                    <span className="shrink-0 text-xs text-[#8A8780] tabular-nums dark:text-[#71717A]">
                      {formatRelativeTime(item.created_at)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

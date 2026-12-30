import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Pencil, Trash2, ArrowUpRight, Archive, RotateCcw, Download } from 'lucide-react';
import type { Project, ProjectStatus, Vertical } from '../types';
import { CORE_VERTICALS, VERTICAL_META, getDueChip } from '../utils/format';
import { downloadCsv } from '../utils/csv';
import { useToast } from '../context/ToastContext';
import { AvatarStack, ProjectHealthBadge, ProjectProgressBar, VisibilityBadge } from '../components/Badges';
import { DeliveryStatusBadge } from '../components/project/LifecycleRibbon';
import { ConfirmDialog } from '../components/Modal';

export function ProjectsPage({
  projects,
  loading,
  canManage,
  onNewProject,
  onEditProject,
  onDeleteProject,
  onToggleArchive,
}: {
  projects: Project[];
  loading: boolean;
  canManage: boolean;
  onNewProject: () => void;
  onEditProject: (project: Project) => void;
  onDeleteProject: (project: Project) => Promise<void>;
  onToggleArchive: (project: Project, status: ProjectStatus) => Promise<void>;
}) {
  const { showToast } = useToast();
  const [statusFilter, setStatusFilter] = useState<'active' | 'completed' | 'archived'>('active');
  const [verticalFilter, setVerticalFilter] = useState<'all' | Vertical>('all');
  const [pendingDelete, setPendingDelete] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState(false);

  const archivedCount = projects.filter((p) => p.is_archived || p.status === 'archived').length;
  const completedCount = projects.filter((p) => !p.is_archived && p.status !== 'archived' && p.delivery_status === 'completed').length;

  const visible = projects.filter((p) => {
    const isArch = Boolean(p.is_archived || p.status === 'archived');
    const matchStatus =
      statusFilter === 'archived'
        ? isArch
        : statusFilter === 'completed'
          ? !isArch && p.delivery_status === 'completed'
          : !isArch;
    const matchVert = verticalFilter === 'all' || p.vertical === verticalFilter;
    return matchStatus && matchVert;
  });

  const exportProjectsCsv = () => {
    downloadCsv(
      'avancerpi-projects.csv',
      ['Project', 'Vertical', 'Status', 'Health', 'Done', 'Total', 'Completion %', 'Members', 'Due Date'],
      visible.map((p) => [
        p.name,
        p.vertical,
        p.status,
        p.health,
        p.counts.completed,
        p.counts.total,
        `${p.counts.completion_rate}%`,
        p.members.map((m) => `${m.name} (${m.allocation_percent}%)`).join('; '),
        p.due_date || '',
      ]),
    );
    showToast('Exported avancerpi-projects.csv', 'success');
  };

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">Projects</h1>
          <p className="page-subtitle">
            {visible.length} initiative{visible.length === 1 ? '' : 's'} across AvancerPI delivery verticals
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button type="button" onClick={exportProjectsCsv} className="btn-ghost">
            <Download className="h-4 w-4" /> Export CSV
          </button>
          {canManage && (
            <button type="button" onClick={onNewProject} className="btn-primary">
              <Plus className="h-4 w-4" /> New project
            </button>
          )}
        </div>
      </div>

      {/* Calm Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setVerticalFilter('all')}
            className={`rounded-lg px-3 py-1.5 text-[13px] font-medium transition ${
              verticalFilter === 'all'
                ? 'bg-[#18181B] text-white dark:bg-[#F4F4F5] dark:text-[#0C0C0E]'
                : 'text-[#66635D] hover:bg-[#ECEAE4] hover:text-[#18181B] dark:text-[#9A9AA3] dark:hover:bg-[#1E1E24]'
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
                onClick={() => setVerticalFilter(active ? 'all' : v)}
                className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-[13px] font-medium transition ${
                  active
                    ? 'bg-[#18181B] text-white dark:bg-[#F4F4F5] dark:text-[#0C0C0E]'
                    : 'text-[#66635D] hover:bg-[#ECEAE4] hover:text-[#18181B] dark:text-[#9A9AA3] dark:hover:bg-[#1E1E24]'
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
                {meta.label}
              </button>
            );
          })}
        </div>

        <div className="inline-flex rounded-lg bg-[#ECEAE4] p-0.5 dark:bg-[#1A1A1F]">
          {([
            { key: 'active', label: 'Active' },
            { key: 'completed', label: `Completed${completedCount ? ` (${completedCount})` : ''}` },
            { key: 'archived', label: `Archived${archivedCount ? ` (${archivedCount})` : ''}` },
          ] as const).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                statusFilter === tab.key
                  ? 'bg-white text-[#18181B] shadow-sm dark:bg-[#2A2A32] dark:text-white'
                  : 'text-[#66635D] hover:text-[#18181B] dark:text-[#9A9AA3]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Spacious 2-Column Project Cards */}
      {loading && projects.length === 0 ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 animate-pulse">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-48 rounded-xl bg-zinc-200/70 dark:bg-zinc-800/60" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {visible.map((project) => {
            const vMeta = VERTICAL_META[project.vertical] ?? VERTICAL_META.product;
            const due = getDueChip(project.due_date);
            const isArchived = project.status === 'archived';
            return (
              <div key={project.id} className="tile tile-hover group flex flex-col p-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B6862] dark:text-[#9A9AA3]">
                      <span className={`h-2 w-2 rounded-full ${vMeta.dot}`} />
                      <span className="font-medium">{vMeta.label}</span>
                      <span className="text-[#D4D1C8] dark:text-[#3F3F46]">·</span>
                      <ProjectHealthBadge health={project.health} />
                      <DeliveryStatusBadge status={project.delivery_status} />
                      <VisibilityBadge visibility={project.visibility} />
                      {isArchived && (
                        <span className="rounded-md bg-zinc-200 px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                          Archived
                        </span>
                      )}
                    </div>

                    <Link to={`/projects/${project.id}`} className="mt-2.5 block">
                      <h2 className="flex items-center gap-1.5 text-[17px] font-semibold tracking-[-0.015em] text-[#18181B] transition group-hover:text-teal-700 dark:text-[#F4F4F5] dark:group-hover:text-teal-400">
                        <span className="truncate">{project.name}</span>
                        <ArrowUpRight className="h-4 w-4 shrink-0 text-[#A09D96] transition group-hover:text-teal-600" />
                      </h2>
                    </Link>
                  </div>

                  <span className="text-xl font-semibold text-[#18181B] tabular-nums dark:text-[#F4F4F5]">
                    {project.counts.completion_rate}%
                  </span>
                </div>

                {project.description && (
                  <p className="mt-2 line-clamp-2 text-[13.5px] leading-relaxed text-[#6B6862] dark:text-[#9A9AA3]">
                    {project.description}
                  </p>
                )}

                {isArchived && (project.archived_by_name || project.archive_reason) && (
                  <p className="mt-2 rounded-lg bg-zinc-100 px-2.5 py-1.5 text-[11px] text-zinc-600 dark:bg-zinc-800/70 dark:text-zinc-300">
                    Archived{project.archived_by_name ? ` by ${project.archived_by_name}` : ''}
                    {project.archive_reason ? ` · "${project.archive_reason}"` : ''}
                  </p>
                )}

                <div className="mt-5">
                  <ProjectProgressBar counts={project.counts} height="h-1.5" />
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#8A8780] tabular-nums dark:text-[#71717A]">
                    <span>
                      {project.counts.total === 0
                        ? 'No tasks yet'
                        : `${project.counts.todo} todo · ${project.counts.in_progress} active · ${project.counts.completed} done`}
                    </span>
                    <span className={due.cls}>{due.label}</span>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[#ECEAE4] pt-4 dark:border-[#242429]">
                  <div className="flex items-center gap-3">
                    <AvatarStack members={project.members} max={5} />
                    {project.owner_name && (
                      <span className="hidden text-xs text-[#8A8780] dark:text-[#71717A] sm:inline">
                        Owner: <span className="font-medium text-[#18181B] dark:text-zinc-200">{project.owner_name}</span>
                      </span>
                    )}
                    <Link
                      to={`/projects/${project.id}`}
                      className="text-xs font-medium text-[#6B6862] transition hover:text-teal-700 dark:text-[#9A9AA3] dark:hover:text-teal-400"
                    >
                      {project.counts.total} task{project.counts.total === 1 ? '' : 's'} →
                    </Link>
                  </div>
                  {(project.can_manage_project ?? canManage) && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onToggleArchive(project, isArchived ? 'active' : 'archived')}
                        title={isArchived ? 'Restore project' : 'Archive project'}
                        className="icon-btn"
                      >
                        {isArchived ? <RotateCcw className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditProject(project)}
                        aria-label={`Edit ${project.name}`}
                        className="icon-btn"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDelete(project)}
                        aria-label={`Delete ${project.name}`}
                        className="icon-btn hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={!!pendingDelete}
        onClose={() => setPendingDelete(null)}
        onConfirm={async () => {
          if (!pendingDelete) return;
          setDeleting(true);
          try {
            await onDeleteProject(pendingDelete);
            setPendingDelete(null);
          } finally {
            setDeleting(false);
          }
        }}
        loading={deleting}
        title="Delete project?"
        confirmLabel="Delete"
        message={
          pendingDelete
            ? `"${pendingDelete.name}" and its ${pendingDelete.counts.total} task${pendingDelete.counts.total === 1 ? '' : 's'} will be removed.`
            : ''
        }
      />
    </div>
  );
}

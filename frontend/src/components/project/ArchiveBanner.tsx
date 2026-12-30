import { Archive, RotateCcw } from 'lucide-react';
import type { ProjectDetail } from '../../types';
import { formatRelativeTime } from '../../utils/format';

export function ArchiveBanner({
  project,
  onRestore,
}: {
  project: ProjectDetail;
  onRestore: () => Promise<void>;
}) {
  if (!project.is_archived && project.status !== 'archived') return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-300 bg-zinc-100/80 px-4 py-3 text-xs text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800/60 dark:text-zinc-200">
      <div className="flex items-start gap-2.5">
        <Archive className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" />
        <div>
          <p className="font-semibold text-zinc-900 dark:text-white">
            This project is archived (read-only)
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-600 dark:text-zinc-300">
            Archived
            {project.archived_by_name ? ` by ${project.archived_by_name}` : ''}
            {project.archived_at ? ` · ${formatRelativeTime(project.archived_at)}` : ''}
            {project.archive_reason ? ` — "${project.archive_reason}"` : ''}
            . Existing tasks are preserved and frozen until restored.
          </p>
        </div>
      </div>

      {project.can_archive_project && (
        <button type="button" onClick={onRestore} className="btn-primary py-1.5 text-xs">
          <RotateCcw className="h-3.5 w-3.5" /> Restore project
        </button>
      )}
    </div>
  );
}

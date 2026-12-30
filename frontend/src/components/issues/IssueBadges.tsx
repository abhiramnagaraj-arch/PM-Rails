import type { IssueSeverity, IssueStatus } from '../../types';

const SEVERITY_STYLES: Record<IssueSeverity, { label: string; dot: string; cls: string }> = {
  critical: {
    label: 'Critical',
    dot: 'bg-rose-500 animate-pulse',
    cls: 'border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300',
  },
  high: {
    label: 'High',
    dot: 'bg-amber-500',
    cls: 'border-amber-500/35 bg-amber-500/12 text-amber-800 dark:text-amber-300',
  },
  medium: {
    label: 'Medium',
    dot: 'bg-sky-500',
    cls: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300',
  },
  low: {
    label: 'Low',
    dot: 'bg-zinc-400',
    cls: 'border-zinc-300 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
  },
};

const ISSUE_STATUS_STYLES: Record<IssueStatus, { label: string; cls: string }> = {
  open: {
    label: 'Open',
    cls: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
  },
  in_progress: {
    label: 'In Progress',
    cls: 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300',
  },
  resolved: {
    label: 'Resolved',
    cls: 'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  },
  closed: {
    label: 'Closed',
    cls: 'border-zinc-300 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
  },
};

export function SeverityBadge({ severity }: { severity: IssueSeverity }) {
  const s = SEVERITY_STYLES[severity] ?? SEVERITY_STYLES.medium;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-bold ${s.cls}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}

export function IssueStatusBadge({ status }: { status: IssueStatus }) {
  const s = ISSUE_STATUS_STYLES[status] ?? ISSUE_STATUS_STYLES.open;
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${s.cls}`}>
      {s.label}
    </span>
  );
}

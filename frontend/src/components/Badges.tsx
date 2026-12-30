import { Lock, Globe } from 'lucide-react';
import type {
  ProjectCounts,
  ProjectHealth,
  ProjectVisibility,
  TaskPriority,
  TaskStatus,
  Vertical,
  WorkloadHealth,
} from '../types';
import {
  HEALTH_META,
  PRIORITY_META,
  STATUS_META,
  VERTICAL_META,
  getAvatarColor,
  getInitials,
} from '../utils/format';

export function Avatar({
  name,
  size = 'sm',
  ring = false,
}: {
  name: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  ring?: boolean;
}) {
  const sizeClass = {
    xs: 'h-5 w-5 text-[9px]',
    sm: 'h-7 w-7 text-[11px]',
    md: 'h-8 w-8 text-xs',
    lg: 'h-10 w-10 text-sm',
  }[size];

  const ringClass = ring ? 'ring-2 ring-white dark:ring-[#12151E]' : '';

  if (!name) {
    return (
      <span
        className={`inline-flex ${sizeClass} ${ringClass} shrink-0 items-center justify-center rounded-full border border-dashed border-stone-300 bg-stone-50 font-semibold text-slate-400 dark:border-slate-600 dark:bg-slate-800/60`}
        title="Unassigned"
      >
        ?
      </span>
    );
  }

  return (
    <span
      className={`inline-flex ${sizeClass} ${ringClass} shrink-0 items-center justify-center rounded-full font-bold ${getAvatarColor(name)}`}
      title={name}
    >
      {getInitials(name)}
    </span>
  );
}

export function AvatarStack({
  members,
  max = 4,
}: {
  members: { id: number; name: string }[];
  max?: number;
}) {
  if (members.length === 0) {
    return <span className="text-[11px] text-slate-400">No owners</span>;
  }
  const shown = members.slice(0, max);
  const extra = members.length - shown.length;
  return (
    <div className="flex items-center -space-x-1.5">
      {shown.map((m) => (
        <Avatar key={m.id} name={m.name} size="xs" ring />
      ))}
      {extra > 0 && (
        <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-stone-200 px-1 text-[9px] font-bold text-slate-700 ring-2 ring-white tabular-nums dark:bg-slate-700 dark:text-slate-200 dark:ring-[#12151E]">
          +{extra}
        </span>
      )}
    </div>
  );
}

export function VerticalBadge({ vertical }: { vertical: Vertical }) {
  const meta = VERTICAL_META[vertical] ?? VERTICAL_META.product;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide ${meta.chip}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
      {meta.short}
    </span>
  );
}

export function StatusPill({ status }: { status: TaskStatus }) {
  const meta = STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${meta.badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
      {meta.label}
    </span>
  );
}

export function PriorityPill({ priority }: { priority: TaskPriority }) {
  const meta = PRIORITY_META[priority];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
      {meta.label}
    </span>
  );
}

export function HealthBadge({ health }: { health: WorkloadHealth }) {
  const meta = HEALTH_META[health];
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.badge}`}
    >
      {meta.label}
    </span>
  );
}

export function VisibilityBadge({ visibility }: { visibility: ProjectVisibility }) {
  if (visibility === 'private') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-300">
        <Lock className="h-2.5 w-2.5" />
        Private
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-stone-100/80 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-400">
      <Globe className="h-2.5 w-2.5" />
      Public
    </span>
  );
}

export function ProjectHealthBadge({ health }: { health: ProjectHealth }) {
  const styles: Record<ProjectHealth, { label: string; cls: string }> = {
    on_track: {
      label: 'On Track',
      cls: 'bg-emerald-500/12 text-emerald-700 border-emerald-500/30 dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-emerald-400/35',
    },
    at_risk: {
      label: 'At Risk',
      cls: 'bg-rose-500/12 text-rose-700 border-rose-500/30 dark:bg-rose-500/20 dark:text-rose-200 dark:border-rose-400/35',
    },
    empty: {
      label: 'Empty',
      cls: 'bg-violet-500/12 text-violet-700 border-violet-500/30 dark:bg-violet-500/20 dark:text-violet-200 dark:border-violet-400/35',
    },
  };
  const s = styles[health] ?? styles.on_track;
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${s.cls}`}>
      {s.label}
    </span>
  );
}

export function CompletionRing({
  percent,
  size = 64,
  strokeWidth = 6,
  color = '#14B8A6',
}: {
  percent: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.min(100, Math.max(0, percent)) / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-stone-200 dark:stroke-slate-800"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-500 ease-out"
        />
      </svg>
      <span className="absolute text-xs font-bold text-ink tabular-nums dark:text-white">
        {percent}%
      </span>
    </div>
  );
}

export function ProjectProgressBar({
  counts,
  height = 'h-1.5',
}: {
  counts: ProjectCounts;
  height?: string;
}) {
  if (counts.total === 0) {
    return <div className={`${height} w-full rounded-full bg-stone-100 dark:bg-slate-800`} />;
  }
  return (
    <div className={`flex ${height} w-full overflow-hidden rounded-full bg-stone-100 dark:bg-slate-800`}>
      {counts.completed > 0 && (
        <div
          className="h-full bg-emerald-500 transition-all duration-300"
          style={{ width: `${(counts.completed / counts.total) * 100}%` }}
        />
      )}
      {(counts.review ?? 0) > 0 && (
        <div
          className="h-full bg-sky-500 transition-all duration-300"
          style={{ width: `${((counts.review ?? 0) / counts.total) * 100}%` }}
        />
      )}
      {counts.in_progress > 0 && (
        <div
          className="h-full bg-amber-400 transition-all duration-300"
          style={{ width: `${(counts.in_progress / counts.total) * 100}%` }}
        />
      )}
      {counts.todo > 0 && (
        <div
          className="h-full bg-stone-300 transition-all duration-300 dark:bg-slate-600"
          style={{ width: `${(counts.todo / counts.total) * 100}%` }}
        />
      )}
    </div>
  );
}

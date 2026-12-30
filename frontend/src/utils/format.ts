import type { TaskPriority, TaskStatus, Vertical, WorkloadHealth } from '../types';

export const CORE_VERTICALS: Vertical[] = [
  'product',
  'infrastructure',
  'automation',
  'cloud_native',
];

export const VERTICAL_META: Record<
  Vertical,
  {
    label: string;
    short: string;
    dot: string;
    bar: string;
    stroke: string;
    hex: string;
    chip: string;
  }
> = {
  product: {
    label: 'Product',
    short: 'Product',
    dot: 'bg-violet-500',
    bar: 'bg-violet-500',
    stroke: '#7C3AED',
    hex: '#7C3AED',
    chip: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/25',
  },
  infrastructure: {
    label: 'Infrastructure',
    short: 'Infra',
    dot: 'bg-sky-600 dark:bg-sky-400',
    bar: 'bg-sky-500',
    stroke: '#0284C7',
    hex: '#0284C7',
    chip: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/25',
  },
  automation: {
    label: 'Automation',
    short: 'Auto',
    dot: 'bg-amber-500',
    bar: 'bg-amber-500',
    stroke: '#D97706',
    hex: '#D97706',
    chip: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/25',
  },
  cloud_native: {
    label: 'Cloud Native',
    short: 'Cloud',
    dot: 'bg-teal-600 dark:bg-teal-400',
    bar: 'bg-teal-500',
    stroke: '#0D9488',
    hex: '#0D9488',
    chip: 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/25',
  },
  leadership: {
    label: 'Leadership',
    short: 'Exec',
    dot: 'bg-rose-500',
    bar: 'bg-rose-500',
    stroke: '#E11D48',
    hex: '#E11D48',
    chip: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/25',
  },
};

export const STATUS_META: Record<
  TaskStatus,
  { label: string; dot: string; badge: string; selectCls: string; dropBg: string }
> = {
  todo: {
    label: 'Todo',
    dot: 'bg-zinc-400 dark:bg-zinc-500',
    badge: 'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
    selectCls: 'bg-zinc-100 text-zinc-800 border-zinc-300/80 dark:bg-[#222227] dark:text-zinc-200 dark:border-zinc-700',
    dropBg: 'bg-[#ECEAE5]/65 dark:bg-[#131316]',
  },
  in_progress: {
    label: 'In Progress',
    dot: 'bg-amber-500',
    badge: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
    selectCls: 'bg-amber-50 text-amber-900 border-amber-300/80 dark:bg-[#261f12] dark:text-amber-200 dark:border-amber-500/40',
    dropBg: 'bg-[#ECEAE5]/65 dark:bg-[#131316]',
  },
  review: {
    label: 'Review',
    dot: 'bg-sky-500',
    badge: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
    selectCls: 'bg-sky-50 text-sky-900 border-sky-300/80 dark:bg-[#121f2a] dark:text-sky-200 dark:border-sky-500/40',
    dropBg: 'bg-[#ECEAE5]/65 dark:bg-[#131316]',
  },
  completed: {
    label: 'Done',
    dot: 'bg-emerald-500',
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
    selectCls: 'bg-emerald-50 text-emerald-900 border-emerald-300/80 dark:bg-[#12221c] dark:text-emerald-200 dark:border-emerald-500/40',
    dropBg: 'bg-[#ECEAE5]/65 dark:bg-[#131316]',
  },
};

export const PRIORITY_META: Record<
  TaskPriority,
  { label: string; badge: string; selectCls: string; dot: string }
> = {
  low: {
    label: 'Low',
    badge: 'bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-800/80 dark:text-zinc-300 dark:border-zinc-700',
    selectCls: 'bg-zinc-100 text-zinc-700 border-zinc-300/80 dark:bg-[#202025] dark:text-zinc-200 dark:border-zinc-700',
    dot: 'bg-zinc-400',
  },
  medium: {
    label: 'Med',
    badge: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
    selectCls: 'bg-sky-50 text-sky-900 border-sky-300/80 dark:bg-[#14202b] dark:text-sky-200 dark:border-sky-500/40',
    dot: 'bg-sky-500',
  },
  high: {
    label: 'High',
    badge: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
    selectCls: 'bg-rose-50 text-rose-900 border-rose-300/80 dark:bg-[#281519] dark:text-rose-200 dark:border-rose-500/40',
    dot: 'bg-rose-500',
  },
};

export const HEALTH_META: Record<
  WorkloadHealth,
  { label: string; badge: string; bar: string; dot: string }
> = {
  available: {
    label: 'Open',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/25',
    bar: 'bg-emerald-500',
    dot: 'bg-emerald-500',
  },
  balanced: {
    label: 'Active',
    badge: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/25',
    bar: 'bg-amber-500',
    dot: 'bg-amber-500',
  },
  overloaded: {
    label: 'Heavy',
    badge: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/25',
    bar: 'bg-rose-500',
    dot: 'bg-rose-500',
  },
};

const AVATAR_PALETTES = [
  'bg-zinc-200/90 text-zinc-800 dark:bg-zinc-700 dark:text-zinc-100',
  'bg-violet-100 text-violet-800 dark:bg-violet-500/25 dark:text-violet-200',
  'bg-sky-100 text-sky-800 dark:bg-sky-500/25 dark:text-sky-200',
  'bg-teal-100 text-teal-800 dark:bg-teal-500/25 dark:text-teal-200',
  'bg-amber-100 text-amber-900 dark:bg-amber-500/25 dark:text-amber-200',
  'bg-rose-100 text-rose-800 dark:bg-rose-500/25 dark:text-rose-200',
  'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/25 dark:text-emerald-200',
];

export function getAvatarColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_PALETTES[Math.abs(hash) % AVATAR_PALETTES.length];
}

export function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

export function firstName(name: string): string {
  return name.split(/\s+/)[0] || name;
}

export function formatShortDate(dateStr: string | null): string {
  if (!dateStr) return '—';
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffSec = Math.round((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'just now';
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.round(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function getDueChip(
  dateStr: string | null,
  status?: TaskStatus,
): { label: string; cls: string } {
  if (!dateStr) return { label: '—', cls: 'text-zinc-400 dark:text-zinc-500' };
  if (status === 'completed') {
    return { label: formatShortDate(dateStr), cls: 'text-zinc-400 dark:text-zinc-500' };
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(`${dateStr}T00:00:00`);
  const diffDays = Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return {
      label: `${Math.abs(diffDays)}d late`,
      cls: 'text-rose-600 dark:text-rose-400 font-semibold',
    };
  }
  if (diffDays === 0) {
    return {
      label: 'Today',
      cls: 'text-amber-700 dark:text-amber-400 font-semibold',
    };
  }
  if (diffDays <= 4) {
    return {
      label: `${diffDays}d left`,
      cls: 'text-sky-700 dark:text-sky-400 font-medium',
    };
  }
  return {
    label: formatShortDate(dateStr),
    cls: 'text-zinc-500 dark:text-zinc-400 font-normal',
  };
}

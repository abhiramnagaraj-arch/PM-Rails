import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  FolderKanban,
  CheckSquare,
  Users,
  Plus,
  LayoutGrid,
  Kanban,
  CornerDownLeft,
} from 'lucide-react';
import { api } from '../api/client';
import type { GlobalSearchResponse } from '../types';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { VERTICAL_META } from '../utils/format';

interface CommandItem {
  id: string;
  label: string;
  subtitle: string;
  group: string;
  dot?: string;
  icon: 'dash' | 'board' | 'proj' | 'team' | 'add' | 'task' | 'emp';
  action: () => void;
}

export function CommandPalette({
  open,
  onClose,
  onNewTask,
  onNewProject,
}: {
  open: boolean;
  onClose: () => void;
  onNewTask: () => void;
  onNewProject: () => void;
}) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const debounced = useDebouncedValue(query, 150);
  const [results, setResults] = useState<GlobalSearchResponse | null>(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setResults(null);
    setActive(0);
  }, [open]);

  useEffect(() => {
    if (!open || !debounced.trim()) {
      setResults(null);
      return;
    }
    let cancel = false;
    api
      .search(debounced)
      .then((res) => {
        if (!cancel) {
          setResults(res);
          setActive(0);
        }
      })
      .catch(() => {
        if (!cancel) setResults(null);
      });
    return () => {
      cancel = true;
    };
  }, [open, debounced]);

  const items = useMemo<CommandItem[]>(() => {
    const go = (fn: () => void) => () => {
      onClose();
      fn();
    };
    if (debounced.trim() && results) {
      const list: CommandItem[] = [];
      results.projects.forEach((p) =>
        list.push({
          id: `p-${p.id}`,
          label: p.label,
          subtitle: p.subtitle,
          group: 'Projects',
          dot: p.vertical ? VERTICAL_META[p.vertical]?.dot : undefined,
          icon: 'proj',
          action: go(() => navigate(`/projects/${p.id}`)),
        }),
      );
      results.tasks.forEach((t) =>
        list.push({
          id: `t-${t.id}`,
          label: t.label,
          subtitle: `${t.subtitle} · ${t.priority ?? ''}`,
          group: 'Tasks',
          dot: t.vertical ? VERTICAL_META[t.vertical]?.dot : undefined,
          icon: 'task',
          action: go(() => navigate(`/projects/${t.project_id}/tasks/${t.id}`)),
        }),
      );
      results.employees.forEach((e) =>
        list.push({
          id: `e-${e.id}`,
          label: e.label,
          subtitle: e.subtitle,
          group: 'Crew',
          dot: e.vertical ? VERTICAL_META[e.vertical]?.dot : undefined,
          icon: 'emp',
          action: go(() => navigate(`/board?assignee_id=${e.id}`)),
        }),
      );
      return list;
    }
    return [
      { id: 'nt', label: 'New Task', subtitle: 'Quick add', group: 'Actions', icon: 'add', action: go(onNewTask) },
      { id: 'np', label: 'New Project', subtitle: 'Add initiative', group: 'Actions', icon: 'add', action: go(onNewProject) },
      { id: 'ov', label: 'Overview', subtitle: 'Pulse, charts & live activity', group: 'Jump', icon: 'dash', action: go(() => navigate('/')) },
      { id: 'pr', label: 'Projects', subtitle: 'All initiatives & their tasks', group: 'Jump', icon: 'proj', action: go(() => navigate('/projects')) },
      { id: 'bd', label: 'All tasks', subtitle: 'Tasks grouped by project, board & list', group: 'Jump', icon: 'board', action: go(() => navigate('/board')) },
      { id: 'al', label: 'Allocate', subtitle: 'Drag crew into projects (M:N)', group: 'Jump', icon: 'team', action: go(() => navigate('/allocate')) },
      { id: 'tm', label: 'Team', subtitle: '40 crew · 4 verticals', group: 'Jump', icon: 'team', action: go(() => navigate('/team')) },
    ];
  }, [debounced, results, navigate, onClose, onNewTask, onNewProject]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActive((i) => (items.length ? (i + 1) % items.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActive((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
      } else if (e.key === 'Enter' && items[active]) {
        e.preventDefault();
        items[active].action();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, items, active, onClose]);

  if (!open) return null;

  const renderIcon = (icon: CommandItem['icon']) => {
    switch (icon) {
      case 'add':
        return <Plus className="h-3.5 w-3.5 text-teal-500" />;
      case 'dash':
        return <LayoutGrid className="h-3.5 w-3.5 text-slate-400" />;
      case 'board':
        return <Kanban className="h-3.5 w-3.5 text-amber-500" />;
      case 'proj':
        return <FolderKanban className="h-3.5 w-3.5 text-violet-500" />;
      case 'task':
        return <CheckSquare className="h-3.5 w-3.5 text-emerald-500" />;
      case 'emp':
      case 'team':
        return <Users className="h-3.5 w-3.5 text-sky-500" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[13vh]">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[3px]" onClick={onClose} />
      <div className="tile relative w-full max-w-lg animate-pop overflow-hidden">
        <div className="flex items-center gap-3 border-b border-[#E4E3DC] px-4 py-3 dark:border-[#222734]">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search people, projects, tasks..."
            className="w-full bg-transparent text-sm text-ink placeholder:text-slate-400 focus:outline-none focus-visible:ring-0 dark:text-white"
          />
          <kbd className="rounded border border-[#E4E3DC] px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 dark:border-[#2A3042]">
            ESC
          </kbd>
        </div>

        <div className="max-h-[340px] overflow-y-auto p-1.5">
          {items.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">No matches</p>
          ) : (
            items.map((item, idx) => {
              const showGroup = idx === 0 || items[idx - 1].group !== item.group;
              return (
                <div key={item.id}>
                  {showGroup && (
                    <div className="px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {item.group}
                    </div>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setActive(idx)}
                    onClick={item.action}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left transition ${
                      idx === active
                        ? 'bg-teal-500/10 text-ink dark:bg-teal-400/15 dark:text-white'
                        : 'text-slate-700 hover:bg-stone-50 dark:text-slate-300 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#E4E3DC] bg-white dark:border-[#252B3B] dark:bg-[#171B26]">
                      {renderIcon(item.icon)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 truncate text-xs font-semibold">
                        {item.dot && <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${item.dot}`} />}
                        <span className="truncate">{item.label}</span>
                      </p>
                      <p className="truncate text-[11px] text-slate-400">{item.subtitle}</p>
                    </div>
                    {idx === active && <CornerDownLeft className="h-3.5 w-3.5 text-teal-500" />}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

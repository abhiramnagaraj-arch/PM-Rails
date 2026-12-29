import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Download, X, GripVertical, ArrowUpRight, AlertCircle } from 'lucide-react';
import type { Employee, Project, Vertical } from '../types';
import { api, ApiError } from '../api/client';
import { useToast } from '../context/ToastContext';
import { CORE_VERTICALS, VERTICAL_META } from '../utils/format';
import { downloadCsv } from '../utils/csv';
import { Avatar, ProjectHealthBadge, VerticalBadge } from '../components/Badges';

const ALLOC_DRAG_MIME = 'application/x-avancerpi-allocate';
const ALLOC_STEPS = [25, 50, 75, 100] as const;

const ALLOC_STYLE: Record<number, { active: string; bar: string; pill: string; hint: string }> = {
  25: {
    active: 'bg-sky-600 text-white',
    bar: 'bg-sky-500',
    pill: 'bg-sky-50 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300',
    hint: 'Light (25%)',
  },
  50: {
    active: 'bg-teal-600 text-white',
    bar: 'bg-teal-500',
    pill: 'bg-teal-50 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300',
    hint: 'Shared (50%)',
  },
  75: {
    active: 'bg-amber-600 text-white',
    bar: 'bg-amber-500',
    pill: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
    hint: 'Primary (75%)',
  },
  100: {
    active: 'bg-violet-600 text-white',
    bar: 'bg-violet-500',
    pill: 'bg-violet-50 text-violet-800 dark:bg-violet-500/15 dark:text-violet-300',
    hint: 'Dedicated (100%)',
  },
};

function getAllocTier(pct: number) {
  if (pct >= 100) return ALLOC_STYLE[100];
  if (pct >= 75) return ALLOC_STYLE[75];
  if (pct >= 50) return ALLOC_STYLE[50];
  return ALLOC_STYLE[25];
}

function getCapacityBand(totalPct: number) {
  if (totalPct > 100) {
    return {
      bar: 'bg-rose-500',
      badge: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
    };
  }
  if (totalPct >= 75) {
    return {
      bar: 'bg-amber-500',
      badge: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
    };
  }
  if (totalPct > 0) {
    return {
      bar: 'bg-teal-500',
      badge: 'bg-teal-50 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300',
    };
  }
  return {
    bar: 'bg-zinc-300 dark:bg-zinc-700',
    badge: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  };
}

export function AllocatePage({
  projects,
  employees,
  canManage,
  onChanged,
}: {
  projects: Project[];
  employees: Employee[];
  canManage: boolean;
  onChanged: () => void;
}) {
  const { showToast } = useToast();
  const [crewQuery, setCrewQuery] = useState('');
  const [crewVertical, setCrewVertical] = useState<'all' | Vertical>('all');
  const [benchOnly, setBenchOnly] = useState(false);
  const [projVertical, setProjVertical] = useState<'all' | Vertical>('all');
  const [hoverProjectId, setHoverProjectId] = useState<number | null>(null);
  const [defaultAlloc, setDefaultAlloc] = useState<number>(50);

  const visibleCrew = employees.filter((e) => {
    const matchQ =
      !crewQuery.trim() ||
      `${e.name} ${e.role}`.toLowerCase().includes(crewQuery.trim().toLowerCase());
    const matchV = crewVertical === 'all' || e.vertical === crewVertical;
    const matchBench = !benchOnly || e.allocated_percent < 100;
    return matchQ && matchV && matchBench;
  });

  const activeProjects = projects.filter(
    (p) => p.status === 'active' && (projVertical === 'all' || p.vertical === projVertical),
  );

  const assignToProject = async (project: Project, employeeId: number) => {
    if (!canManage) return;
    const emp = employees.find((e) => e.id === employeeId);
    if (!emp) return;
    if (project.members.some((m) => m.id === employeeId)) {
      showToast(`${emp.name} is already on ${project.name}`, 'info');
      return;
    }
    try {
      await api.projects.addMember(project.id, employeeId, defaultAlloc);
      showToast(`Added ${emp.name} (${defaultAlloc}%) to ${project.name}`, 'success');
      onChanged();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Allocation failed', 'error');
    }
  };

  const updateAlloc = async (projectId: number, employeeId: number, pct: number) => {
    if (!canManage) return;
    try {
      await api.projects.updateMember(projectId, employeeId, pct);
      onChanged();
    } catch {
      showToast('Could not update allocation', 'error');
    }
  };

  const removeFromProject = async (project: Project, employeeId: number, memberName: string) => {
    if (!canManage) return;
    try {
      await api.projects.removeMember(project.id, employeeId);
      showToast(`Removed ${memberName} from ${project.name}`, 'info');
      onChanged();
    } catch {
      showToast('Could not remove member', 'error');
    }
  };

  const exportAllocationCsv = () => {
    const rows: unknown[][] = [];
    projects.forEach((p) => {
      if (p.members.length === 0) {
        rows.push([p.name, p.vertical, p.status, p.health, 'Unstaffed', '', '0%']);
      } else {
        p.members.forEach((m) => {
          rows.push([p.name, p.vertical, p.status, p.health, m.name, m.role, `${m.allocation_percent}%`]);
        });
      }
    });
    downloadCsv(
      'avancerpi-allocations.csv',
      ['Project', 'Vertical', 'Status', 'Health', 'Member', 'Role', 'Allocation'],
      rows,
    );
    showToast('Exported avancerpi-allocations.csv', 'success');
  };

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">Resource Planner</h1>
          <p className="page-subtitle">
            {canManage
              ? 'Drag people into projects to staff teams. Adjust commitment directly with 25 / 50 / 75 / 100%.'
              : 'Live staffing overview across all active projects.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canManage && (
            <div className="inline-flex items-center gap-1 rounded-lg bg-[#ECEAE4] p-1 dark:bg-[#1A1A1F]">
              <span className="px-2 text-[11px] font-medium text-[#6B6862] dark:text-[#9A9AA3]">
                Default
              </span>
              {ALLOC_STEPS.map((step) => (
                <button
                  key={step}
                  type="button"
                  onClick={() => setDefaultAlloc(step)}
                  title={ALLOC_STYLE[step].hint}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium tabular-nums transition ${
                    defaultAlloc === step
                      ? ALLOC_STYLE[step].active
                      : 'text-[#66635D] hover:text-[#18181B] dark:text-[#9A9AA3] dark:hover:text-white'
                  }`}
                >
                  {step}%
                </button>
              ))}
            </div>
          )}

          <button type="button" onClick={exportAllocationCsv} className="btn-ghost">
            <Download className="h-4 w-4" /> Export CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Calm Crew Pool */}
        <aside className="tile flex flex-col p-5 xl:sticky xl:top-20 xl:col-span-4 xl:max-h-[calc(100vh-116px)]">
          <div className="flex items-center justify-between">
            <h2 className="section-title">Crew ({visibleCrew.length})</h2>
            <button
              type="button"
              onClick={() => setBenchOnly((b) => !b)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                benchOnly
                  ? 'bg-[#18181B] text-white dark:bg-[#F4F4F5] dark:text-[#0C0C0E]'
                  : 'bg-[#F4F3EF] text-[#5C5A55] hover:bg-[#ECEAE4] dark:bg-[#222228] dark:text-zinc-300'
              }`}
            >
              {benchOnly ? 'Available only ✓' : 'Available only'}
            </button>
          </div>

          <div className="relative mt-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
            <input
              value={crewQuery}
              onChange={(e) => setCrewQuery(e.target.value)}
              placeholder="Search people..."
              className="field py-1.5 pl-9 text-[13px]"
            />
          </div>

          <div className="mt-3 flex items-center justify-between text-[11px] text-[#6B6862] dark:text-[#9A9AA3]">
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-500" />Free</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-teal-500" />Partial</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber-500" />Full</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-rose-500" />Over</span>
          </div>

          <div className="no-scrollbar mt-3 flex items-center gap-1 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setCrewVertical('all')}
              className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                crewVertical === 'all'
                  ? 'bg-[#18181B] text-white dark:bg-[#F4F4F5] dark:text-[#0C0C0E]'
                  : 'text-[#6B6862] hover:bg-[#F4F3EF] dark:text-[#9A9AA3] dark:hover:bg-[#1E1E24]'
              }`}
            >
              All
            </button>
            {([...CORE_VERTICALS, 'leadership'] as Vertical[]).map((v) => {
              const meta = VERTICAL_META[v];
              const active = crewVertical === v;
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => setCrewVertical(active ? 'all' : v)}
                  className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? 'bg-[#18181B] text-white dark:bg-[#F4F4F5] dark:text-[#0C0C0E]'
                      : 'text-[#6B6862] hover:bg-[#F4F3EF] dark:text-[#9A9AA3] dark:hover:bg-[#1E1E24]'
                  }`}
                >
                  {meta.short}
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex-1 space-y-2 overflow-y-auto pr-1">
            {visibleCrew.map((emp) => {
              const band = getCapacityBand(emp.allocated_percent);
              return (
                <div
                  key={emp.id}
                  draggable={canManage}
                  onDragStart={(e) => {
                    if (!canManage) return;
                    e.dataTransfer.setData(ALLOC_DRAG_MIME, String(emp.id));
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  className={`tonal p-3 transition ${
                    canManage ? 'cursor-grab hover:bg-[#ECEAE4] active:cursor-grabbing dark:hover:bg-[#24242B]' : ''
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {canManage && <GripVertical className="h-3.5 w-3.5 shrink-0 text-zinc-400" />}
                    <Avatar name={emp.name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-[#18181B] dark:text-[#F4F4F5]">
                        {emp.name}
                      </p>
                      <p className="truncate text-xs text-[#8A8780] dark:text-[#7E7E87]">
                        {emp.role}
                      </p>
                    </div>
                    <span className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums ${band.badge}`}>
                      {emp.allocated_percent > 100 && <AlertCircle className="h-3 w-3" />}
                      {emp.allocated_percent}%
                    </span>
                  </div>
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E3E1DB] dark:bg-[#2A2A32]">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${band.bar}`}
                      style={{ width: `${emp.allocated_percent > 0 ? Math.max(Math.min(100, emp.allocated_percent), 6) : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Right: Spacious Project Rosters */}
        <section className="space-y-5 xl:col-span-8">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setProjVertical('all')}
              className={`rounded-lg px-3 py-1.5 text-[13px] font-medium transition ${
                projVertical === 'all'
                  ? 'bg-[#18181B] text-white dark:bg-[#F4F4F5] dark:text-[#0C0C0E]'
                  : 'text-[#66635D] hover:bg-[#ECEAE4] dark:text-[#9A9AA3] dark:hover:bg-[#1E1E24]'
              }`}
            >
              All projects ({projects.filter((p) => p.status === 'active').length})
            </button>
            {CORE_VERTICALS.map((v) => {
              const meta = VERTICAL_META[v];
              const active = projVertical === v;
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => setProjVertical(active ? 'all' : v)}
                  className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-[13px] font-medium transition ${
                    active
                      ? 'bg-[#18181B] text-white dark:bg-[#F4F4F5] dark:text-[#0C0C0E]'
                      : 'text-[#66635D] hover:bg-[#ECEAE4] dark:text-[#9A9AA3] dark:hover:bg-[#1E1E24]'
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
                  {meta.label}
                </button>
              );
            })}
          </div>

          <div className="space-y-5">
            {activeProjects.map((project) => {
              const isDropOver = hoverProjectId === project.id;
              const totalFte = (
                project.members.reduce((sum, m) => sum + m.allocation_percent, 0) / 100
              ).toFixed(2);
              const unassignedToProj = employees.filter(
                (e) => !project.members.some((m) => m.id === e.id),
              );

              return (
                <div
                  key={project.id}
                  onDragOver={(e) => {
                    if (canManage && e.dataTransfer.types.includes(ALLOC_DRAG_MIME)) {
                      e.preventDefault();
                      setHoverProjectId(project.id);
                    }
                  }}
                  onDragLeave={() => setHoverProjectId((id) => (id === project.id ? null : id))}
                  onDrop={(e) => {
                    setHoverProjectId(null);
                    if (!canManage) return;
                    const idStr = e.dataTransfer.getData(ALLOC_DRAG_MIME);
                    if (idStr) assignToProject(project, Number(idStr));
                  }}
                  className={`tile p-6 transition-all ${
                    isDropOver ? 'border-teal-500 ring-2 ring-teal-500/25' : ''
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <VerticalBadge vertical={project.vertical} />
                        <ProjectHealthBadge health={project.health} />
                      </div>
                      <Link
                        to={`/projects/${project.id}`}
                        className="mt-2 inline-flex items-center gap-1.5 text-[17px] font-semibold tracking-[-0.015em] text-[#18181B] hover:text-teal-700 dark:text-[#F4F4F5] dark:hover:text-teal-400"
                      >
                        <span>{project.name}</span>
                        <ArrowUpRight className="h-4 w-4 text-[#A09D96]" />
                      </Link>
                    </div>

                    <div className="text-right tabular-nums">
                      <p className="text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                        {totalFte} FTE
                      </p>
                      <p className="text-xs text-[#8A8780] dark:text-[#71717A]">
                        {project.members.length} assigned
                      </p>
                    </div>
                  </div>

                  {isDropOver && (
                    <div className="mt-4 rounded-lg border border-dashed border-teal-500 bg-teal-50 py-2.5 text-center text-[13px] font-medium text-teal-800 dark:bg-teal-500/10 dark:text-teal-300">
                      Drop to add at {defaultAlloc}%
                    </div>
                  )}

                  {/* Clean Spacious Roster Rows */}
                  <div className="mt-5 divide-y divide-[#ECEAE4] dark:divide-[#242429]">
                    {project.members.length === 0 ? (
                      <div className="rounded-lg bg-[#FAF9F6] py-8 text-center text-sm text-[#8A8780] dark:bg-[#1A1A1F]">
                        {canManage ? 'Drag a teammate from the crew pool to staff this project.' : 'No members allocated yet.'}
                      </div>
                    ) : (
                      project.members.map((m) => {
                        const tier = getAllocTier(m.allocation_percent);
                        return (
                          <div key={m.id} className="py-3.5 first:pt-0 last:pb-0">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div className="flex min-w-0 items-center gap-3">
                                <Avatar name={m.name} size="sm" />
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-medium text-[#18181B] dark:text-[#F4F4F5]">
                                    {m.name}
                                  </p>
                                  <p className="truncate text-xs text-[#8A8780] dark:text-[#7E7E87]">
                                    {m.role}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-2">
                                {canManage ? (
                                  <>
                                    <div className="inline-flex rounded-lg bg-[#F4F3EF] p-0.5 dark:bg-[#1D1D23]">
                                      {ALLOC_STEPS.map((step) => {
                                        const selected = m.allocation_percent === step;
                                        return (
                                          <button
                                            key={step}
                                            type="button"
                                            onClick={() => !selected && updateAlloc(project.id, m.id, step)}
                                            title={ALLOC_STYLE[step].hint}
                                            className={`rounded-md px-2.5 py-1 text-xs font-medium tabular-nums transition ${
                                              selected
                                                ? ALLOC_STYLE[step].active
                                                : 'text-[#66635D] hover:text-[#18181B] dark:text-zinc-400 dark:hover:text-white'
                                            }`}
                                          >
                                            {step}%
                                          </button>
                                        );
                                      })}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => removeFromProject(project, m.id, m.name)}
                                      aria-label={`Remove ${m.name}`}
                                      className="icon-btn hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                                    >
                                      <X className="h-4 w-4" />
                                    </button>
                                  </>
                                ) : (
                                  <span className={`rounded-md px-2.5 py-1 text-xs font-semibold tabular-nums ${tier.pill}`}>
                                    {m.allocation_percent}%
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[#EEECE7] dark:bg-[#232328]">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${tier.bar}`}
                                style={{ width: `${Math.min(100, m.allocation_percent)}%` }}
                              />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {canManage && unassignedToProj.length > 0 && (
                    <div className="mt-5 border-t border-[#ECEAE4] pt-4 dark:border-[#242429]">
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          if (!e.target.value) return;
                          assignToProject(project, Number(e.target.value));
                          e.target.value = '';
                        }}
                        className="field py-2 text-[13px]"
                      >
                        <option value="">+ Add teammate to {project.name}...</option>
                        {unassignedToProj.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.name} · {emp.role} ({emp.allocated_percent}% booked)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}

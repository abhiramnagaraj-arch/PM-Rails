import { useState } from 'react';
import { GripHorizontal, Search, X, Filter } from 'lucide-react';
import type { Employee } from '../types';
import { HEALTH_META, VERTICAL_META, firstName } from '../utils/format';
import { Avatar } from './Badges';

export const EMPLOYEE_DRAG_MIME = 'application/x-avancerpi-employee';

export function CrewStrip({
  employees,
  activeAssigneeId,
  canManage = true,
  currentEmployeeId = null,
  onToggleFilter,
}: {
  employees: Employee[];
  activeAssigneeId: string;
  canManage?: boolean;
  currentEmployeeId?: number | null;
  onToggleFilter: (empId: string) => void;
}) {
  const [filterText, setFilterText] = useState('');

  const filtered = filterText.trim()
    ? employees.filter((e) =>
        `${e.name} ${e.role}`.toLowerCase().includes(filterText.trim().toLowerCase()),
      )
    : employees;

  return (
    <div className="tile-soft flex items-center gap-2.5 px-3 py-2">
      <div className="hidden shrink-0 items-center gap-1.5 border-r border-slate-200/80 pr-3 text-[11px] font-bold text-slate-600 dark:border-slate-700/80 dark:text-slate-300 sm:flex">
        {canManage ? (
          <>
            <GripHorizontal className="h-3.5 w-3.5 text-teal-500" />
            <span>Drag crew</span>
          </>
        ) : (
          <>
            <Filter className="h-3.5 w-3.5 text-teal-500" />
            <span>Filter crew</span>
          </>
        )}
      </div>

      <div className="relative w-28 shrink-0 sm:w-36">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400" />
        <input
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
          placeholder="Filter crew..."
          className="w-full rounded-lg border border-slate-300/80 bg-white py-1 pl-7 pr-5 text-[11px] font-medium text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-[#0d111a] dark:text-slate-100"
        />
        {filterText && (
          <button
            type="button"
            onClick={() => setFilterText('')}
            aria-label="Clear crew search"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      <div className="no-scrollbar flex flex-1 items-center gap-1.5 overflow-x-auto py-0.5">
        {currentEmployeeId !== null && (
          <button
            type="button"
            onClick={() =>
              onToggleFilter(
                activeAssigneeId === String(currentEmployeeId) ? '' : String(currentEmployeeId),
              )
            }
            className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
              activeAssigneeId === String(currentEmployeeId)
                ? 'border-emerald-500 bg-emerald-600 text-white shadow-sm'
                : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300'
            }`}
          >
            My tasks
          </button>
        )}

        <button
          type="button"
          onClick={() => onToggleFilter(activeAssigneeId === 'unassigned' ? '' : 'unassigned')}
          className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
            activeAssigneeId === 'unassigned'
              ? 'border-teal-500 bg-teal-600 text-white shadow-sm'
              : 'border-dashed border-slate-300 bg-white/60 text-slate-700 hover:border-teal-500/60 hover:text-slate-900 dark:border-slate-600 dark:bg-[#171d2c] dark:text-slate-200 dark:hover:border-teal-400/60'
          }`}
        >
          ? Unassigned
        </button>

        {filtered.map((emp) => {
          const isSelected = activeAssigneeId === String(emp.id);
          const vMeta = VERTICAL_META[emp.vertical];
          const hMeta = HEALTH_META[emp.workload_status];
          return (
            <button
              key={emp.id}
              type="button"
              draggable={canManage}
              onDragStart={(e) => {
                if (!canManage) return;
                e.dataTransfer.setData(EMPLOYEE_DRAG_MIME, String(emp.id));
                e.dataTransfer.effectAllowed = 'copy';
              }}
              onClick={() => onToggleFilter(isSelected ? '' : String(emp.id))}
              title={
                canManage
                  ? `${emp.name} — ${emp.role} (${vMeta.label})\nDrag onto any task to assign · Click to filter`
                  : `${emp.name} — ${emp.role} (${vMeta.label})\nClick to filter tasks`
              }
              className={`flex shrink-0 items-center gap-1.5 rounded-full border py-0.5 pl-1 pr-2.5 text-[11px] font-semibold transition ${
                canManage ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
              } ${
                isSelected
                  ? 'border-teal-500 bg-teal-500/20 text-teal-950 ring-1 ring-teal-500/40 dark:bg-teal-400/25 dark:text-white'
                  : 'border-slate-200/90 bg-white text-slate-800 hover:border-teal-400 hover:shadow-sm dark:border-slate-700/90 dark:bg-[#171d2c] dark:text-slate-100 dark:hover:border-teal-400/70'
              }`}
            >
              <span className="relative">
                <Avatar name={emp.name} size="xs" />
                <span
                  className={`absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full ring-1 ring-white dark:ring-[#171d2c] ${hMeta.dot}`}
                />
              </span>
              <span>{firstName(emp.name)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

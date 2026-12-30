import { useState } from 'react';
import { CheckCircle2, Circle, Clock, RotateCcw, Users } from 'lucide-react';
import type { ProjectDeliveryStatus, ProjectDetail } from '../../types';

const STEPS: { key: ProjectDeliveryStatus; label: string }[] = [
  { key: 'initiated', label: 'Initiated' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'completed', label: 'Completed' },
];

export function DeliveryStatusBadge({ status }: { status: ProjectDeliveryStatus }) {
  const styles: Record<ProjectDeliveryStatus, { label: string; cls: string }> = {
    initiated: {
      label: 'Initiated',
      cls: 'border-slate-300/60 bg-slate-100 text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300',
    },
    in_progress: {
      label: 'In Progress',
      cls: 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-300',
    },
    completed: {
      label: 'Completed',
      cls: 'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300',
    },
  };
  const s = styles[status] ?? styles.initiated;
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${s.cls}`}>
      {s.label}
    </span>
  );
}

export function LifecycleRibbon({
  project,
  onReopen,
  onReallocateAlumni,
}: {
  project: ProjectDetail;
  onReopen: (reason: string) => Promise<void>;
  onReallocateAlumni: () => Promise<void>;
}) {
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const activeIdx = STEPS.findIndex((s) => s.key === project.delivery_status);
  const releasedCount = project.released_members?.length ?? 0;
  const canManageProject = Boolean(project.can_manage_project);

  return (
    <div className="mt-5 space-y-3 border-t border-[#ECEAE4] pt-5 dark:border-[#242429]">
      {/* 3-step horizontal lifecycle stepper */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {STEPS.map((step, idx) => {
            const done = idx < activeIdx || (step.key === 'completed' && activeIdx === 2);
            const current = idx === activeIdx;
            return (
              <div key={step.key} className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                    done
                      ? 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                      : current
                        ? 'bg-[#18181B] text-white dark:bg-[#F4F4F5] dark:text-[#0C0C0E]'
                        : 'bg-[#F0EEEA] text-[#8A8780] dark:bg-[#1B1B20] dark:text-[#666670]'
                  }`}
                >
                  {done ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : current ? (
                    <Clock className="h-3.5 w-3.5" />
                  ) : (
                    <Circle className="h-3.5 w-3.5" />
                  )}
                  {step.label}
                </span>
                {idx < STEPS.length - 1 && (
                  <span className="h-px w-4 bg-[#DDD9D0] dark:bg-[#32323A]" />
                )}
              </div>
            );
          })}

          {(project.reopen_count ?? 0) > 0 && (
            <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
              Reopened ×{project.reopen_count}
            </span>
          )}
        </div>

        {project.can_reopen_project && (
          <button
            type="button"
            onClick={() => setReopenOpen((v) => !v)}
            className="btn-ghost py-1.5 text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reopen project
          </button>
        )}
      </div>

      {/* Completed receipt banner */}
      {project.delivery_status === 'completed' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] px-4 py-3 text-xs text-emerald-900 dark:border-emerald-400/25 dark:bg-emerald-500/10 dark:text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>
              <strong>All {project.counts.total} tasks completed.</strong>{' '}
              {releasedCount > 0
                ? `${releasedCount} team member${releasedCount === 1 ? '' : 's'} automatically released — bandwidth freed.`
                : 'No active resource allocations remain.'}
            </span>
          </div>
          {!project.can_reopen_project && (
            <span className="text-[11px] opacity-80">Only Project Owner or Super Admin can reopen</span>
          )}
        </div>
      )}

      {/* Reopen inline form */}
      {reopenOpen && project.can_reopen_project && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await onReopen(reason.trim() || 'Reopened for enhancement / escalation');
              setReason('');
              setReopenOpen(false);
            } finally {
              setBusy(false);
            }
          }}
          className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/[0.07] p-3"
        >
          <input
            autoFocus
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason for reopening (e.g. Enhancement: SSO login or Escalation)..."
            className="field min-w-[220px] flex-1 py-1.5 text-xs"
          />
          <button type="submit" disabled={busy} className="btn-primary py-1.5 text-xs">
            {busy ? 'Reopening...' : 'Confirm Reopen'}
          </button>
          <button type="button" onClick={() => setReopenOpen(false)} className="btn-ghost py-1.5 text-xs">
            Cancel
          </button>
        </form>
      )}

      {/* Reopened banner with 1-click alumni re-allocation */}
      {project.delivery_status === 'in_progress' && (project.reopen_count ?? 0) > 0 && releasedCount > 0 && canManageProject && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/[0.08] px-4 py-3 text-xs text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-200">
          <div>
            <strong>Project reopened.</strong>{' '}
            {project.reopened_reason && <span>{project.reopened_reason} · </span>}
            <span>{releasedCount} previous crew member{releasedCount === 1 ? '' : 's'} can be reassigned.</span>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onReallocateAlumni();
              } finally {
                setBusy(false);
              }
            }}
            className="btn-primary py-1.5 text-xs"
          >
            <Users className="h-3.5 w-3.5" /> Re-assign Previous Crew ({releasedCount})
          </button>
        </div>
      )}
    </div>
  );
}

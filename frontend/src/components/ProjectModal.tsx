import { useEffect, useState, type FormEvent } from 'react';
import { Globe, Lock } from 'lucide-react';
import type { Employee, Project, ProjectStatus, ProjectVisibility, Vertical } from '../types';
import { api, ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { CORE_VERTICALS, VERTICAL_META } from '../utils/format';
import { Modal } from './Modal';

export function ProjectModal({
  open,
  onClose,
  project,
  employees = [],
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  project?: Project | null;
  employees?: Employee[];
  onSaved: (saved: Project) => void;
}) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [vertical, setVertical] = useState<Vertical>('product');
  const [status, setStatus] = useState<ProjectStatus>('active');
  const [visibility, setVisibility] = useState<ProjectVisibility>('public');
  const [ownerId, setOwnerId] = useState<string>('');
  const [memberIds, setMemberIds] = useState<number[]>([]);
  const [dueDate, setDueDate] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(project?.name ?? '');
    setDescription(project?.description ?? '');
    setVertical(project?.vertical ?? 'product');
    setStatus(project?.status ?? 'active');
    setVisibility(project?.visibility ?? 'public');
    setOwnerId(
      project?.owner_id
        ? String(project.owner_id)
        : user?.employee_id
          ? String(user.employee_id)
          : '',
    );
    setMemberIds([]);
    setDueDate(project?.due_date ?? '');
    setError(null);
  }, [open, project, user?.employee_id]);

  const toggleMember = (empId: number) => {
    setMemberIds((prev) =>
      prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId],
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Enter at least 2 characters.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const basePayload = {
        name: name.trim(),
        description: description.trim() || null,
        vertical,
        status,
        visibility,
        owner_id: ownerId ? Number(ownerId) : null,
        due_date: dueDate || null,
      };
      const saved = project
        ? await api.projects.update(project.id, basePayload)
        : await api.projects.create({
            ...basePayload,
            ...(memberIds.length > 0 ? { member_ids: memberIds } : {}),
          });
      showToast(project ? 'Project updated' : 'Project created', 'success');
      onSaved(saved);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to save project.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={project ? 'Edit Project' : 'New Project'}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">Name</label>
          <input
            autoFocus
            type="text"
            className="field"
            placeholder="e.g. Veloce v3"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        {/* Visibility Toggle */}
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
            Visibility
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setVisibility('public')}
              className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                visibility === 'public'
                  ? 'border-teal-500 bg-teal-500/10 text-teal-800 dark:border-teal-400 dark:text-teal-200'
                  : 'border-[#E4E3DC] text-slate-500 hover:bg-stone-50 dark:border-[#252B3B] dark:text-slate-400 dark:hover:bg-slate-800/60'
              }`}
            >
              <Globe className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="text-xs font-bold">Public</p>
                <p className="text-[10px] opacity-80">Everyone can view; members edit</p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setVisibility('private')}
              className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                visibility === 'private'
                  ? 'border-amber-500 bg-amber-500/10 text-amber-800 dark:border-amber-400 dark:text-amber-200'
                  : 'border-[#E4E3DC] text-slate-500 hover:bg-stone-50 dark:border-[#252B3B] dark:text-slate-400 dark:hover:bg-slate-800/60'
              }`}
            >
              <Lock className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="text-xs font-bold">Private</p>
                <p className="text-[10px] opacity-80">Owner &amp; invited team only</p>
              </div>
            </button>
          </div>
        </div>

        {/* Project Owner */}
        {employees.length > 0 && (
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Project Owner
            </label>
            <select
              className="field"
              value={ownerId}
              onChange={(e) => setOwnerId(e.target.value)}
            >
              <option value="">No specific owner</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} ({emp.role})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Initial team selector on create when Private is selected */}
        {!project && visibility === 'private' && employees.length > 0 && (
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Grant Access to Team ({memberIds.length} selected)
            </label>
            <div className="max-h-32 overflow-y-auto rounded-xl border border-[#E4E3DC] p-2 dark:border-[#252B3B]">
              <div className="flex flex-wrap gap-1.5">
                {employees.map((emp) => {
                  const selected = memberIds.includes(emp.id);
                  return (
                    <button
                      key={emp.id}
                      type="button"
                      onClick={() => toggleMember(emp.id)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                        selected
                          ? 'border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-200'
                          : 'border-stone-200 text-slate-600 hover:bg-stone-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5'
                      }`}
                    >
                      {emp.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">Vertical</label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {CORE_VERTICALS.map((v) => {
              const meta = VERTICAL_META[v];
              const active = vertical === v;
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVertical(v)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
                    active
                      ? meta.chip + ' ring-2 ring-current/20'
                      : 'border-[#E4E3DC] bg-transparent text-slate-500 hover:bg-stone-50 dark:border-[#252B3B] dark:text-slate-400 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                  {meta.short}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">Notes</label>
          <textarea
            className="field min-h-[72px] resize-none"
            placeholder="Short scope..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">Status</label>
            <select
              className="field"
              value={status}
              onChange={(e) => setStatus(e.target.value as ProjectStatus)}
            >
              <option value="active">Active</option>
              <option value="archived">Archived</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">Due</label>
            <input
              type="date"
              className="field"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
        </div>

        {error && (
          <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-300">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="btn-ghost">
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? 'Saving...' : project ? 'Save' : 'Create'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

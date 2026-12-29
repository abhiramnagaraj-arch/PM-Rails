import { useEffect, useState, type FormEvent } from 'react';
import type { Project, ProjectStatus, Vertical } from '../types';
import { api, ApiError } from '../api/client';
import { useToast } from '../context/ToastContext';
import { CORE_VERTICALS, VERTICAL_META } from '../utils/format';
import { Modal } from './Modal';

export function ProjectModal({
  open,
  onClose,
  project,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  project?: Project | null;
  onSaved: (saved: Project) => void;
}) {
  const { showToast } = useToast();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [vertical, setVertical] = useState<Vertical>('product');
  const [status, setStatus] = useState<ProjectStatus>('active');
  const [dueDate, setDueDate] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(project?.name ?? '');
    setDescription(project?.description ?? '');
    setVertical(project?.vertical ?? 'product');
    setStatus(project?.status ?? 'active');
    setDueDate(project?.due_date ?? '');
    setError(null);
  }, [open, project]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Enter at least 2 characters.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim() || null,
        vertical,
        status,
        due_date: dueDate || null,
      };
      const saved = project
        ? await api.projects.update(project.id, payload)
        : await api.projects.create(payload);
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

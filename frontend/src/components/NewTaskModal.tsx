import { useEffect, useState, type FormEvent } from 'react';
import type { Employee, Project, Task, TaskPriority, TaskStatus } from '../types';
import { api, ApiError } from '../api/client';
import { useToast } from '../context/ToastContext';
import { Modal } from './Modal';

export function NewTaskModal({
  open,
  onClose,
  projects,
  employees,
  defaultProjectId,
  defaultStatus = 'todo',
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  projects: Project[];
  employees: Employee[];
  defaultProjectId?: number;
  defaultStatus?: TaskStatus;
  onCreated: (task: Task) => void;
}) {
  const { showToast } = useToast();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [projectId, setProjectId] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle('');
    setDescription('');
    setProjectId(String(defaultProjectId ?? projects[0]?.id ?? ''));
    setAssigneeId('');
    setStatus(defaultStatus);
    setPriority('medium');
    setDueDate('');
    setError(null);
  }, [open, defaultProjectId, defaultStatus, projects]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!projectId) {
      setError('Pick a project first.');
      return;
    }
    if (title.trim().length < 2) {
      setError('Enter at least 2 characters.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const task = await api.tasks.create({
        project_id: Number(projectId),
        assignee_id: assigneeId ? Number(assigneeId) : null,
        title: title.trim(),
        description: description.trim() || null,
        status,
        priority,
        due_date: dueDate || null,
      });
      showToast('Task added', 'success');
      onCreated(task);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to create task.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="New Task">
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <input
            autoFocus
            type="text"
            className="field font-medium"
            placeholder="What needs to get done?"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <textarea
          className="field min-h-[70px] resize-none text-xs"
          placeholder="Notes (optional)"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">Project</label>
            <select className="field" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">Owner</label>
            <select className="field" value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
              <option value="">Unassigned</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} · {emp.role}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">Status</label>
            <select className="field" value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
              <option value="todo">Todo</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Done</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">Priority</label>
            <select className="field" value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)}>
              <option value="low">Low</option>
              <option value="medium">Med</option>
              <option value="high">High</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">Due</label>
            <input type="date" className="field" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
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
          <button type="submit" className="btn-primary" disabled={saving || projects.length === 0}>
            {saving ? 'Adding...' : 'Add Task'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

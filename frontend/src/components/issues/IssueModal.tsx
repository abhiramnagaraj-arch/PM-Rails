import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { Employee, Issue, IssueSeverity, Project, Task } from '../../types';
import { api, ApiError } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Modal } from '../Modal';

function canParticipateInProject(project: Project, user: ReturnType<typeof useAuth>['user']) {
  if (!user) return false;
  if (typeof project.can_participate === 'boolean') return project.can_participate;
  if (user.role === 'super_admin') return true;
  if (user.employee_id == null) return false;
  return project.owner_id === user.employee_id || project.members.some((m) => m.id === user.employee_id);
}

export function IssueModal({
  open,
  onClose,
  projects,
  employees,
  defaultProjectId,
  defaultTaskId,
  projectTasks = [],
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  projects: Project[];
  employees: Employee[];
  defaultProjectId?: number;
  defaultTaskId?: number;
  projectTasks?: Task[];
  onCreated: (issue: Issue) => void;
}) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [projectId, setProjectId] = useState('');
  const [taskId, setTaskId] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [severity, setSeverity] = useState<IssueSeverity>('medium');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const eligibleProjects = useMemo(
    () =>
      projects.filter(
        (p) => !p.is_archived && p.status !== 'archived' && canParticipateInProject(p, user),
      ),
    [projects, user],
  );

  const selectedProject = useMemo(() => {
    const pid = Number(projectId);
    return eligibleProjects.find((p) => p.id === pid) ?? projects.find((p) => p.id === pid) ?? null;
  }, [eligibleProjects, projects, projectId]);

  const eligibleAssignees = useMemo(() => {
    if (!selectedProject) return [];
    const allowedIds = new Set<number>(selectedProject.members.map((m) => m.id));
    if (selectedProject.owner_id != null) allowedIds.add(selectedProject.owner_id);
    return employees.filter((emp) => allowedIds.has(emp.id));
  }, [selectedProject, employees]);

  useEffect(() => {
    if (!open) return;
    setTitle('');
    setDescription('');
    setProjectId(String(defaultProjectId ?? eligibleProjects[0]?.id ?? ''));
    setTaskId(defaultTaskId ? String(defaultTaskId) : '');
    setAssigneeId('');
    setSeverity('medium');
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultProjectId, defaultTaskId]);

  useEffect(() => {
    if (assigneeId && !eligibleAssignees.some((e) => e.id === Number(assigneeId))) {
      setAssigneeId('');
    }
  }, [assigneeId, eligibleAssignees]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!projectId) {
      setError('Pick a project.');
      return;
    }
    if (title.trim().length < 2) {
      setError('Enter at least 2 characters.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const created = await api.issues.create(Number(projectId), {
        title: title.trim(),
        description: description.trim() || null,
        task_id: taskId ? Number(taskId) : null,
        assignee_id: assigneeId ? Number(assigneeId) : null,
        severity,
      });
      showToast('Issue raised & project team notified', 'success');
      onCreated(created);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to raise issue.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Raise Issue">
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">Title</label>
          <input
            autoFocus
            type="text"
            className="field"
            placeholder="Describe the bug, blocker, or risk..."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">Description</label>
          <textarea
            className="field min-h-[80px] resize-none text-xs"
            placeholder="Steps to reproduce, impact, or notes..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        {eligibleProjects.length === 0 && (
          <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-800 dark:text-amber-200">
            You can only raise issues on active projects where you are the Project Owner or an active team member.
          </p>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">Project</label>
            <select
              className="field"
              value={projectId}
              disabled={Boolean(defaultProjectId) || eligibleProjects.length === 0}
              onChange={(e) => {
                setProjectId(e.target.value);
                setTaskId('');
                setAssigneeId('');
              }}
            >
              {eligibleProjects.length === 0 ? (
                <option value="">No eligible projects</option>
              ) : (
                eligibleProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))
              )}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">Severity</label>
            <select
              className="field"
              value={severity}
              onChange={(e) => setSeverity(e.target.value as IssueSeverity)}
            >
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">Assignee (project team only)</label>
            <select className="field" value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
              <option value="">Unassigned</option>
              {eligibleAssignees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name}
                </option>
              ))}
            </select>
          </div>
          {projectTasks.length > 0 && (
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-500">Linked Task (optional)</label>
              <select className="field" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
                <option value="">None</option>
                {projectTasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>
          )}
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
          <button type="submit" className="btn-primary" disabled={saving || eligibleProjects.length === 0}>
            {saving ? 'Submitting...' : 'Raise Issue'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

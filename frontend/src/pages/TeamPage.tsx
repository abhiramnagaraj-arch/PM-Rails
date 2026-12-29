import { useState, type FormEvent } from 'react';
import { Plus, Search, Pencil, Trash2, UserPlus } from 'lucide-react';
import type { Employee, Project, Vertical } from '../types';
import { api, ApiError } from '../api/client';
import { useToast } from '../context/ToastContext';
import { CORE_VERTICALS, HEALTH_META, VERTICAL_META } from '../utils/format';
import { Avatar } from '../components/Badges';
import { MemberDrawer } from '../components/MemberDrawer';
import { ConfirmDialog, Modal } from '../components/Modal';

const MEMBER_DRAG_MIME = 'application/x-avancerpi-move-member';

export function TeamPage({
  employees,
  projects,
  canManage,
  onChanged,
}: {
  employees: Employee[];
  projects: Project[];
  canManage: boolean;
  onChanged: () => void;
}) {
  const { showToast } = useToast();
  const [query, setQuery] = useState('');
  const [hoverVertical, setHoverVertical] = useState<Vertical | null>(null);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [selectedEmpId, setSelectedEmpId] = useState<number | null>(null);

  const [pickerVertical, setPickerVertical] = useState<Vertical | null>(null);
  const [pickerQuery, setPickerQuery] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Employee | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('');
  const [vertical, setVertical] = useState<Vertical>('product');
  const [capacity, setCapacity] = useState(8);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const matches = (e: Employee) =>
    !query.trim() ||
    `${e.name} ${e.role} ${e.email}`.toLowerCase().includes(query.trim().toLowerCase());

  const leaders = employees.filter((e) => e.vertical === 'leadership' && matches(e));

  const openPicker = (targetVertical: Vertical) => {
    setPickerQuery('');
    setPickerVertical(targetVertical);
  };

  const openCreate = (defaultVertical: Vertical = 'product') => {
    setEditing(null);
    setName('');
    setEmail('');
    setRole('');
    setVertical(defaultVertical);
    setCapacity(8);
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (emp: Employee) => {
    setEditing(emp);
    setName(emp.name);
    setEmail(emp.email);
    setRole(emp.role);
    setVertical(emp.vertical);
    setCapacity(emp.capacity_limit);
    setError(null);
    setModalOpen(true);
  };

  const moveMemberToVertical = async (empId: number, targetVertical: Vertical) => {
    const emp = employees.find((e) => e.id === empId);
    if (!emp || emp.vertical === targetVertical) return;
    try {
      await api.employees.update(emp.id, { vertical: targetVertical });
      showToast(`${emp.name} → ${VERTICAL_META[targetVertical].label}`, 'success');
      onChanged();
    } catch {
      showToast('Move failed', 'error');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        name: name.trim(),
        email: email.trim(),
        role: role.trim(),
        vertical,
        capacity_limit: Number(capacity),
      };
      if (editing) {
        await api.employees.update(editing.id, payload);
        showToast('Member updated', 'success');
      } else {
        await api.employees.create(payload);
        showToast('Employee added', 'success');
      }
      setModalOpen(false);
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to save.');
    } finally {
      setSaving(false);
    }
  };

  const pickerCandidates = pickerVertical
    ? employees.filter((e) => {
        if (e.vertical === pickerVertical) return false;
        const q = pickerQuery.trim().toLowerCase();
        return !q || `${e.name} ${e.role} ${VERTICAL_META[e.vertical].label}`.toLowerCase().includes(q);
      })
    : [];

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">Team</h1>
          <p className="page-subtitle">
            {employees.length} people across leadership and 4 delivery verticals
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative w-52 sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search team..."
              className="field py-2 pl-9 text-[13px]"
            />
          </div>
          {canManage && (
            <button type="button" onClick={() => openCreate()} className="btn-primary">
              <Plus className="h-4 w-4" /> New employee
            </button>
          )}
        </div>
      </div>

      {/* Leadership Strip */}
      {leaders.length > 0 && (
        <section className="tile p-6">
          <h2 className="section-title mb-4">Leadership & Operations</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {leaders.map((emp) => (
              <div
                key={emp.id}
                draggable={canManage}
                onDragStart={(e) => {
                  if (!canManage) return;
                  e.dataTransfer.setData(MEMBER_DRAG_MIME, String(emp.id));
                  setDraggingId(emp.id);
                }}
                onDragEnd={() => setDraggingId(null)}
                className={`tonal flex items-center justify-between gap-3 px-4 py-3 ${
                  canManage ? 'cursor-grab' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedEmpId(emp.id)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <Avatar name={emp.name} size="md" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#18181B] hover:text-teal-700 dark:text-[#F4F4F5] dark:hover:text-teal-400">
                      {emp.name}
                    </p>
                    <p className="truncate text-xs text-[#6B6862] dark:text-[#9A9AA3]">
                      {emp.role}
                    </p>
                  </div>
                </button>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => openEdit(emp)}
                    aria-label={`Edit ${emp.name}`}
                    className="icon-btn"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Spacious 2x2 Vertical Grid (no cramped skinny 4-column strips!) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {CORE_VERTICALS.map((v) => {
          const meta = VERTICAL_META[v];
          const members = employees.filter((e) => e.vertical === v && matches(e));
          const isOver = hoverVertical === v;
          return (
            <section
              key={v}
              onDragOver={(e) => {
                if (canManage && e.dataTransfer.types.includes(MEMBER_DRAG_MIME)) {
                  e.preventDefault();
                  setHoverVertical(v);
                }
              }}
              onDragLeave={() => setHoverVertical((cur) => (cur === v ? null : cur))}
              onDrop={(e) => {
                setHoverVertical(null);
                if (!canManage) return;
                const idStr = e.dataTransfer.getData(MEMBER_DRAG_MIME);
                setDraggingId(null);
                if (idStr) moveMemberToVertical(Number(idStr), v);
              }}
              className={`tile p-6 transition-all ${
                isOver ? 'border-teal-500 ring-2 ring-teal-500/25' : ''
              }`}
            >
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className={`h-2.5 w-2.5 rounded-full ${meta.dot}`} />
                  <h2 className="section-title">{meta.label}</h2>
                  <span className="text-xs text-[#8A8780] tabular-nums dark:text-[#71717A]">
                    {members.length}
                  </span>
                </div>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => openPicker(v)}
                    aria-label={`Add existing member to ${meta.label}`}
                    title={`Move an existing teammate into ${meta.label}`}
                    className="btn-ghost py-1 text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add
                  </button>
                )}
              </div>

              <div className="divide-y divide-[#ECEAE4] dark:divide-[#242429]">
                {members.map((emp) => {
                  const hMeta = HEALTH_META[emp.workload_status];
                  const pct = Math.min(
                    100,
                    (emp.active_load_points / Math.max(emp.capacity_limit, emp.active_load_points, 1)) * 100,
                  );
                  return (
                    <div
                      key={emp.id}
                      draggable={canManage}
                      onDragStart={(e) => {
                        if (!canManage) return;
                        e.dataTransfer.setData(MEMBER_DRAG_MIME, String(emp.id));
                        e.dataTransfer.effectAllowed = 'move';
                        setDraggingId(emp.id);
                      }}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setHoverVertical(null);
                      }}
                      className={`flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0 ${
                        canManage ? 'cursor-grab active:cursor-grabbing' : ''
                      } ${draggingId === emp.id ? 'opacity-40' : ''}`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedEmpId(emp.id)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <Avatar name={emp.name} size="sm" />
                        <div className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-[#18181B] hover:text-teal-700 dark:text-[#F4F4F5] dark:hover:text-teal-400">
                            {emp.name}
                          </span>
                          <p className="truncate text-xs text-[#8A8780] dark:text-[#7E7E87]">
                            {emp.role} · {emp.project_count} proj · {emp.active_task_count} open
                          </p>
                        </div>
                      </button>

                      <div className="flex shrink-0 items-center gap-3">
                        <div className="hidden w-20 sm:block">
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EEECE7] dark:bg-[#232328]">
                            <div
                              className={`h-full rounded-full ${hMeta.bar}`}
                              style={{ width: `${emp.active_load_points > 0 ? Math.max(pct, 8) : 0}%` }}
                            />
                          </div>
                        </div>
                        <span className="w-12 text-right text-xs text-[#8A8780] tabular-nums dark:text-[#71717A]">
                          {emp.active_load_points}/{emp.capacity_limit}
                        </span>
                        {canManage && (
                          <div className="flex items-center">
                            <button
                              type="button"
                              onClick={() => openEdit(emp)}
                              aria-label={`Edit ${emp.name}`}
                              className="icon-btn p-1"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDelete(emp)}
                              aria-label={`Delete ${emp.name}`}
                              className="icon-btn p-1 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {/* Existing Member Picker Modal */}
      <Modal
        open={pickerVertical !== null}
        onClose={() => setPickerVertical(null)}
        title={pickerVertical ? `Add member to ${VERTICAL_META[pickerVertical].label}` : 'Add member'}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              autoFocus
              value={pickerQuery}
              onChange={(e) => setPickerQuery(e.target.value)}
              placeholder="Type a team member's name..."
              className="field pl-9"
            />
          </div>

          <div className="max-h-72 divide-y divide-[#ECEAE4] overflow-y-auto dark:divide-[#242429]">
            {pickerCandidates.length === 0 ? (
              <p className="py-6 text-center text-sm text-[#8A8780]">
                No matching members from other verticals.
              </p>
            ) : (
              pickerCandidates.map((emp) => (
                <button
                  key={emp.id}
                  type="button"
                  onClick={async () => {
                    if (!pickerVertical) return;
                    await moveMemberToVertical(emp.id, pickerVertical);
                    setPickerVertical(null);
                  }}
                  className="flex w-full items-center gap-3 py-2.5 text-left transition hover:opacity-80"
                >
                  <Avatar name={emp.name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-[#18181B] dark:text-white">
                      {emp.name}
                    </p>
                    <p className="truncate text-xs text-[#8A8780] dark:text-[#7E7E87]">
                      {emp.role} · currently {VERTICAL_META[emp.vertical].label}
                    </p>
                  </div>
                  <UserPlus className="h-4 w-4 shrink-0 text-[#6B6862] dark:text-zinc-400" />
                </button>
              ))
            )}
          </div>

          <div className="flex items-center justify-between border-t border-[#ECEAE4] pt-3 dark:border-[#242429]">
            <span className="text-xs text-[#8A8780]">New hire?</span>
            <button
              type="button"
              onClick={() => {
                const target = pickerVertical ?? 'product';
                setPickerVertical(null);
                openCreate(target);
              }}
              className="text-xs font-medium text-[#18181B] underline underline-offset-4 dark:text-zinc-200"
            >
              Create new employee
            </button>
          </div>
        </div>
      </Modal>

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit member' : 'New employee'}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-[#27272A] dark:text-zinc-300">
              Full name
            </label>
            <input autoFocus className="field" placeholder="e.g. Jordan Rivera" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-[#27272A] dark:text-zinc-300">
              Email
            </label>
            <input type="email" className="field" placeholder="name@avancerpi.local" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="mb-1.5 block text-[13px] font-medium text-[#27272A] dark:text-zinc-300">
                Role / Designation
              </label>
              <input className="field" placeholder="Cloud Native Engineer" value={role} onChange={(e) => setRole(e.target.value)} />
            </div>
            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-[#27272A] dark:text-zinc-300">
                Max load
              </label>
              <input type="number" min={1} max={50} className="field tabular-nums" value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} />
            </div>
          </div>
          <p className="-mt-2 text-xs text-[#8A8780] dark:text-[#7E7E87]">
            Weighted task limit (High = 3, Med = 2, Low = 1). Exceeding flags the member as Heavy.
          </p>
          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-[#27272A] dark:text-zinc-300">
              Vertical
            </label>
            <select className="field" value={vertical} onChange={(e) => setVertical(e.target.value as Vertical)}>
              <option value="product">Product</option>
              <option value="infrastructure">Infrastructure</option>
              <option value="automation">Automation</option>
              <option value="cloud_native">Cloud Native</option>
              <option value="leadership">Leadership</option>
            </select>
          </div>
          {error && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-ghost">Cancel</button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Saving...' : editing ? 'Save changes' : 'Create employee'}
            </button>
          </div>
        </form>
      </Modal>

      <MemberDrawer
        employeeId={selectedEmpId}
        projects={projects}
        canManage={canManage}
        onClose={() => setSelectedEmpId(null)}
        onChanged={onChanged}
      />

      <ConfirmDialog
        open={!!pendingDelete}
        onClose={() => setPendingDelete(null)}
        onConfirm={async () => {
          if (!pendingDelete) return;
          setDeleting(true);
          try {
            await api.employees.remove(pendingDelete.id);
            showToast('Removed — tasks kept as Unassigned', 'info');
            setPendingDelete(null);
            onChanged();
          } finally {
            setDeleting(false);
          }
        }}
        loading={deleting}
        title="Remove member?"
        confirmLabel="Remove"
        message={pendingDelete ? `${pendingDelete.name}'s tasks will become Unassigned (no history lost).` : ''}
      />
    </div>
  );
}

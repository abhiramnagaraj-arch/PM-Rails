import { useEffect, useState, type FormEvent } from 'react';
import { KeyRound, Lock, Search, Shield, UserCheck, UserX } from 'lucide-react';
import { api, ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { AuthUser, UserRole } from '../types';
import { Avatar } from './Badges';
import { Modal } from './Modal';

export function ChangePasswordModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { showToast } = useToast();
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCurrentPw('');
    setNewPw('');
    setError(null);
  }, [open]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (newPw.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api.auth.changePassword(currentPw, newPw);
      showToast('Password updated', 'success');
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to update password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Change Password" maxWidth="max-w-sm">
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
            Current password
          </label>
          <input
            autoFocus
            type="password"
            className="field"
            value={currentPw}
            onChange={(e) => setCurrentPw(e.target.value)}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
            New password
          </label>
          <input
            type="password"
            className="field"
            placeholder="Minimum 6 characters"
            value={newPw}
            onChange={(e) => setNewPw(e.target.value)}
          />
        </div>
        {error && (
          <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-200">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="btn-ghost">Cancel</button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? 'Updating...' : 'Update Password'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

const ROLE_DISPLAY: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  member: 'Member',
};

export function ManageAccessModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { user: currentUser, isSuperAdmin } = useAuth();
  const { showToast } = useToast();
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [resetUserId, setResetUserId] = useState<number | null>(null);
  const [tempPassword, setTempPassword] = useState('');
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setResetUserId(null);
    setTempPassword('');
    setLoading(true);
    api.auth
      .listUsers()
      .then(setUsers)
      .catch(() => showToast('Unable to load users', 'error'))
      .finally(() => setLoading(false));
  }, [open, showToast]);

  const filtered = users.filter(
    (u) =>
      !query.trim() ||
      `${u.name} ${u.email} ${u.role} ${u.employee_role ?? ''} ${u.is_active ? 'active' : 'inactive'}`
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );

  const canManageTarget = (target: AuthUser) => {
    if (isSuperAdmin) return true;
    return target.role === 'member';
  };

  const handleRoleChange = async (target: AuthUser, nextRole: UserRole) => {
    if (target.role === nextRole) return;
    try {
      const updated = await api.auth.updateRole(target.id, nextRole);
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      showToast(`${target.name} → ${ROLE_DISPLAY[nextRole]}`, 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Role update failed', 'error');
    }
  };

  const handleToggleStatus = async (target: AuthUser) => {
    const nextActive = !target.is_active;
    try {
      const updated = await api.auth.updateStatus(target.id, nextActive);
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      showToast(
        nextActive ? `${target.name} reactivated` : `${target.name} deactivated`,
        nextActive ? 'success' : 'info',
      );
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Status update failed', 'error');
    }
  };

  const handleResetPassword = async (e: FormEvent, target: AuthUser) => {
    e.preventDefault();
    if (tempPassword.length < 6) {
      showToast('Temporary password must be at least 6 characters', 'error');
      return;
    }
    setResetting(true);
    try {
      await api.auth.resetPassword(target.id, tempPassword);
      showToast(`Password reset for ${target.name}`, 'success');
      setResetUserId(null);
      setTempPassword('');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Password reset failed', 'error');
    } finally {
      setResetting(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Manage Access & Accounts" maxWidth="max-w-2xl">
      <div className="space-y-3">
        <p className="flex items-start gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-500" />
          <span>
            <strong>Super Admin</strong> (system account) overrides everyone.{' '}
            <strong>Admin</strong> (CEO &amp; PMs) manages <strong>Member</strong> accounts &amp; projects.
            Deactivating blocks login immediately.
          </span>
        </p>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter users by name, email, role, or status..."
            className="field py-1.5 pl-8 text-xs"
          />
        </div>

        <div className="max-h-96 space-y-1.5 overflow-y-auto pr-1">
          {loading ? (
            <p className="py-8 text-center text-xs text-slate-400">Loading users...</p>
          ) : (
            filtered.map((u) => {
              const isSelf = u.id === currentUser?.id;
              const allowed = canManageTarget(u);
              const isResetOpen = resetUserId === u.id;
              return (
                <div
                  key={u.id}
                  className={`tonal space-y-2 px-3 py-2 ${!u.is_active ? 'opacity-65' : ''}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar name={u.name} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                            {u.name}
                          </p>
                          {u.employee_role && (
                            <span className="hidden rounded bg-stone-200/70 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-white/10 dark:text-slate-300 sm:inline">
                              {u.employee_role}
                            </span>
                          )}
                          {!u.is_active && (
                            <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                              Inactive
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                          {u.email}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {isSuperAdmin ? (
                        <select
                          aria-label={`Role for ${u.name}`}
                          disabled={isSelf}
                          value={u.role}
                          onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
                          className="field w-auto py-1 text-xs font-bold disabled:opacity-60"
                        >
                          <option value="super_admin">Super Admin</option>
                          <option value="admin">Admin (CEO / PM)</option>
                          <option value="member">Member</option>
                        </select>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-black/5 bg-white/70 px-2 py-1 text-[11px] font-bold text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
                          {!allowed && <Lock className="h-3 w-3 text-amber-500" />}
                          {ROLE_DISPLAY[u.role]}
                        </span>
                      )}

                      <button
                        type="button"
                        disabled={!allowed}
                        onClick={() => {
                          if (isResetOpen) {
                            setResetUserId(null);
                            setTempPassword('');
                          } else {
                            setResetUserId(u.id);
                            setTempPassword('');
                          }
                        }}
                        title={allowed ? 'Reset password' : 'Only Super Admin can override Admin accounts'}
                        aria-label={`Reset password for ${u.name}`}
                        className="icon-btn hover:bg-slate-200/70 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-35 dark:hover:bg-white/10 dark:hover:text-white"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        disabled={isSelf || !allowed}
                        onClick={() => handleToggleStatus(u)}
                        title={
                          !allowed
                            ? 'Only Super Admin can override Admin accounts'
                            : u.is_active
                              ? 'Deactivate account'
                              : 'Reactivate account'
                        }
                        aria-label={u.is_active ? `Deactivate ${u.name}` : `Reactivate ${u.name}`}
                        className={`icon-btn disabled:cursor-not-allowed disabled:opacity-35 ${
                          u.is_active
                            ? 'hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400'
                            : 'text-emerald-600 hover:bg-emerald-500/15 dark:text-emerald-400'
                        }`}
                      >
                        {u.is_active ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>

                  {isResetOpen && (
                    <form
                      onSubmit={(e) => handleResetPassword(e, u)}
                      className="flex flex-wrap items-center gap-2 border-t border-black/5 pt-2 dark:border-white/10"
                    >
                      <input
                        autoFocus
                        type="text"
                        value={tempPassword}
                        onChange={(e) => setTempPassword(e.target.value)}
                        placeholder="New temporary password (min 6 chars)"
                        className="field min-w-[180px] flex-1 py-1 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={resetting || tempPassword.length < 6}
                        className="btn-primary py-1 text-xs disabled:opacity-50"
                      >
                        {resetting ? 'Saving...' : 'Set Password'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setResetUserId(null);
                          setTempPassword('');
                        }}
                        className="btn-ghost py-1 text-xs"
                      >
                        Cancel
                      </button>
                    </form>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </Modal>
  );
}

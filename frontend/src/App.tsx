import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, NavLink, Route, Routes, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutGrid,
  GitMerge,
  Kanban,
  FolderKanban,
  Users,
  Search,
  Plus,
  Sun,
  Moon,
  LogOut,
  KeyRound,
  Shield,
  Menu,
  X,
  Lock,
  ChevronsUpDown,
  AlertCircle,
} from 'lucide-react';
import type {
  ActivityLog,
  DashboardSummary,
  Employee,
  Project,
  ProjectStatus,
  Task,
  TaskStatus,
} from './types';
import { api, ApiError } from './api/client';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { VERTICAL_META } from './utils/format';
import { Avatar } from './components/Badges';
import { ChangePasswordModal, ManageAccessModal } from './components/AuthModals';
import { CommandPalette } from './components/CommandPalette';
import { NotificationBell } from './components/notifications/NotificationBell';
import { ProjectModal } from './components/ProjectModal';
import { NewTaskModal } from './components/NewTaskModal';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { AllocatePage } from './pages/AllocatePage';
import { ProjectsPage } from './pages/ProjectsPage';
import { ProjectDetailPage } from './pages/ProjectDetailPage';
import { TaskDetailPage } from './pages/TaskDetailPage';
import { TasksPage } from './pages/TasksPage';
import { TeamPage } from './pages/TeamPage';
import { IssuesPage } from './pages/IssuesPage';
import { IssueDetailPage } from './pages/IssueDetailPage';

function WorkspaceShell() {
  const { user, canManage, isAdmin, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [activity, setActivity] = useState<ActivityLog[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshToken, setRefreshToken] = useState(0);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [accessModalOpen, setAccessModalOpen] = useState(false);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [taskModal, setTaskModal] = useState<{ open: boolean; projectId?: number; status?: TaskStatus }>({
    open: false,
  });

  const loadWorkspace = useCallback(async () => {
    try {
      const [sum, act, projs, emps] = await Promise.all([
        api.dashboard.getSummary(),
        api.activity.list(10),
        api.projects.list({ archived: 'all' }),
        api.employees.list(),
      ]);
      setSummary(sum);
      setActivity(act);
      setProjects(projs);
      setEmployees(emps);
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) {
        showToast(err instanceof ApiError ? err.message : 'API offline', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const bump = useCallback(() => {
    setRefreshToken((n) => n + 1);
    loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleDeleteProject = async (project: Project) => {
    await api.projects.remove(project.id);
    showToast(`Deleted "${project.name}"`, 'info');
    bump();
  };

  const handleToggleArchiveProject = async (project: Project, status: ProjectStatus) => {
    if (status === 'archived') {
      await api.projects.archive(project.id);
      showToast('Project archived — existing tasks are frozen', 'info');
    } else {
      await api.projects.restore(project.id);
      showToast('Project restored', 'success');
    }
    bump();
  };

  const handleDeleteTask = async (task: Task, onAfter?: () => void) => {
    if (!canManage) return;
    try {
      await api.tasks.remove(task.id);
      onAfter?.();
      bump();
      showToast(`Deleted "${task.title}"`, 'info', {
        actionLabel: 'Undo',
        onAction: async () => {
          await api.tasks.create({
            project_id: task.project_id,
            assignee_id: task.assignee_id,
            title: task.title,
            description: task.description,
            status: task.status,
            priority: task.priority,
            due_date: task.due_date,
          });
          showToast('Task restored', 'success');
          onAfter?.();
          bump();
        },
      });
    } catch {
      showToast('Delete failed', 'error');
    }
  };

  const workspaceNav = [
    { to: '/', label: 'Overview', icon: LayoutGrid, end: true },
    { to: '/projects', label: 'Projects', icon: FolderKanban },
    { to: '/board', label: 'All tasks', icon: Kanban },
    { to: '/issues', label: 'Issues', icon: AlertCircle },
  ];

  const orgNav = [
    { to: '/allocate', label: 'Allocate', icon: GitMerge },
    { to: '/team', label: 'Team', icon: Users },
  ];

  const roleLabel: Record<string, string> = {
    super_admin: 'Super Admin',
    admin: 'Admin',
    member: 'Member',
  };

  const activeProjects = projects.filter((p) => !p.is_archived && p.status === 'active');

  const routeProjectId = (() => {
    const m = location.pathname.match(/^\/projects\/(\d+)/);
    return m ? Number(m[1]) : null;
  })();
  const routeProject = routeProjectId ? projects.find((p) => p.id === routeProjectId) ?? null : null;

  const pageMeta = (() => {
    const p = location.pathname;
    if (p === '/') return 'Overview';
    if (p.startsWith('/allocate')) return 'Resource Planner';
    if (/^\/projects\/\d+\/tasks\/\d+/.test(p)) {
      return routeProject ? `Projects / ${routeProject.name} / Task` : 'Projects / Task';
    }
    if (p.startsWith('/tasks/')) return 'Projects / Task';
    if (p.startsWith('/board') || p.startsWith('/tasks')) return 'Projects / All tasks';
    if (p === '/projects') return 'Projects';
    if (p.startsWith('/projects/')) {
      return routeProject ? `Projects / ${routeProject.name}` : 'Projects';
    }
    if (p.startsWith('/team')) return 'Team';
    return 'Pulse';
  })();

  const renderNavLink = (item: { to: string; label: string; icon: typeof LayoutGrid; end?: boolean }) => {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.end}
        onClick={() => setMobileOpen(false)}
        className={({ isActive }) =>
          `flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13.5px] font-medium transition-colors ${
            isActive
              ? 'bg-[#ECEAE4] text-[#18181B] dark:bg-[#222228] dark:text-[#F4F4F5]'
              : 'text-[#66635D] hover:bg-[#F0EEEA] hover:text-[#18181B] dark:text-[#9A9AA3] dark:hover:bg-[#1B1B20] dark:hover:text-[#F4F4F5]'
          }`
        }
      >
        <Icon className="h-[17px] w-[17px] stroke-[1.75]" />
        <span>{item.label}</span>
      </NavLink>
    );
  };

  const sidebarBody = (
    <div className="flex h-full flex-col bg-[#FAF9F6] dark:bg-[#111114]">
      {/* Brand Lockup */}
      <div className="flex items-center justify-between px-5 pb-5 pt-5">
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#18181B] text-[15px] font-semibold text-white dark:bg-[#F4F4F5] dark:text-[#0C0C0E]">
            π
          </span>
          <div className="leading-none">
            <span className="block text-[14px] font-semibold tracking-[-0.02em] text-[#18181B] dark:text-[#F4F4F5]">
              avancerPI
            </span>
            <span className="mt-0.5 block text-[11px] font-medium text-[#8A8780] dark:text-[#71717A]">
              Pulse
            </span>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
          className="icon-btn lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Quick Search Row */}
      <div className="px-3 pb-4">
        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            setPaletteOpen(true);
          }}
          className="flex w-full items-center justify-between rounded-lg border border-[#E6E4DE] bg-white px-3 py-1.5 text-[13px] text-[#8A8780] transition hover:border-[#CFCBC2] hover:text-[#18181B] dark:border-[#25252A] dark:bg-[#17171B] dark:text-[#7E7E87] dark:hover:border-[#34343B] dark:hover:text-zinc-200"
        >
          <span className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5" />
            <span>Search...</span>
          </span>
          <span className="text-[11px] font-medium text-[#A09D96] dark:text-[#5F5F68]">Ctrl K</span>
        </button>
      </div>

      {/* Primary Navigation */}
      <div className="flex-1 overflow-y-auto px-3">
        <div className="space-y-0.5">
          <p className="px-3 pb-1.5 text-[11px] font-medium text-[#8A8780] dark:text-[#6E6E77]">
            Workspace
          </p>
          {workspaceNav.map(renderNavLink)}
        </div>

        <div className="mt-6 space-y-0.5">
          <p className="px-3 pb-1.5 text-[11px] font-medium text-[#8A8780] dark:text-[#6E6E77]">
            Organization
          </p>
          {orgNav.map(renderNavLink)}
        </div>

        <div className="mt-7">
          <div className="flex items-center justify-between px-3 pb-1.5">
            <p className="text-[11px] font-medium text-[#8A8780] dark:text-[#6E6E77]">
              Active projects
            </p>
            {canManage && (
              <button
                type="button"
                onClick={() => {
                  setEditingProject(null);
                  setProjectModalOpen(true);
                  setMobileOpen(false);
                }}
                aria-label="New project"
                className="rounded p-0.5 text-[#8A8780] transition hover:bg-[#ECEAE4] hover:text-[#18181B] dark:hover:bg-[#222228] dark:hover:text-white"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="space-y-0.5">
            {activeProjects.map((proj) => {
              const vMeta = VERTICAL_META[proj.vertical] ?? VERTICAL_META.product;
              const isSelected = routeProjectId === proj.id;
              return (
                <NavLink
                  key={proj.id}
                  to={`/projects/${proj.id}`}
                  onClick={() => setMobileOpen(false)}
                  className={() =>
                    `flex items-center justify-between rounded-lg px-3 py-1.5 text-[13px] transition-colors ${
                      isSelected
                        ? 'bg-[#ECEAE4] font-medium text-[#18181B] dark:bg-[#222228] dark:text-[#F4F4F5]'
                        : 'text-[#66635D] hover:bg-[#F0EEEA] hover:text-[#18181B] dark:text-[#9A9AA3] dark:hover:bg-[#1B1B20] dark:hover:text-zinc-200'
                    }`
                  }
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${vMeta.dot}`} />
                    {proj.visibility === 'private' && (
                      <Lock className="h-3 w-3 shrink-0 text-amber-500" />
                    )}
                    <span className="truncate">{proj.name}</span>
                  </span>
                  <span
                    className="ml-2 shrink-0 text-[11px] text-[#9A9790] tabular-nums dark:text-[#666670]"
                    title={`${proj.counts.completed} done / ${proj.counts.total} tasks`}
                  >
                    {proj.counts.completed}/{proj.counts.total}
                  </span>
                </NavLink>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Utility Rail */}
      <div className="border-t border-[#E6E4DE] p-3 dark:border-[#232328]">
        <button
          type="button"
          onClick={toggleTheme}
          className="mb-1.5 flex w-full items-center justify-between rounded-lg px-3 py-2 text-[13px] font-medium text-[#66635D] transition hover:bg-[#F0EEEA] hover:text-[#18181B] dark:text-[#9A9AA3] dark:hover:bg-[#1B1B20] dark:hover:text-zinc-100"
        >
          <span className="flex items-center gap-2.5">
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
            <span>{theme === 'dark' ? 'Day mode' : 'Night mode'}</span>
          </span>
        </button>

        {user && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setProfileMenuOpen((v) => !v)}
              className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition hover:bg-[#F0EEEA] dark:hover:bg-[#1B1B20]"
            >
              <Avatar name={user.name} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium text-[#18181B] dark:text-[#F4F4F5]">
                  {user.name}
                </p>
                <p className="truncate text-[11px] text-[#8A8780] dark:text-[#7E7E87]">
                  {roleLabel[user.role] || user.role} · {user.email.split('@')[0]}
                </p>
              </div>
              <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-[#9A9790]" />
            </button>

            {profileMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setProfileMenuOpen(false)}
                />
                <div className="tile absolute bottom-full left-0 right-0 z-50 mb-2 animate-pop overflow-hidden p-1.5 shadow-elevated dark:shadow-elevated-dark">
                  <div className="border-b border-[#E6E4DE] px-3 py-2 dark:border-[#25252A]">
                    <p className="truncate text-xs font-medium text-[#18181B] dark:text-white">
                      {user.name}
                    </p>
                    <p className="truncate text-[11px] text-[#8A8780]">{user.email}</p>
                  </div>
                  <div className="py-1">
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          setAccessModalOpen(true);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-[#27272A] hover:bg-[#F4F3EF] dark:text-zinc-200 dark:hover:bg-[#222228]"
                      >
                        <Shield className="h-3.5 w-3.5 text-zinc-500" />
                        Manage access
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        setPwModalOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-[#27272A] hover:bg-[#F4F3EF] dark:text-zinc-200 dark:hover:bg-[#222228]"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-zinc-500" />
                      Change password
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        logout();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign out
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F6F5F2] dark:bg-[#0C0C0E]">
      {/* Fixed Desktop Sidebar */}
      <aside className="hidden w-[252px] shrink-0 border-r border-[#E6E4DE] dark:border-[#222227] lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarBody}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-[264px] border-r border-[#E6E4DE] shadow-elevated dark:border-[#222227]">
            {sidebarBody}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Minimal Quiet Top Bar */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[#E6E4DE]/80 bg-[#F6F5F2]/85 px-5 backdrop-blur-md dark:border-[#222227]/80 dark:bg-[#0C0C0E]/85 lg:px-10">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="icon-btn lg:hidden"
            >
              <Menu className="h-4.5 w-4.5" />
            </button>
            <span className="text-[13px] font-medium text-[#6B6862] dark:text-[#9A9AA3]">
              {pageMeta}
            </span>
            {!canManage && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#ECEAE4] px-2.5 py-0.5 text-[11px] font-medium text-[#5C5A55] dark:bg-[#1E1E23] dark:text-zinc-300">
                <Lock className="h-3 w-3" /> View only
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <NotificationBell />
            {canManage && (
              <button
                type="button"
                onClick={() => setTaskModal({ open: true, projectId: routeProjectId ?? undefined })}
                className="btn-primary py-1.5"
              >
                <Plus className="h-3.5 w-3.5" />
                New task
              </button>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1240px] flex-1 px-5 py-7 lg:px-10 lg:py-9">
          <Routes>
            <Route
              path="/"
              element={
                <DashboardPage
                  summary={summary}
                  activity={activity}
                  loading={loading}
                  canManage={canManage}
                  onNewProject={() => {
                    setEditingProject(null);
                    setProjectModalOpen(true);
                  }}
                  onNewTask={() => setTaskModal({ open: true })}
                />
              }
            />
            <Route
              path="/allocate"
              element={
                <AllocatePage
                  projects={projects}
                  employees={employees}
                  canManage={canManage}
                  onChanged={bump}
                />
              }
            />
            <Route
              path="/projects/:projectId/tasks/:id"
              element={
                <TaskDetailPage
                  projects={projects}
                  employees={employees}
                  canManage={canManage}
                  currentEmployeeId={user?.employee_id ?? null}
                  onWorkspaceChange={loadWorkspace}
                />
              }
            />
            <Route
              path="/tasks/:id"
              element={
                <TaskDetailPage
                  projects={projects}
                  employees={employees}
                  canManage={canManage}
                  currentEmployeeId={user?.employee_id ?? null}
                  onWorkspaceChange={loadWorkspace}
                />
              }
            />
            <Route
              path="/board"
              element={
                <TasksPage
                  projects={projects}
                  employees={employees}
                  refreshToken={refreshToken}
                  canManage={canManage}
                  currentEmployeeId={user?.employee_id ?? null}
                  onSelectTask={(task) => navigate(`/projects/${task.project_id}/tasks/${task.id}`)}
                  onDeleteTask={handleDeleteTask}
                  onOpenNewTask={(projectId, status) => setTaskModal({ open: true, projectId, status })}
                  onWorkspaceChange={loadWorkspace}
                />
              }
            />
            <Route
              path="/tasks"
              element={
                <TasksPage
                  projects={projects}
                  employees={employees}
                  refreshToken={refreshToken}
                  canManage={canManage}
                  currentEmployeeId={user?.employee_id ?? null}
                  onSelectTask={(task) => navigate(`/projects/${task.project_id}/tasks/${task.id}`)}
                  onDeleteTask={handleDeleteTask}
                  onOpenNewTask={(projectId, status) => setTaskModal({ open: true, projectId, status })}
                  onWorkspaceChange={loadWorkspace}
                />
              }
            />
            <Route
              path="/projects"
              element={
                <ProjectsPage
                  projects={projects}
                  loading={loading}
                  canManage={canManage}
                  onNewProject={() => {
                    setEditingProject(null);
                    setProjectModalOpen(true);
                  }}
                  onEditProject={(p) => {
                    setEditingProject(p);
                    setProjectModalOpen(true);
                  }}
                  onDeleteProject={handleDeleteProject}
                  onToggleArchive={handleToggleArchiveProject}
                />
              }
            />
            <Route
              path="/projects/:id"
              element={
                <ProjectDetailPage
                  projects={projects}
                  employees={employees}
                  refreshToken={refreshToken}
                  canManage={canManage}
                  currentEmployeeId={user?.employee_id ?? null}
                  onEditProject={(p) => {
                    setEditingProject(p);
                    setProjectModalOpen(true);
                  }}
                  onDeleteProject={handleDeleteProject}
                  onSelectTask={(task) => navigate(`/projects/${task.project_id}/tasks/${task.id}`)}
                  onDeleteTask={handleDeleteTask}
                  onOpenNewTask={(projectId, status) => setTaskModal({ open: true, projectId, status })}
                  onWorkspaceChange={loadWorkspace}
                />
              }
            />
            <Route
              path="/issues"
              element={<IssuesPage projects={projects} employees={employees} />}
            />
            <Route
              path="/projects/:projectId/issues/:id"
              element={<IssueDetailPage projects={projects} employees={employees} onWorkspaceChange={loadWorkspace} />}
            />
            <Route
              path="/team"
              element={
                <TeamPage
                  employees={employees}
                  projects={projects}
                  canManage={canManage}
                  onChanged={bump}
                />
              }
            />
          </Routes>
        </main>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNewTask={() => {
          if (canManage) setTaskModal({ open: true });
        }}
        onNewProject={() => {
          if (!canManage) return;
          setEditingProject(null);
          setProjectModalOpen(true);
        }}
      />

      {canManage && (
        <>
          <ProjectModal
            open={projectModalOpen}
            onClose={() => setProjectModalOpen(false)}
            project={editingProject}
            employees={employees}
            onSaved={bump}
          />
          <NewTaskModal
            open={taskModal.open}
            onClose={() => setTaskModal({ open: false })}
            projects={projects}
            employees={employees}
            defaultProjectId={taskModal.projectId}
            defaultStatus={taskModal.status}
            onCreated={bump}
          />
        </>
      )}

      <ChangePasswordModal open={pwModalOpen} onClose={() => setPwModalOpen(false)} />
      {isAdmin && (
        <ManageAccessModal open={accessModalOpen} onClose={() => setAccessModalOpen(false)} />
      )}
    </div>
  );
}

function AuthGate() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F5F2] dark:bg-[#0C0C0E]">
        <div className="flex items-center gap-3 text-sm font-medium text-[#6B6862] dark:text-[#9A9AA3]">
          <span className="flex h-8 w-8 animate-pulse items-center justify-center rounded-lg bg-[#18181B] text-sm font-semibold text-white dark:bg-[#F4F4F5] dark:text-[#0C0C0E]">
            π
          </span>
          Loading workspace...
        </div>
      </div>
    );
  }

  return user ? <WorkspaceShell /> : <LoginPage />;
}

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <ToastProvider>
          <AuthProvider>
            <AuthGate />
          </AuthProvider>
        </ToastProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}

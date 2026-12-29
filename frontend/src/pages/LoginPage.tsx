import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Moon, Sun } from 'lucide-react';
import { ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

const QUICK_ACCOUNTS = [
  { label: 'Admin', email: 'admin@avancerpi.local', pw: 'Admin@2026', role: 'Full access' },
  { label: 'Akmal Waheed', email: 'akmal.waheed@avancerpi.local', pw: 'Avancer@2026', role: 'CEO' },
  { label: 'Sharadhi VK', email: 'sharadhi.vk@avancerpi.local', pw: 'Avancer@2026', role: 'PM' },
  { label: 'Girish Kumar', email: 'girish.kumar@avancerpi.local', pw: 'Welcome@2026', role: 'Viewer' },
];

export function LoginPage() {
  const { login } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Enter both email and password.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await login(email.trim(), password);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-[#F6F5F2] px-5 py-12 dark:bg-[#0C0C0E]">
      <button
        type="button"
        onClick={toggleTheme}
        aria-label="Toggle theme"
        className="btn-ghost fixed right-6 top-6 px-2.5 py-2"
      >
        {theme === 'dark' ? (
          <Sun className="h-4 w-4 text-amber-400" />
        ) : (
          <Moon className="h-4 w-4 text-zinc-600" />
        )}
      </button>

      <div className="w-full max-w-[400px] animate-rise">
        <div className="mb-8 text-center">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#18181B] text-lg font-semibold text-white dark:bg-[#F4F4F5] dark:text-[#0C0C0E]">
            π
          </span>
          <h1 className="mt-4 text-2xl font-semibold tracking-[-0.025em] text-[#18181B] dark:text-[#F4F4F5]">
            Sign in to Pulse
          </h1>
          <p className="mt-1.5 text-sm text-[#6B6862] dark:text-[#9A9AA3]">
            AvancerPI Solutions workspace
          </p>
        </div>

        <div className="tile p-7 shadow-elevated dark:shadow-elevated-dark">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-[#27272A] dark:text-zinc-300">
                Email
              </label>
              <input
                autoFocus
                type="email"
                autoComplete="username"
                className="field"
                placeholder="name@avancerpi.local"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-[#27272A] dark:text-zinc-300">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'}
                  autoComplete="current-password"
                  className="field pr-10"
                  placeholder="Enter password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                >
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <p className="rounded-lg bg-rose-50 px-3 py-2 text-[13px] text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary w-full py-2.5 text-sm"
            >
              {submitting ? 'Signing in...' : 'Continue'}
            </button>
          </form>

          <div className="mt-6 border-t border-[#E6E4DE] pt-5 dark:border-[#26262B]">
            <p className="mb-2.5 text-[11px] font-medium text-[#8A8780] dark:text-zinc-500">
              Demo accounts
            </p>
            <div className="grid grid-cols-2 gap-2">
              {QUICK_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword(acc.pw);
                    setError(null);
                  }}
                  className="rounded-lg border border-[#E6E4DE] bg-[#FAF9F6] px-3 py-2 text-left transition hover:border-[#CFCBC2] hover:bg-[#F2F0EC] dark:border-[#26262B] dark:bg-[#1B1B20] dark:hover:border-[#3A3A42]"
                >
                  <p className="truncate text-[12px] font-medium text-[#18181B] dark:text-zinc-100">
                    {acc.label}
                  </p>
                  <p className="text-[11px] text-[#8A8780] dark:text-zinc-400">
                    {acc.role}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

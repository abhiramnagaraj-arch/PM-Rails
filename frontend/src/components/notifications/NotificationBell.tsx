import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import type { AppNotification } from '../../types';
import { api } from '../../api/client';
import { formatRelativeTime } from '../../utils/format';

export function NotificationBell() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'all' | 'unread'>('all');
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchUnreadCount = useCallback(async () => {
    try {
      const res = await api.notifications.unreadCount();
      setUnreadCount(res.unread_count);
    } catch {
      // ignore transient network errors during background poll
    }
  }, []);

  const fetchList = useCallback(async (onlyUnread: boolean) => {
    setLoading(true);
    try {
      const res = await api.notifications.list(onlyUnread, 30);
      setUnreadCount(res.unread_count);
      setItems(res.notifications);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUnreadCount();
    const timer = window.setInterval(fetchUnreadCount, 30_000);
    return () => window.clearInterval(timer);
  }, [fetchUnreadCount]);

  useEffect(() => {
    if (open) fetchList(tab === 'unread');
  }, [open, tab, fetchList]);

  const handleClickItem = async (item: AppNotification) => {
    if (!item.is_read) {
      try {
        await api.notifications.markRead(item.id);
        setUnreadCount((c) => Math.max(0, c - 1));
        setItems((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n)),
        );
      } catch {
        // ignore
      }
    }
    setOpen(false);
    if (item.link_path) navigate(item.link_path);
  };

  const handleMarkAll = async () => {
    try {
      await api.notifications.markAllRead();
      setUnreadCount(0);
      setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    } catch {
      // ignore
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Notifications"
        className="icon-btn relative"
      >
        <Bell className="h-[18px] w-[18px]" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white tabular-nums">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="tile absolute right-0 top-full z-50 mt-2 w-[340px] max-w-[90vw] animate-pop overflow-hidden shadow-elevated dark:shadow-elevated-dark">
            <div className="flex items-center justify-between border-b border-[#E6E4DE] px-4 py-3 dark:border-[#25252A]">
              <h3 className="text-sm font-semibold text-[#18181B] dark:text-white">
                Notifications
              </h3>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAll}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-600 hover:underline dark:text-teal-400"
                >
                  <CheckCheck className="h-3.5 w-3.5" /> Mark all read
                </button>
              )}
            </div>

            <div className="flex gap-1 border-b border-[#E6E4DE] px-3 py-2 dark:border-[#25252A]">
              {(['all', 'unread'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold capitalize transition ${
                    tab === t
                      ? 'bg-[#18181B] text-white dark:bg-[#F4F4F5] dark:text-[#0C0C0E]'
                      : 'text-[#66635D] hover:bg-[#ECEAE4] dark:text-zinc-400 dark:hover:bg-white/5'
                  }`}
                >
                  {t}
                  {t === 'unread' && unreadCount > 0 ? ` (${unreadCount})` : ''}
                </button>
              ))}
            </div>

            <div className="max-h-96 divide-y divide-[#ECEAE4] overflow-y-auto dark:divide-[#242429]">
              {loading ? (
                <p className="py-8 text-center text-xs text-[#8A8780]">Loading...</p>
              ) : items.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#8A8780]">
                  {tab === 'unread' ? 'All caught up — no unread notifications.' : 'No notifications yet.'}
                </p>
              ) : (
                items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleClickItem(item)}
                    className={`flex w-full items-start gap-2.5 px-4 py-3 text-left transition hover:bg-[#F4F3EF] dark:hover:bg-[#1B1B20] ${
                      !item.is_read ? 'bg-teal-500/[0.04]' : ''
                    }`}
                  >
                    <span
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                        !item.is_read ? 'bg-teal-500' : 'bg-transparent'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-semibold text-[#18181B] dark:text-white">
                          {item.title}
                        </p>
                        <span className="shrink-0 text-[10px] text-[#8A8780] tabular-nums">
                          {formatRelativeTime(item.created_at)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[#6B6862] dark:text-[#9A9AA3]">
                        {item.message}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

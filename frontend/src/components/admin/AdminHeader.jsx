import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bell, Settings, LogOut, UserRound, ChevronDown, Sun, Moon } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { useToastNotifications } from "../../context/ToastContext";

export default function AdminHeader({ title, description, onMenuClick }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { notifications, unreadCount, markRead, markAllRead } = useToastNotifications();
  const navigate = useNavigate();
  const [profileOpen, setProfileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 backdrop-blur">
      <div className="flex h-14 items-center justify-between gap-2 px-3 sm:gap-3 sm:px-5">
        {/* Left: menu + title */}
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <button
            onClick={onMenuClick}
            className="rounded-lg p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 lg:hidden"
            aria-label="Open navigation"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>
          <div className="flex min-w-0 items-center gap-2">
            <Link to="/admin" aria-label="Shopora home">
              <img src="/assets/icons/shoporalogo.jpeg" alt="Shopora" className="h-8 w-8 shrink-0" />
            </Link>
            <div className="min-w-0">
              <h2 className="truncate text-sm sm:text-base font-bold text-slate-900 dark:text-white">{title || "Admin workspace"}</h2>
              {description && (
                <p className="hidden truncate text-xs text-slate-500 dark:text-slate-400 sm:block">{description}</p>
              )}
            </div>
          </div>
        </div>

        {/* Right: actions */}
        <div className="flex shrink-0 items-center gap-0.5 sm:gap-2">
          <button
            onClick={toggleTheme}
            className="rounded-lg p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"
            aria-label="Toggle theme"
          >
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <div className="relative">
            <button
              onClick={() => {
                setNotificationsOpen((open) => !open);
                setProfileOpen(false);
              }}
              className="relative rounded-lg p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"
              aria-label="Notifications"
              aria-expanded={notificationsOpen}
            >
              <Bell size={18} />
              {unreadCount > 0 && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-violet-600" />
              )}
            </button>

            {notificationsOpen && (
              <>
                <button
                  onClick={() => setNotificationsOpen(false)}
                  className="fixed inset-0 z-40"
                  aria-label="Close notifications"
                />
                <div className="fixed left-3 right-3 top-14 z-50 mt-2 w-auto overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-lg sm:absolute sm:left-auto sm:right-0 sm:top-full sm:w-80">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 px-4 py-3">
                    <p className="text-sm font-bold text-slate-900 dark:text-white">Notifications</p>
                    {unreadCount > 0 && (
                      <button
                        onClick={markAllRead}
                        className="text-[11px] font-semibold text-violet-700 dark:text-violet-400 hover:underline"
                      >
                        Mark all as read
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                        No notifications yet.
                      </p>
                    ) : (
                      notifications.map((item) => (
                        <button
                          key={item.id}
                          onClick={() => markRead(item.id)}
                          className={`flex w-full items-start gap-3 border-b border-slate-100 dark:border-slate-700 px-4 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-slate-900 ${
                            item.read ? "" : "bg-violet-50/60 dark:bg-violet-900/20"
                          }`}
                        >
                          <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${item.read ? "bg-slate-300 dark:bg-slate-600" : "bg-violet-600"}`} />
                          <span className="min-w-0 flex-1">
                            <span className="block break-words text-xs font-medium text-slate-800 dark:text-slate-100">
                              {item.message}
                            </span>
                            <span className="mt-1 block text-[10px] uppercase tracking-wide text-slate-400 dark:text-slate-500">
                              {item.type} · {new Date(item.time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                            </span>
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
          <button
            onClick={() => navigate("/admin/settings")}
            className="hidden rounded-lg p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 sm:inline-flex"
            aria-label="Settings"
          >
            <Settings size={18} />
          </button>

          <div className="relative">
            <button
              onClick={() => {
                setProfileOpen((v) => !v);
                setNotificationsOpen(false);
              }}
              className="flex shrink-0 items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-1.5 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-900 sm:px-2"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-violet-100 text-violet-700 dark:text-violet-400">
                <UserRound size={16} />
              </div>
              <div className="hidden text-left sm:block">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">{user?.name || "Administrator"}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Administrator</p>
              </div>
              <ChevronDown size={14} className="hidden text-slate-400 dark:text-slate-500 sm:block" />
            </button>

            {profileOpen && (
              <>
                <button
                  onClick={() => setProfileOpen(false)}
                  className="fixed inset-0 z-40"
                  aria-label="Close profile menu"
                />
                <div className="fixed left-3 right-3 top-14 z-50 mt-2 w-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-1.5 shadow-lg sm:absolute sm:left-auto sm:right-0 sm:top-full sm:w-48">
                  <button
                    onClick={() => {
                      setProfileOpen(false);
                      navigate("/admin/settings");
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs sm:text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900"
                  >
                    <Settings size={16} /> Settings
                  </button>
                  <button
                    onClick={() => {
                      setProfileOpen(false);
                      handleLogout();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs sm:text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:bg-red-900/30"
                  >
                    <LogOut size={16} /> Logout
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

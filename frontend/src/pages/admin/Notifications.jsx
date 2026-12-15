import { AlertCircle, AlertTriangle, CheckCircle2, Info, Trash2 } from "lucide-react";
import PageHeader from "../../components/admin/PageHeader";
import { useToastNotifications } from "../../context/ToastContext";

const icons = {
  success: CheckCircle2,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
};

const iconColors = {
  success: "text-emerald-600 dark:text-emerald-400",
  error: "text-red-600 dark:text-red-400",
  warning: "text-amber-600 dark:text-amber-400",
  info: "text-violet-600 dark:text-violet-400",
};

export default function Notifications() {
  const { notifications, unreadCount, markRead, markAllRead, clearNotifications } = useToastNotifications();

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Preferences"
        title="Notifications"
        description="Recent activity from across your store."
        actions={
          <div className="flex gap-2">
            {unreadCount > 0 && (
              <button
                onClick={markAllRead}
                className="rounded-xl bg-violet-700 dark:bg-violet-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition hover:bg-violet-800"
              >
                Mark all as read
              </button>
            )}
            {notifications.length > 0 && (
              <button
                onClick={clearNotifications}
                className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 transition hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Trash2 size={16} /> Clear
              </button>
            )}
          </div>
        }
      />

      <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-sm">
        {notifications.length === 0 ? (
          <p className="px-5 py-16 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            No notifications yet. Actions across your store will appear here.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-700">
            {notifications.map((item) => {
              const Icon = icons[item.type] || Info;
              return (
                <li key={item.id}>
                  <button
                    onClick={() => markRead(item.id)}
                    className={`flex w-full items-start gap-3 px-5 py-4 text-left transition hover:bg-slate-50 dark:hover:bg-slate-900 ${
                      item.read ? "" : "bg-violet-50/60 dark:bg-violet-900/20"
                    }`}
                  >
                    <Icon size={18} className={`mt-0.5 shrink-0 ${iconColors[item.type] || iconColors.info}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100">
                        {item.message}
                      </span>
                      <span className="mt-1 block text-[10px] uppercase tracking-wide text-slate-400 dark:text-slate-500">
                        {item.type} · {new Date(item.time).toLocaleString()}
                      </span>
                    </span>
                    {!item.read && (
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-violet-600" />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

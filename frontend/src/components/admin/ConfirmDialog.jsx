import { AlertTriangle, X } from "lucide-react";

export default function ConfirmDialog({ open, title, description, confirmLabel = "Confirm", cancelLabel = "Cancel", danger = false, loading = false, onConfirm, onCancel }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 dark:bg-black/60 p-3 sm:p-4">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-800 shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-700 px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${danger ? "bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400" : "bg-violet-50 dark:bg-violet-900/30 text-violet-700 dark:text-violet-400"}`}>
              <AlertTriangle size={20} />
            </div>
            <h2 className="break-words text-base sm:text-lg font-bold text-slate-900 dark:text-white">{title}</h2>
          </div>
          <button onClick={onCancel} className="shrink-0 rounded-lg p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700">
            <X size={18} />
          </button>
        </div>
        <div className="px-4 py-4 sm:px-6 sm:py-5">
          <p className="break-words text-xs sm:text-sm text-slate-600 dark:text-slate-300">{description}</p>
        </div>
        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 dark:border-slate-700 px-4 py-4 sm:flex-row sm:justify-end sm:px-6">
          <button onClick={onCancel} disabled={loading} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs sm:w-auto sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900 disabled:opacity-50">
            {cancelLabel}
          </button>
          <button
            onClick={onConfirm}
            disabled={loading}
            className={`w-full rounded-xl px-4 py-2 text-xs sm:w-auto sm:text-sm font-semibold text-white disabled:opacity-50 ${danger ? "bg-red-600 hover:bg-red-700" : "bg-violet-700 dark:bg-violet-600 hover:bg-violet-800"}`}
          >
            {loading ? "Processing..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

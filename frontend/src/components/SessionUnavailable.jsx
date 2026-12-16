import { AlertTriangle, RefreshCw } from "lucide-react";

export default function SessionUnavailable({ onRetry, retrying = false }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-50 px-4 py-10 dark:bg-slate-900">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-sm sm:p-8 dark:border-slate-700 dark:bg-slate-800">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
          <AlertTriangle size={26} aria-hidden="true" />
        </div>
        <h1 className="mt-5 text-xl font-bold text-slate-900 dark:text-white">
          We couldn&apos;t verify your session
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
          Your sign-in is still saved, but Shopora can&apos;t reach the server
          right now. Check your connection and try again.
        </p>
        <button
          type="button"
          onClick={onRetry}
          disabled={retrying}
          aria-busy={retrying}
          className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-violet-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-violet-600 dark:hover:bg-violet-500"
        >
          <RefreshCw
            size={17}
            aria-hidden="true"
            className={retrying ? "animate-spin" : ""}
          />
          {retrying ? "Checking..." : "Try again"}
        </button>
        <a
          href="/"
          className="mt-4 block text-xs font-semibold text-slate-500 transition hover:text-violet-700 dark:text-slate-400 dark:hover:text-violet-400"
        >
          Return to homepage
        </a>
      </div>
    </main>
  );
}

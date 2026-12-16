import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { LogOut, Package, UserRound } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function CustomerAccountMenu({ variant = "desktop", onNavigate }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  function closeMenu() {
    setOpen(false);
    onNavigate?.();
  }

  function handleLogout() {
    logout();
    closeMenu();
    navigate("/");
  }

  if (variant === "mobile") {
    return (
      <div className="flex flex-col gap-2 border-t border-slate-100 pt-4 dark:border-slate-700">
        {user ? (
          <>
            <p className="truncate px-1 pb-1 text-xs text-slate-500 dark:text-slate-400">
              {user.name || user.email}
            </p>
            <Link to="/orders" onClick={closeMenu} className="flex items-center gap-2 py-1.5">
              <Package size={17} /> My orders
            </Link>
            <button type="button" onClick={handleLogout} className="flex items-center gap-2 py-1.5 text-left">
              <LogOut size={17} /> Log out
            </button>
          </>
        ) : (
          <>
            <Link to="/login" onClick={closeMenu} className="py-1.5">Sign in</Link>
            <Link to="/register" onClick={closeMenu} className="py-1.5">Create account</Link>
          </>
        )}
      </div>
    );
  }

  if (!user) {
    return (
      <Link
        to="/login"
        className="hidden rounded-full p-2.5 transition hover:bg-slate-100 dark:hover:bg-slate-700 sm:block"
        aria-label="Account"
      >
        <UserRound size={21} />
      </Link>
    );
  }

  return (
    <div className="relative hidden sm:block">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="rounded-full p-2.5 transition hover:bg-slate-100 dark:hover:bg-slate-700"
        aria-label="Account menu"
        aria-expanded={open}
      >
        <UserRound size={21} />
      </button>

      {open && (
        <div className="absolute right-0 top-full z-40 mt-2 w-52 rounded-xl border border-slate-200 bg-white p-2 text-sm shadow-lg dark:border-slate-700 dark:bg-slate-800">
          <p className="truncate px-3 py-2 text-xs text-slate-500 dark:text-slate-400">
            {user.name || user.email}
          </p>
          <Link
            to="/orders"
            onClick={closeMenu}
            className="flex items-center gap-2 rounded-lg px-3 py-2 font-medium hover:bg-slate-100 dark:hover:bg-slate-700"
          >
            <Package size={16} /> My orders
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left font-medium hover:bg-slate-100 dark:hover:bg-slate-700"
          >
            <LogOut size={16} /> Log out
          </button>
        </div>
      )}
    </div>
  );
}

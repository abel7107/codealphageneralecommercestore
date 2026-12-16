import { Link, NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  Package,
  FolderTree,
  ShoppingCart,
  Users,
  ChartNoAxesCombined,
  Settings,
  Bell,
  UserRound,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";

const sections = [
  {
    title: "Workspace",
    items: [
      { name: "Dashboard", path: "/admin", Icon: LayoutDashboard },
      { name: "Products", path: "/admin/products", Icon: Package },
      { name: "Categories", path: "/admin/categories", Icon: FolderTree },
      { name: "Orders", path: "/admin/orders", Icon: ShoppingCart },
      { name: "Customers", path: "/admin/customers", Icon: Users },
      { name: "Analytics", path: "/admin/analytics", Icon: ChartNoAxesCombined },
    ],
  },
  {
    title: "Preferences",
    items: [
      { name: "Settings", path: "/admin/settings", Icon: Settings },
      { name: "Notifications", path: "/admin/notifications", Icon: Bell },
    ],
  },
  {
    title: "Account",
    items: [
      { name: "Profile", path: "/admin/settings", Icon: UserRound },
    ],
  },
];

export default function AdminSidebar({ open, onClose, collapsed, onToggleCollapse }) {
  return (
    <>
      {open && (
        <button
          onClick={onClose}
          className="fixed inset-0 z-40 bg-slate-950/50 dark:bg-black/50 backdrop-blur-sm lg:hidden"
          aria-label="Close sidebar"
        />
      )}

      <aside
        aria-label="Admin navigation"
        className={`fixed inset-y-0 left-0 z-50 flex h-dvh max-w-[85vw] w-60 flex-col border-r border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 transition-all duration-300 lg:h-dvh lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        } ${collapsed ? "lg:w-16" : "lg:w-60"}`}
      >
        {/* Brand */}
        <div className="flex h-14 items-center justify-between border-b border-slate-100 dark:border-slate-700 px-3">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <Link to="/admin" aria-label="Shopora home" className="flex h-9 w-9 shrink-0 items-center justify-center">
              <img src="/assets/icons/shoporalogo.jpeg" alt="Shopora" className="h-9 w-9 shrink-0" />
            </Link>
            <div className={`min-w-0 ${collapsed ? "lg:hidden" : ""}`}>
              <h1 className="truncate text-sm sm:text-base font-black tracking-tight text-slate-900 dark:text-white">shopora.</h1>
              <p className="truncate text-xs text-slate-400 dark:text-slate-500">Administration</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 lg:hidden"
            aria-label="Close menu"
          >
            <X size={20} />
          </button>
          <button
            onClick={onToggleCollapse}
            className="hidden rounded-lg p-1.5 text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 lg:block"
            aria-label="Collapse sidebar"
          >
            {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
          </button>
        </div>

        {/* Nav */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-2.5 py-3">
          {sections.map((section) => (
            <div key={section.title} className="mb-4">
              <p className={`mb-2 px-3 text-[11px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500 ${collapsed ? "lg:hidden" : ""}`}>
                {section.title}
              </p>
              <nav className="space-y-1">
                {section.items.map(({ name, path, Icon }) => (
                  <NavLink
                    key={name + path}
                    to={path}
                    end={path === "/admin"}
                    onClick={onClose}
                    title={collapsed ? name : undefined}
                    className={({ isActive }) => {
                      const isSettingsGroup = name === "Settings" || name === "Notifications" || name === "Profile";
                      const active = isSettingsGroup ? (isActive && name === "Settings") : isActive;
                      return `group flex items-center gap-3 rounded-xl px-2.5 py-2 text-xs sm:text-sm font-medium transition ${
                        active
                          ? "bg-violet-50 dark:bg-violet-900/30 text-violet-700 dark:text-violet-400"
                          : "text-slate-500 dark:text-slate-400 hover:bg-white dark:bg-slate-800 hover:text-violet-700 dark:text-violet-400 hover:shadow-sm"
                      } ${collapsed ? "lg:justify-center" : ""}`;
                    }}
                  >
                    {({ isActive }) => {
                      const isSettingsGroup = name === "Settings" || name === "Notifications" || name === "Profile";
                      const active = isSettingsGroup ? (isActive && name === "Settings") : isActive;
                      return (
                        <>
                          <Icon size={19} className={`shrink-0 ${active ? "text-violet-700 dark:text-violet-400" : "text-slate-400 dark:text-slate-500 group-hover:text-violet-700 dark:text-violet-400"}`} />
                          <span className={`truncate ${collapsed ? "lg:hidden" : ""}`}>{name}</span>
                          {active && (
                            <span className={`ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-violet-700 dark:bg-violet-600 ${collapsed ? "lg:hidden" : ""}`} />
                          )}
                        </>
                      );
                    }}
                  </NavLink>
                ))}
              </nav>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="border-t border-slate-100 dark:border-slate-700 p-4">
          <div className={`space-y-2 ${collapsed ? "lg:hidden" : ""}`}>
            <p className="text-xs text-slate-400 dark:text-slate-500">Shopora Admin Panel</p>
            <p className="text-xs text-slate-300 dark:text-slate-600">Version 1.0.0</p>
          </div>
          {collapsed && (
            <div className="hidden justify-center lg:flex">
              <span className="text-[10px] text-slate-300 dark:text-slate-600">v1</span>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}

import { Link, NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../lib/auth";

export function Layout() {
  const { user, logout } = useAuth();

  const navClass = ({ isActive }: { isActive: boolean }) =>
    isActive
      ? "rounded-lg bg-teal-100 px-3 py-1.5 text-sm font-semibold text-teal-800"
      : "rounded-lg px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100";

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Link to="/" className="group flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-teal-700 to-teal-500 shadow-sm" />
            <div>
              <p className="text-lg font-bold tracking-tight text-teal-800">TUNIDONS</p>
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Solidarity Finance Platform</p>
            </div>
          </Link>

          <nav className="flex flex-wrap items-center gap-1">
            <NavLink to="/" className={navClass}>
              Campaigns
            </NavLink>
            {user?.role === "ASSOCIATION" && (
              <NavLink to="/association" className={navClass}>
                Association
              </NavLink>
            )}
            {user?.role === "ADMIN" && (
              <NavLink to="/admin" className={navClass}>
                Admin
              </NavLink>
            )}
            {user?.role === "COMPANY" && (
              <NavLink to="/company" className={navClass}>
                CSR
              </NavLink>
            )}

            {user ? (
              <div className="ml-2 flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2 py-1">
                <span className="hidden text-xs font-medium text-slate-600 md:inline">
                  {user.fullName} ({user.role})
                </span>
                <button className="btn-secondary !px-3 !py-1.5 !text-xs" onClick={logout}>
                  Logout
                </button>
              </div>
            ) : (
              <Link to="/auth" className="btn-primary ml-2 !px-3 !py-1.5 !text-xs">
                Login
              </Link>
            )}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 pb-8 pt-6">
        <Outlet />
      </main>
    </div>
  );
}

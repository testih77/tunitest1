import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";

export function AuthPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        await register({
          email,
          password,
          fullName: String(form.get("fullName")),
          role: form.get("role") as "DONOR" | "ASSOCIATION" | "ADMIN" | "COMPANY"
        });
        await login(email, password);
      }
      navigate("/");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1.1fr,0.9fr]">
      <section className="surface-card relative overflow-hidden">
        <div className="absolute -left-16 -top-12 h-40 w-40 rounded-full bg-orange-200/60 blur-2xl" />
        <div className="relative z-10">
          <h2 className="text-3xl font-bold tracking-tight text-slate-900">{mode === "login" ? "Welcome back" : "Create your account"}</h2>
          <p className="mt-2 max-w-xl text-sm text-slate-600">
            TUNIDONS helps donors, associations, and CSR teams track every campaign with transparent financial reporting.
          </p>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs uppercase tracking-wide text-slate-500">Security</p>
              <p className="mt-1 text-sm font-semibold text-slate-700">JWT auth + RBAC</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs uppercase tracking-wide text-slate-500">Traceability</p>
              <p className="mt-1 text-sm font-semibold text-slate-700">Transaction + ledger logs</p>
            </div>
          </div>

          <div className="mt-6 rounded-xl border border-slate-200 bg-white/80 p-4 text-xs">
            <p className="font-semibold text-slate-700">Seed demo accounts</p>
            <div className="mt-2 grid gap-1 text-slate-600 sm:grid-cols-2">
              <p>admin@tunidons.tn / Password123!</p>
              <p>asso@tunidons.tn / Password123!</p>
              <p>donor@tunidons.tn / Password123!</p>
              <p>company@tunidons.tn / Password123!</p>
            </div>
          </div>
        </div>
      </section>

      <section className="surface-card">
        <h3 className="section-title">{mode === "login" ? "Sign in" : "Register"}</h3>
        <form className="mt-4 space-y-3" onSubmit={onSubmit}>
          {mode === "register" && <input className="input-core" name="fullName" placeholder="Full name" required />}
          <input className="input-core" name="email" type="email" placeholder="Email" required />
          <input className="input-core" name="password" type="password" placeholder="Password" required />

          {mode === "register" && (
            <select className="input-core" name="role" defaultValue="DONOR">
              <option value="DONOR">Donor</option>
              <option value="ASSOCIATION">Association</option>
              <option value="COMPANY">Company CSR</option>
            </select>
          )}

          {error && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}

          <button className="btn-primary w-full" type="submit">
            {mode === "login" ? "Sign in" : "Create account"}
          </button>
        </form>

        <button className="mt-3 text-sm font-medium text-teal-700 hover:text-teal-800" onClick={() => setMode(mode === "login" ? "register" : "login")}>
          {mode === "login" ? "Need an account? Register" : "Already registered? Login"}
        </button>
      </section>
    </div>
  );
}

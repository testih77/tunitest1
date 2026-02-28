import { FormEvent, useEffect, useMemo, useState } from "react";
import { apiFetch, downloadFile } from "../lib/api";
import { useAuth } from "../lib/auth";

type Campaign = { id: string; title: string; status: "PENDING" | "APPROVED" | "CLOSED" };
type Sponsorship = {
  id: string;
  amount: number;
  createdAt: string;
  campaign: { title: string; status: string };
};

export function CompanyPage() {
  const { token } = useAuth();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [sponsorships, setSponsorships] = useState<Sponsorship[]>([]);
  const [message, setMessage] = useState<string>("");
  const [error, setError] = useState<string>("");

  async function load() {
    if (!token) return;
    const [campaignRows, sponsorshipRows] = await Promise.all([
      apiFetch<Campaign[]>("/campaigns"),
      apiFetch<Sponsorship[]>("/company/sponsorships", {}, token)
    ]);
    setCampaigns(campaignRows.filter((row) => row.status === "APPROVED"));
    setSponsorships(sponsorshipRows);
  }

  useEffect(() => {
    load().catch((e) => setError((e as Error).message));
  }, [token]);

  async function sponsor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    const form = new FormData(event.currentTarget);
    try {
      await apiFetch(
        "/csr/sponsor",
        {
          method: "POST",
          body: JSON.stringify({
            campaignId: form.get("campaignId"),
            amount: Number(form.get("amount"))
          })
        },
        token
      );
      setMessage("Sponsorship recorded successfully.");
      setError("");
      event.currentTarget.reset();
      await load();
    } catch (e) {
      setError((e as Error).message);
      setMessage("");
    }
  }

  async function downloadCsrReport() {
    if (!token) return;
    await downloadFile("/reports/company/csr.pdf", token, "csr-report.pdf");
  }

  const total = useMemo(() => sponsorships.reduce((sum, row) => sum + Number(row.amount), 0), [sponsorships]);

  return (
    <div className="space-y-6">
      <section className="surface-card">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Company CSR workspace</h2>
            <p className="muted mt-1">Sponsor active campaigns and export CSR reporting evidence.</p>
          </div>
          <div className="grid grid-cols-2 gap-2 text-center text-sm md:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="text-xs text-slate-500">Open campaigns</p>
              <p className="font-semibold">{campaigns.length}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="text-xs text-slate-500">Sponsorships</p>
              <p className="font-semibold">{sponsorships.length}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="text-xs text-slate-500">Total</p>
              <p className="font-semibold">{total.toFixed(3)} TND</p>
            </div>
          </div>
        </div>
      </section>

      {message && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{message}</div>}
      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}

      <div className="grid gap-4 lg:grid-cols-[0.95fr,1.05fr]">
        <section className="surface-card">
          <h3 className="section-title">Sponsor a campaign</h3>
          <form className="mt-3 grid gap-2" onSubmit={sponsor}>
            <select className="input-core" name="campaignId" required>
              {campaigns.map((campaign) => (
                <option key={campaign.id} value={campaign.id}>
                  {campaign.title}
                </option>
              ))}
            </select>
            <input className="input-core" name="amount" type="number" step="0.001" placeholder="Amount (TND)" required />
            <button className="btn-primary" type="submit">
              Sponsor campaign
            </button>
          </form>

          <button className="btn-secondary mt-3 w-full" onClick={downloadCsrReport}>
            Download CSR report (PDF)
          </button>
        </section>

        <section className="surface-card">
          <h3 className="section-title">My CSR activity</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {sponsorships.map((row) => (
              <li key={row.id} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="font-semibold text-slate-800">{row.campaign.title}</p>
                <p className="text-xs text-slate-600">{new Date(row.createdAt).toLocaleDateString()}</p>
                <p className="text-sm text-slate-700">{Number(row.amount).toFixed(3)} TND</p>
              </li>
            ))}
            {sponsorships.length === 0 && <li className="text-slate-500">No sponsorship yet.</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}

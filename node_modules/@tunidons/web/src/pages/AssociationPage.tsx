import { FormEvent, useEffect, useMemo, useState } from "react";
import { API_URL, apiFetch } from "../lib/api";
import { useAuth } from "../lib/auth";

type Campaign = {
  id: string;
  title: string;
  status: "PENDING" | "APPROVED" | "CLOSED";
  goalAmount: number;
  collectedAmount: number;
};

type Expense = {
  id: string;
  campaignId: string;
  amount: number;
  description: string;
  status: "SUBMITTED" | "APPROVED" | "REJECTED";
};

type LedgerRow = {
  id: string;
  entryType: string;
  amount: number;
  debitAccount: string;
  creditAccount: string;
  createdAt: string;
};

function statusClass(status: Campaign["status"] | Expense["status"]) {
  if (status === "APPROVED") return "status-chip border-emerald-200 bg-emerald-50 text-emerald-700";
  if (status === "PENDING" || status === "SUBMITTED") return "status-chip border-amber-200 bg-amber-50 text-amber-700";
  if (status === "REJECTED") return "status-chip border-rose-200 bg-rose-50 text-rose-700";
  return "status-chip border-slate-200 bg-slate-100 text-slate-700";
}

export function AssociationPage() {
  const { token } = useAuth();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [ledgerRows, setLedgerRows] = useState<LedgerRow[]>([]);
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  async function load() {
    if (!token) return;
    const [campaignRows, expenseRows] = await Promise.all([
      apiFetch<Campaign[]>("/association/campaigns", {}, token),
      apiFetch<Expense[]>("/association/expenses", {}, token)
    ]);
    setCampaigns(campaignRows);
    setExpenses(expenseRows);

    const activeId = selectedCampaignId || campaignRows[0]?.id || "";
    setSelectedCampaignId(activeId);

    if (activeId) {
      const rows = await apiFetch<LedgerRow[]>(`/campaigns/${activeId}/ledger`, {}, token);
      setLedgerRows(rows);
    } else {
      setLedgerRows([]);
    }
  }

  useEffect(() => {
    load().catch((e) => setError((e as Error).message));
  }, [token]);

  async function reloadLedger(campaignId: string) {
    if (!token || !campaignId) return;
    const rows = await apiFetch<LedgerRow[]>(`/campaigns/${campaignId}/ledger`, {}, token);
    setLedgerRows(rows);
  }

  async function createCampaign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;

    const form = new FormData(event.currentTarget);
    await apiFetch(
      "/campaigns",
      {
        method: "POST",
        body: JSON.stringify({
          title: form.get("title"),
          description: form.get("description"),
          goalAmount: Number(form.get("goalAmount"))
        })
      },
      token
    );

    event.currentTarget.reset();
    await load();
  }

  async function submitExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;

    const form = new FormData(event.currentTarget);
    const payload = new FormData();
    payload.set("campaignId", String(form.get("campaignId")));
    payload.set("amount", String(form.get("amount")));
    payload.set("description", String(form.get("description")));

    const file = form.get("invoice");
    if (file instanceof File && file.size > 0) {
      payload.set("invoice", file);
    }

    const response = await fetch(`${API_URL}/expenses`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: payload
    });

    if (!response.ok) {
      throw new Error("Expense submission failed");
    }

    event.currentTarget.reset();
    await load();
  }

  const totalGoal = useMemo(() => campaigns.reduce((sum, row) => sum + Number(row.goalAmount), 0), [campaigns]);
  const totalCollected = useMemo(() => campaigns.reduce((sum, row) => sum + Number(row.collectedAmount), 0), [campaigns]);

  return (
    <div className="space-y-6">
      <section className="surface-card">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Association workspace</h2>
            <p className="muted mt-1">Create campaigns, submit expenses, and monitor campaign ledger entries.</p>
          </div>
          <div className="grid grid-cols-2 gap-2 text-center text-sm md:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="text-xs text-slate-500">Campaigns</p>
              <p className="font-semibold">{campaigns.length}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="text-xs text-slate-500">Goal total</p>
              <p className="font-semibold">{totalGoal.toFixed(0)} TND</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="text-xs text-slate-500">Collected</p>
              <p className="font-semibold">{totalCollected.toFixed(0)} TND</p>
            </div>
          </div>
        </div>
      </section>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="surface-card">
          <h3 className="section-title">Create campaign</h3>
          <form className="mt-3 grid gap-2" onSubmit={createCampaign}>
            <input className="input-core" name="title" placeholder="Campaign title" required />
            <input className="input-core" name="goalAmount" type="number" step="0.001" placeholder="Goal (TND)" required />
            <textarea className="input-core min-h-[110px]" name="description" placeholder="Description" required />
            <button className="btn-primary" type="submit">
              Submit for admin review
            </button>
          </form>
        </section>

        <section className="surface-card">
          <h3 className="section-title">Submit expense</h3>
          <form className="mt-3 grid gap-2" onSubmit={submitExpense}>
            <select className="input-core" name="campaignId" required>
              {campaigns.map((campaign) => (
                <option key={campaign.id} value={campaign.id}>
                  {campaign.title} ({campaign.status})
                </option>
              ))}
            </select>
            <input className="input-core" name="amount" type="number" step="0.001" placeholder="Amount (TND)" required />
            <input className="input-core" name="description" placeholder="Expense description" required />
            <input className="input-core" name="invoice" type="file" accept=".pdf,.png,.jpg,.jpeg" />
            <button className="btn-secondary" type="submit">
              Send for validation
            </button>
          </form>
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.2fr,0.8fr]">
        <section className="surface-card">
          <h3 className="section-title">My campaigns</h3>
          <div className="mt-3 grid gap-2">
            {campaigns.map((campaign) => (
              <div key={campaign.id} className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold text-slate-800">{campaign.title}</p>
                  <span className={statusClass(campaign.status)}>{campaign.status}</span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-slate-600">
                  <p>Goal: {campaign.goalAmount.toFixed(3)} TND</p>
                  <p>Collected: {campaign.collectedAmount.toFixed(3)} TND</p>
                </div>
                <button
                  className="btn-secondary mt-3 !px-3 !py-1.5 !text-xs"
                  onClick={async () => {
                    setSelectedCampaignId(campaign.id);
                    await reloadLedger(campaign.id);
                  }}
                >
                  View ledger
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-4">
          <div className="surface-card">
            <h3 className="section-title">Expense status</h3>
            <ul className="mt-3 space-y-2 text-sm">
              {expenses.slice(0, 10).map((expense) => (
                <li key={expense.id} className="rounded-xl border border-slate-200 bg-white px-3 py-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium text-slate-700">{expense.description}</p>
                    <span className={statusClass(expense.status)}>{expense.status}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{expense.amount.toFixed(3)} TND</p>
                </li>
              ))}
            </ul>
          </div>

          <div className="surface-card">
            <h3 className="section-title">Ledger {selectedCampaignId ? `(${selectedCampaignId.slice(0, 8)}...)` : ""}</h3>
            <ul className="mt-3 space-y-2 text-xs">
              {ledgerRows.slice(0, 12).map((row) => (
                <li key={row.id} className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 font-mono">
                  <p>{new Date(row.createdAt).toLocaleString()}</p>
                  <p>{row.entryType}</p>
                  <p>{row.amount.toFixed(3)} TND</p>
                  <p>
                    {row.debitAccount}
                    {" -> "}
                    {row.creditAccount}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from "react";
import { apiFetch, downloadFile } from "../lib/api";
import { useAuth } from "../lib/auth";

type Campaign = {
  id: string;
  title: string;
  status: "PENDING" | "APPROVED" | "CLOSED";
  owner: { fullName: string; email: string };
};

type Expense = {
  id: string;
  campaignId: string;
  amount: number;
  description: string;
  status: "SUBMITTED" | "APPROVED" | "REJECTED";
  campaign: { title: string };
  submittedBy: { fullName: string; email: string };
  invoicePath?: string | null;
};

type Dispute = {
  id: string;
  campaignId: string;
  status: "OPEN" | "RESOLVED";
  reason: string;
  createdAt: string;
  campaign: { title: string };
  openedBy: { fullName: string; email: string };
};

type AuditRow = {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: string;
};

type TransactionRow = {
  id: string;
  amount: number;
  status: string;
  provider: string;
  campaign: { title: string };
  createdAt: string;
};

type CommissionRow = {
  id: string;
  rate: number;
  baseAmount: number;
  commissionAmount: number;
  campaign: { title: string };
  createdAt: string;
};

function statusClass(status: string) {
  if (status === "APPROVED" || status === "RESOLVED") return "status-chip border-emerald-200 bg-emerald-50 text-emerald-700";
  if (status === "OPEN" || status === "PENDING" || status === "SUBMITTED") return "status-chip border-amber-200 bg-amber-50 text-amber-700";
  return "status-chip border-slate-200 bg-slate-100 text-slate-700";
}

export function AdminPage() {
  const { token } = useAuth();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [commissions, setCommissions] = useState<CommissionRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    if (!token) return;
    const [pendingCampaigns, pendingExpenses, disputeRows, audit, txRows, commissionRows] = await Promise.all([
      apiFetch<Campaign[]>("/admin/campaigns/pending", {}, token),
      apiFetch<Expense[]>("/admin/expenses/pending", {}, token),
      apiFetch<Dispute[]>("/admin/disputes", {}, token),
      apiFetch<AuditRow[]>("/admin/audit-logs", {}, token),
      apiFetch<TransactionRow[]>("/admin/transactions", {}, token),
      apiFetch<CommissionRow[]>("/admin/commissions", {}, token)
    ]);
    setCampaigns(pendingCampaigns);
    setExpenses(pendingExpenses);
    setDisputes(disputeRows);
    setLogs(audit.slice(0, 40));
    setTransactions(txRows.slice(0, 40));
    setCommissions(commissionRows.slice(0, 40));
  }

  useEffect(() => {
    load().catch((e) => setError((e as Error).message));
  }, [token]);

  async function approveCampaign(id: string) {
    if (!token) return;
    await apiFetch(`/campaigns/${id}/approve`, { method: "POST" }, token);
    await load();
  }

  async function approveExpense(id: string) {
    if (!token) return;
    await apiFetch(`/expenses/${id}/approve`, { method: "POST" }, token);
    await load();
  }

  async function rejectExpense(id: string) {
    if (!token) return;
    await apiFetch(`/expenses/${id}/reject`, { method: "POST" }, token);
    await load();
  }

  async function resolveDispute(id: string) {
    if (!token) return;
    await apiFetch(`/admin/disputes/${id}/resolve`, { method: "POST" }, token);
    await load();
  }

  const openDisputes = useMemo(() => disputes.filter((d) => d.status === "OPEN").length, [disputes]);

  return (
    <div className="space-y-6">
      <section className="surface-card">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Admin control center</h2>
            <p className="muted mt-1">Moderate campaigns, validate expenses, resolve disputes, and monitor financial logs.</p>
          </div>
          <div className="grid grid-cols-2 gap-2 text-center text-sm md:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="text-xs text-slate-500">Pending campaigns</p>
              <p className="font-semibold">{campaigns.length}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="text-xs text-slate-500">Pending expenses</p>
              <p className="font-semibold">{expenses.length}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="text-xs text-slate-500">Open disputes</p>
              <p className="font-semibold">{openDisputes}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="text-xs text-slate-500">Commissions</p>
              <p className="font-semibold">{commissions.length}</p>
            </div>
          </div>
        </div>
      </section>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}

      <section className="grid gap-4 xl:grid-cols-2">
        <div className="surface-card">
          <h3 className="section-title">Pending campaigns</h3>
          <div className="mt-3 space-y-2 text-sm">
            {campaigns.length === 0 && <p className="text-slate-500">No pending campaigns.</p>}
            {campaigns.map((campaign) => (
              <div key={campaign.id} className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-800">{campaign.title}</p>
                    <p className="text-xs text-slate-600">
                      {campaign.owner.fullName} ({campaign.owner.email})
                    </p>
                  </div>
                  <span className={statusClass(campaign.status)}>{campaign.status}</span>
                </div>
                <button className="btn-primary mt-3 !px-3 !py-1.5 !text-xs" onClick={() => approveCampaign(campaign.id)}>
                  Approve
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="surface-card">
          <h3 className="section-title">Pending expenses</h3>
          <div className="mt-3 space-y-2 text-sm">
            {expenses.length === 0 && <p className="text-slate-500">No pending expenses.</p>}
            {expenses.map((expense) => (
              <div key={expense.id} className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-800">{expense.campaign.title}</p>
                    <p className="text-xs text-slate-600">{expense.description}</p>
                    <p className="text-xs text-slate-600">{expense.amount.toFixed(3)} TND</p>
                    <p className="text-xs text-slate-600">
                      {expense.submittedBy.fullName} ({expense.submittedBy.email})
                    </p>
                  </div>
                  <span className={statusClass(expense.status)}>{expense.status}</span>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  {expense.invoicePath && token && (
                    <button className="btn-secondary !px-3 !py-1.5 !text-xs" onClick={() => downloadFile(`/expenses/${expense.id}/invoice`, token, `expense-${expense.id}-invoice`)}>
                      Open invoice
                    </button>
                  )}
                  <button className="btn-primary !px-3 !py-1.5 !text-xs" onClick={() => approveExpense(expense.id)}>
                    Approve
                  </button>
                  <button className="btn-danger !px-3 !py-1.5 !text-xs" onClick={() => rejectExpense(expense.id)}>
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <div className="surface-card">
          <h3 className="section-title">Disputes</h3>
          <div className="mt-3 space-y-2 text-sm">
            {disputes.length === 0 && <p className="text-slate-500">No disputes.</p>}
            {disputes.map((dispute) => (
              <div key={dispute.id} className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-800">{dispute.campaign.title}</p>
                    <p className="text-xs text-slate-600">{dispute.reason}</p>
                    <p className="text-xs text-slate-600">
                      Opened by {dispute.openedBy.fullName} ({dispute.openedBy.email})
                    </p>
                  </div>
                  <span className={statusClass(dispute.status)}>{dispute.status}</span>
                </div>

                {dispute.status === "OPEN" && (
                  <button className="btn-secondary mt-3 !px-3 !py-1.5 !text-xs" onClick={() => resolveDispute(dispute.id)}>
                    Resolve
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="surface-card">
          <h3 className="section-title">Platform commissions</h3>
          <ul className="mt-3 space-y-2 text-xs">
            {commissions.map((row) => (
              <li key={row.id} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="font-semibold text-slate-700">{row.campaign.title}</p>
                <p className="text-slate-600">{(row.rate * 100).toFixed(2)}%</p>
                <p className="text-slate-600">Base: {row.baseAmount.toFixed(3)} TND</p>
                <p className="text-slate-700">Commission: {row.commissionAmount.toFixed(3)} TND</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <div className="surface-card">
          <h3 className="section-title">Recent transactions</h3>
          <ul className="mt-3 space-y-2 text-xs">
            {transactions.map((row) => (
              <li key={row.id} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="font-semibold text-slate-700">{row.campaign.title}</p>
                <p className="text-slate-600">{new Date(row.createdAt).toLocaleString()}</p>
                <p className="text-slate-600">{row.amount.toFixed(3)} TND | {row.status}</p>
              </li>
            ))}
          </ul>
        </div>

        <div className="surface-card">
          <h3 className="section-title">Audit logs</h3>
          <ul className="mt-3 space-y-2 text-xs">
            {logs.map((log) => (
              <li key={log.id} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="font-semibold text-slate-700">{log.action}</p>
                <p className="text-slate-600">{log.entityType}:{log.entityId}</p>
                <p className="text-slate-600">{new Date(log.createdAt).toLocaleString()}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}

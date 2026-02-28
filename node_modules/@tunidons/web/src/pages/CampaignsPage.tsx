import { FormEvent, useEffect, useMemo, useState } from "react";
import { apiFetch, downloadFile } from "../lib/api";
import { useAuth } from "../lib/auth";

type Campaign = {
  id: string;
  title: string;
  description: string;
  goalAmount: number;
  collectedAmount: number;
  status: "PENDING" | "APPROVED" | "CLOSED";
  owner: { fullName: string };
};

type Dashboard = {
  collected: number;
  percent: number;
  expenses: number;
  commission: number;
  remaining: number;
  status: string;
};

type Partner = {
  id: string;
  companyName: string;
  amount: number;
  createdAt: string;
};

type MyDonation = {
  id: string;
  campaignTitle: string;
  amount: number;
  status: string;
  createdAt: string;
};

function statusClass(status: Campaign["status"]) {
  if (status === "APPROVED") return "status-chip border-emerald-200 bg-emerald-50 text-emerald-700";
  if (status === "PENDING") return "status-chip border-amber-200 bg-amber-50 text-amber-700";
  return "status-chip border-slate-200 bg-slate-100 text-slate-700";
}

export function CampaignsPage() {
  const { token, user } = useAuth();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [dashboards, setDashboards] = useState<Record<string, Dashboard>>({});
  const [partners, setPartners] = useState<Record<string, Partner[]>>({});
  const [myDonations, setMyDonations] = useState<MyDonation[]>([]);
  const [disputeDrafts, setDisputeDrafts] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busyCampaignId, setBusyCampaignId] = useState<string | null>(null);

  const canDonate = user?.role === "DONOR" || user?.role === "COMPANY";
  const canOpenDispute = user?.role === "ASSOCIATION" || user?.role === "DONOR" || user?.role === "COMPANY";

  async function load() {
    const rows = await apiFetch<Campaign[]>("/campaigns");
    setCampaigns(rows);

    const next: Record<string, Dashboard> = {};
    await Promise.all(
      rows.map(async (campaign) => {
        try {
          next[campaign.id] = await apiFetch<Dashboard>(`/dashboard/campaign/${campaign.id}`);
        } catch {
          next[campaign.id] = {
            collected: Number(campaign.collectedAmount),
            percent: 0,
            expenses: 0,
            commission: 0,
            remaining: 0,
            status: campaign.status
          };
        }
      })
    );
    setDashboards(next);

    const partnerMap: Record<string, Partner[]> = {};
    await Promise.all(
      rows.map(async (campaign) => {
        try {
          partnerMap[campaign.id] = await apiFetch<Partner[]>(`/csr/partners/${campaign.id}`);
        } catch {
          partnerMap[campaign.id] = [];
        }
      })
    );
    setPartners(partnerMap);

    if (token && canDonate) {
      const history = await apiFetch<MyDonation[]>("/dashboard/my-donations", {}, token);
      setMyDonations(history);
    } else {
      setMyDonations([]);
    }
  }

  useEffect(() => {
    load().catch((e) => setError((e as Error).message));
  }, [token, user?.role]);

  async function donate(campaignId: string, amount: number) {
    if (!token) return;
    setError(null);
    setBusyCampaignId(campaignId);
    try {
      const donation = await apiFetch<{ id: string }>(
        "/donations",
        {
          method: "POST",
          body: JSON.stringify({ campaignId, amount })
        },
        token
      );
      await apiFetch(`/donations/${donation.id}/confirm`, { method: "POST" }, token);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyCampaignId(null);
    }
  }

  async function closeCampaign(campaignId: string) {
    if (!token) return;
    setBusyCampaignId(campaignId);
    try {
      await apiFetch(`/campaigns/${campaignId}/close`, { method: "POST" }, token);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyCampaignId(null);
    }
  }

  async function openDispute(campaignId: string) {
    if (!token) return;
    const reason = (disputeDrafts[campaignId] ?? "").trim();
    if (!reason) {
      setError("Please enter a dispute reason.");
      return;
    }
    setBusyCampaignId(campaignId);
    setError(null);
    try {
      await apiFetch(
        "/disputes",
        {
          method: "POST",
          body: JSON.stringify({
            campaignId,
            reason,
            details: "Submitted from campaign page"
          })
        },
        token
      );
      setDisputeDrafts((prev) => ({ ...prev, [campaignId]: "" }));
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyCampaignId(null);
    }
  }

  const groupedMyDonations = useMemo(() => myDonations.slice(0, 6), [myDonations]);
  const approvedCount = useMemo(() => campaigns.filter((c) => c.status === "APPROVED").length, [campaigns]);

  function DonationForm({ campaignId }: { campaignId: string }) {
    return (
      <form
        className="mt-3 flex flex-col gap-2 sm:flex-row"
        onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          const fd = new FormData(event.currentTarget);
          donate(campaignId, Number(fd.get("amount")));
          event.currentTarget.reset();
        }}
      >
        <input className="input-core sm:max-w-[170px]" type="number" step="0.001" min="1" name="amount" placeholder="Amount (TND)" required />
        <button className="btn-primary" type="submit" disabled={busyCampaignId === campaignId}>
          Donate now
        </button>
      </form>
    );
  }

  return (
    <div className="space-y-6">
      <section className="surface-card relative overflow-hidden">
        <div className="absolute -right-10 -top-10 h-36 w-36 rounded-full bg-teal-100 blur-2xl" />
        <div className="relative z-10 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Support verified social campaigns</h2>
            <p className="mt-1 text-sm text-slate-600">Track donations, expenses, and financial transparency in one place.</p>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center text-sm md:min-w-[320px]">
            <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
              <p className="text-xs text-slate-500">Campaigns</p>
              <p className="text-lg font-semibold">{campaigns.length}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
              <p className="text-xs text-slate-500">Open</p>
              <p className="text-lg font-semibold">{approvedCount}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
              <p className="text-xs text-slate-500">My role</p>
              <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">{user?.role ?? "visitor"}</p>
            </div>
          </div>
        </div>
      </section>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}

      {groupedMyDonations.length > 0 && (
        <section className="surface-card">
          <h3 className="section-title">My latest donations</h3>
          <div className="mt-3 grid gap-2 md:grid-cols-2">
            {groupedMyDonations.map((row) => (
              <div key={row.id} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
                <p className="font-semibold text-slate-800">{row.campaignTitle}</p>
                <p className="text-slate-600">{Number(row.amount).toFixed(3)} TND</p>
                <p className="text-xs uppercase tracking-wide text-slate-500">{row.status}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="grid gap-4 lg:grid-cols-2">
        {campaigns.map((campaign) => {
          const kpi = dashboards[campaign.id];
          const sponsorRows = partners[campaign.id] ?? [];
          const progress = Math.max(0, Math.min(100, kpi?.percent ?? 0));

          return (
            <article key={campaign.id} className="surface-card">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">{campaign.title}</h3>
                  <p className="mt-1 text-sm text-slate-600">{campaign.description}</p>
                </div>
                <span className={statusClass(campaign.status)}>{campaign.status}</span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2">
                  <p className="text-xs text-slate-500">Association</p>
                  <p className="font-semibold text-slate-700">{campaign.owner.fullName}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2">
                  <p className="text-xs text-slate-500">Goal</p>
                  <p className="font-semibold text-slate-700">{Number(campaign.goalAmount).toFixed(3)} TND</p>
                </div>
              </div>

              {kpi && (
                <div className="mt-3 space-y-2">
                  <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                    <div className="h-full rounded-full bg-teal-600 transition-all" style={{ width: `${progress}%` }} />
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 md:grid-cols-4">
                    <div>
                      <p className="text-[11px] uppercase tracking-wide text-slate-500">Collected</p>
                      <p className="font-semibold text-slate-700">{kpi.collected.toFixed(3)}</p>
                    </div>
                    <div>
                      <p className="text-[11px] uppercase tracking-wide text-slate-500">Expenses</p>
                      <p className="font-semibold text-slate-700">{kpi.expenses.toFixed(3)}</p>
                    </div>
                    <div>
                      <p className="text-[11px] uppercase tracking-wide text-slate-500">Commission</p>
                      <p className="font-semibold text-slate-700">{kpi.commission.toFixed(3)}</p>
                    </div>
                    <div>
                      <p className="text-[11px] uppercase tracking-wide text-slate-500">Remaining</p>
                      <p className="font-semibold text-slate-700">{kpi.remaining.toFixed(3)}</p>
                    </div>
                  </div>
                </div>
              )}

              {sponsorRows.length > 0 && (
                <div className="mt-3 rounded-xl border border-teal-100 bg-teal-50/60 px-3 py-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">CSR partners</p>
                  <ul className="mt-1 space-y-1 text-xs text-slate-700">
                    {sponsorRows.slice(0, 3).map((sponsor) => (
                      <li key={sponsor.id}>
                        {sponsor.companyName} ({sponsor.amount.toFixed(3)} TND)
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {user && canDonate && campaign.status === "APPROVED" && <DonationForm campaignId={campaign.id} />}

              {token && canOpenDispute && (
                <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">Open dispute</p>
                  <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                    <input
                      className="input-core"
                      value={disputeDrafts[campaign.id] ?? ""}
                      onChange={(event) =>
                        setDisputeDrafts((prev) => ({
                          ...prev,
                          [campaign.id]: event.target.value
                        }))
                      }
                      placeholder="Reason"
                    />
                    <button className="btn-secondary sm:shrink-0" onClick={() => openDispute(campaign.id)} disabled={busyCampaignId === campaign.id}>
                      Submit
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-3 flex flex-wrap gap-2">
                {user?.role === "ADMIN" && campaign.status === "APPROVED" && (
                  <button className="btn-secondary" onClick={() => closeCampaign(campaign.id)} disabled={busyCampaignId === campaign.id}>
                    Close campaign
                  </button>
                )}

                {token && (
                  <>
                    <button
                      className="btn-secondary"
                      onClick={() => downloadFile(`/reports/campaign/${campaign.id}/donations.csv`, token, `campaign-${campaign.id}-donations.csv`)}
                    >
                      Export CSV
                    </button>
                    <button
                      className="btn-secondary"
                      onClick={() => downloadFile(`/reports/campaign/${campaign.id}/report.pdf`, token, `campaign-${campaign.id}-report.pdf`)}
                    >
                      Export PDF
                    </button>
                  </>
                )}
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}

import { CHANNEL_LABELS, PPC_STATUS_LABELS, SIZE_BAND_LABELS } from "@/lib/clients";
import { pageUserWith } from "@/server/page-access";
import { supabaseDeps } from "@/server/supabase-deps";

const money = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `$${n.toLocaleString("en-AU", { maximumFractionDigits: 0 })}`);

/**
 * The pacing board. For now it lists the clients with their channel deals, budgets and
 * AMs; pacing figures arrive with the pacing tickets. Only the current world shows:
 * the seeded clients in test mode, the real ones otherwise.
 */
export default async function BoardPage() {
  await pageUserWith("board.view");
  const deps = await supabaseDeps();
  const [clients, deals, testMode] = await Promise.all([deps.clients.list(), deps.deals.list(), deps.testMode()]);
  const total = clients.reduce((s, c) => s + (c.totalBudget ?? 0), 0);

  return (
    <div className="card" style={{ maxWidth: 1100 }}>
      <h1 style={{ fontSize: 22, marginTop: 0 }}>Pacing board</h1>
      {clients.length === 0 ? (
        <p className="empty">
          {testMode ? "No seeded clients. Reset the seed on System health." : "No clients yet. They appear here once HubSpot is connected."}
        </p>
      ) : (
        <>
          <p className="muted">
            {clients.length} clients · {money(total)} a month in total.{" "}
            {testMode ? "Seeded pilot data, as on 15 Dec 2026." : ""} Pacing figures arrive in a later update.
          </p>
          <table>
            <thead>
              <tr>
                <th>Client</th>
                <th>AM</th>
                <th>Channels (budget a month)</th>
                <th style={{ textAlign: "right" }}>Total a month</th>
              </tr>
            </thead>
            <tbody>
              {clients.map((c) => {
                const own = deals.filter((d) => d.clientId === c.id);
                return (
                  <tr key={c.id} className="board-client">
                    <td>
                      <strong>{c.name}</strong>
                      <div className="muted">{c.sizeBand ? `${SIZE_BAND_LABELS[c.sizeBand]}` : "No size band"}</div>
                    </td>
                    <td>{c.accountManager ?? <span className="muted">none</span>}</td>
                    <td>
                      <div className="chips">
                        {own
                          .filter((d) => d.channel)
                          .sort((a, b) => (b.monthlyBudget ?? 0) - (a.monthlyBudget ?? 0))
                          .map((d) => (
                            <span key={d.id} className="chip" title={d.dealName}>
                              {CHANNEL_LABELS[d.channel!]} {money(d.monthlyBudget)}
                              {d.ppcStatus !== "active" ? ` · ${PPC_STATUS_LABELS[d.ppcStatus]}` : ""}
                            </span>
                          ))}
                        {own
                          .filter((d) => !d.channel)
                          .map((d) => (
                            <span key={d.id} className="chip warn" title="Performance Channel is empty or Other in HubSpot, so this deal isn't paced.">
                              Needs setup: {d.dealName.replace(`${c.name} - `, "")}
                            </span>
                          ))}
                      </div>
                    </td>
                    <td style={{ textAlign: "right" }}>{money(c.totalBudget)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}

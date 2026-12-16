import Link from "next/link";
import { Building2 } from "lucide-react";
import { buttonClass, Card, Collapsible, Count, EmptyState, FilterForm, SearchField, Segmented, Select, SubText, Table, tableStyles, Tag, Toolbar } from "@/components/ui";
import { ChannelMark, ClientPill, isMine, LinePill, money, shortDate } from "@/components/client-bits";
import { agencyToday, clientView, lineState } from "@/lib/client-state";
import { CHANNEL_LABELS, REMOVED_REASON_LABELS, SIZE_BAND_LABELS } from "@/lib/clients";
import { pageUserWith } from "@/server/page-access";
import { supabaseDeps } from "@/server/supabase-deps";
import { unmappedAccounts } from "@/lib/linking";
import { ClientsHead } from "./clients-head";
import styles from "./clients.module.css";

const STATUS_FILTERS = [
  ["", "Any status"],
  ["active", "Active"],
  ["paused", "Paused"],
  ["waiting", "Waiting for data"],
  ["setup", "Needs setup"],
] as const;

type Params = { who?: string; status?: string; q?: string };

/**
 * Clients (F-01, F-04): every client HubSpot has in the Performance Pipeline, with its
 * channels, monthly budget and AM. Ended and removed clients and channels sit in the
 * "Not active" list at the bottom, collapsed, with their history kept.
 */
export default async function ClientsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await pageUserWith("board.view");
  const p = await searchParams;
  const deps = await supabaseDeps();
  const [clients, deals, testMode, links, accounts] = await Promise.all([deps.clients.list(), deps.deals.list(), deps.testMode(), deps.linkedAccounts.list(), deps.windsorAccounts.list()]);
  const linked = new Set(links.map((l) => l.dealId));
  const today = agencyToday();
  const who = p.who === "mine" ? "mine" : "all";
  const q = (p.q ?? "").trim().toLowerCase();
  const status = p.status ?? "";

  const rows = clients.map((c) => ({ c, v: clientView(c, deals, today, linked) }));
  const live = rows.filter((r) => r.v.active);
  const shown = live.filter(
    ({ c, v }) =>
      (who === "all" || isMine(c.accountManager, user)) &&
      (!q || c.name.toLowerCase().includes(q)) &&
      (status === "" ||
        (status === "active" && v.status === "active") ||
        (status === "paused" && v.status === "paused") ||
        (status === "waiting" && v.waitingForData) ||
        (status === "setup" && v.needsSetup > 0)),
  );
  const notActiveClients = rows.filter((r) => !r.v.active);
  const endedLines = live.flatMap(({ c, v }) => v.endedLines.map((d) => ({ c, d })));
  const href = (o: Partial<Params>) => {
    const s = new URLSearchParams({ ...(who === "mine" ? { who } : {}), ...(status ? { status } : {}), ...(p.q ? { q: p.q } : {}), ...o } as Record<string, string>);
    for (const [k, v] of [...s]) if (!v) s.delete(k);
    return `/clients${s.size ? `?${s}` : ""}`;
  };

  return (
    <>
      <ClientsHead tab="clients" clients={live.length} toLink={unmappedAccounts(accounts, links, deps.now()).length} testMode={testMode} />
      <FilterForm action="/clients" keep={{ who: who === "mine" ? "mine" : undefined }}>
        <Toolbar
          className={styles.toolbar}
          start={
            <>
              <Segmented
                label="Whose clients"
                items={[
                  { href: href({ who: "mine" }), label: "Mine", current: who === "mine" },
                  { href: href({ who: "" }), label: "All AMs", current: who === "all" },
                ]}
              />
              <Select name="status" defaultValue={status} aria-label="Status" className={styles.select}>
                {STATUS_FILTERS.map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </Select>
            </>
          }
          end={
            <>
              <Count>{shown.length} client{shown.length === 1 ? "" : "s"}</Count>
              <SearchField name="q" placeholder="Search clients" aria-label="Search clients" defaultValue={p.q ?? ""} />
            </>
          }
        />
      </FilterForm>

      <Card padded={false}>
        {shown.length === 0 ? (
          <EmptyState icon={<Building2 size={22} />} title={clients.length ? "No clients match" : "No clients yet"}>
            {clients.length
              ? "Try All AMs, Any status or a shorter search."
              : testMode
                ? "Reset the seed on System health, or add a company on Test HubSpot."
                : "They arrive from HubSpot once it is connected: a company with at least one Performance Pipeline deal."}
          </EmptyState>
        ) : (
          <Table>
            <thead>
              <tr>
                <th>Client</th>
                <th>Account manager</th>
                <th>Status</th>
                <th>Size band</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {shown.map(({ c, v }) => (
                <tr key={c.id}>
                  <td>
                    <span className={styles.nameLine}>
                      <Link href={`/clients/${c.id}`} className={styles.name}>{c.name}</Link>
                      <span className={styles.marks}>
                        {v.liveLines
                          .filter((d) => d.channel)
                          .sort((a, b) => (b.monthlyBudget ?? 0) - (a.monthlyBudget ?? 0))
                          .map((d) => {
                            const st = lineState(c, d, { today, hasLinkedAccount: linked.has(d.id) });
                            return (
                              <span key={d.id} className={st.status === "paused" ? styles.markPaused : undefined} title={`${CHANNEL_LABELS[d.channel!]}: ${money(d.monthlyBudget)} a month, ${st.label}`}>
                                <ChannelMark channel={d.channel!} size={16} />
                              </span>
                            );
                          })}
                      </span>
                      {(() => {
                        const none = v.liveLines.filter((d) => lineState(c, d, { today, hasLinkedAccount: linked.has(d.id) }).nothingToPace).length;
                        return none > 0 ? (
                          <Tag tone="warn" title="A channel deal with a budget and no Windsor account linked, so its spend isn't tracked. Link one on Ad accounts.">
                            {none} with nothing to pace
                          </Tag>
                        ) : null;
                      })()}
                      {v.needsSetup > 0 && (
                        <Tag tone="warn" title="Performance Channel is empty or Other in HubSpot, so this deal isn't paced.">
                          {v.needsSetup} needs setup
                        </Tag>
                      )}
                    </span>
                    <SubText>
                      {money(c.totalBudget)} a month
                      {(() => {
                        const paused = v.liveLines.filter((d) => d.channel && lineState(c, d, { today, hasLinkedAccount: linked.has(d.id) }).status === "paused").map((d) => CHANNEL_LABELS[d.channel!]);
                        return paused.length ? ` · ${paused.join(", ")} paused` : "";
                      })()}
                    </SubText>
                  </td>
                  <td>{c.accountManager ?? <SubText>None in HubSpot</SubText>}</td>
                  <td>
                    <ClientPill view={v} />
                    {v.muted && c.muteUntil && <SubText>Alerts muted to {shortDate(c.muteUntil)}</SubText>}
                  </td>
                  <td>
                    {c.sizeBand ? SIZE_BAND_LABELS[c.sizeBand] : <SubText>Not set</SubText>}
                  </td>
                  <td className={tableStyles.actions}>
                    <Link href={`/clients/${c.id}`} className={buttonClass("secondary", "sm")}>View</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      {(notActiveClients.length > 0 || endedLines.length > 0) && (
        <div className={styles.after}>
        <Collapsible
          title="Not active"
          count={notActiveClients.length + endedLines.length}
          description="Ended in HubSpot, or removed from it. Nothing here is paced or alerted, and its history is kept. Move its deals back to Closed won in HubSpot and it returns."
        >
          <Table>
            <thead>
              <tr>
                <th>Client or channel</th>
                <th>Account manager</th>
                <th>Why</th>
              </tr>
            </thead>
            <tbody>
              {notActiveClients.map(({ c }) => (
                <tr key={c.id}>
                  <td>
                    <Link href={`/clients/${c.id}`} className={styles.name}>{c.name}</Link>
                    <SubText>Whole client · {money(c.totalBudget)} a month</SubText>
                  </td>
                  <td>{c.accountManager ?? "—"}</td>
                  <td>{c.removedReason ? REMOVED_REASON_LABELS[c.removedReason] : c.ppcStatus === "ended" ? "Every deal Ended in HubSpot (lost, cancelled or complete)" : "Every channel Ended in HubSpot"}</td>
                </tr>
              ))}
              {endedLines.map(({ c, d }) => (
                <tr key={d.id}>
                  <td>
                    <span className={styles.channel}>
                      {d.channel && <ChannelMark channel={d.channel} />}
                      <Link href={`/clients/${c.id}`} className={styles.name}>
                        {c.name} · {d.channel ? CHANNEL_LABELS[d.channel] : d.dealName}
                      </Link>
                    </span>
                    <SubText>Channel · {money(d.monthlyBudget)} a month</SubText>
                  </td>
                  <td>{d.accountManager ?? c.accountManager ?? "—"}</td>
                  <td>
                    <LinePill label={lineState(c, d, { today, hasLinkedAccount: linked.has(d.id) }).label} />
                    {d.removedReason && <SubText>{REMOVED_REASON_LABELS[d.removedReason]}</SubText>}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Collapsible>
        </div>
      )}
    </>
  );
}

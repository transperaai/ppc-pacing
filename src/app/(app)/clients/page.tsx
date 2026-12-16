import Link from "next/link";
import { Building2, Search } from "lucide-react";
import { Button, Card, Collapsible, EmptyState, Input, LinkTabs, PageHeader, Select, SubText, Table, Tag } from "@/components/ui";
import { ChannelMark, ClientPill, isMine, LinePill, money, shortDate } from "@/components/client-bits";
import { agencyToday, clientView, lineState } from "@/lib/client-state";
import { CHANNEL_LABELS, REMOVED_REASON_LABELS } from "@/lib/clients";
import { pageUserWith } from "@/server/page-access";
import { supabaseDeps } from "@/server/supabase-deps";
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
  const [clients, deals, testMode, links] = await Promise.all([deps.clients.list(), deps.deals.list(), deps.testMode(), deps.linkedAccounts.list()]);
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
      <PageHeader
        title="Clients"
        description={`Every client comes from HubSpot: a company with deals in the Performance Pipeline, one deal per channel. Change a client in HubSpot and it shows here within a minute.${testMode ? " Test mode: these come from the fake HubSpot portal." : ""}`}
      />
      <div className={styles.filters}>
        <LinkTabs
          label="Whose clients"
          tabs={[
            { href: href({ who: "" }), label: "All", current: who === "all" },
            { href: href({ who: "mine" }), label: "Mine", current: who === "mine" },
          ]}
        />
        <form className={styles.search} action="/clients">
          {who === "mine" && <input type="hidden" name="who" value="mine" />}
          <Select name="status" defaultValue={status} aria-label="Status" size="sm">
            {STATUS_FILTERS.map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </Select>
          <Input name="q" type="search" placeholder="Search clients" aria-label="Search clients" defaultValue={p.q ?? ""} size="sm" />
          <Button type="submit" size="sm" icon={<Search size={14} />}>Filter</Button>
        </form>
        <span className={styles.count}>{shown.length} client{shown.length === 1 ? "" : "s"}</span>
      </div>

      <Card padded={false}>
        {shown.length === 0 ? (
          <EmptyState icon={<Building2 size={22} />} title={clients.length ? "No clients match" : "No clients yet"}>
            {clients.length
              ? "Try All, Any status or a shorter search."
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
                <th>Channels</th>
              </tr>
            </thead>
            <tbody>
              {shown.map(({ c, v }) => (
                <tr key={c.id} className={styles.row}>
                  <td>
                    <Link href={`/clients/${c.id}`} className={styles.name}>{c.name}</Link>
                    <SubText>{money(c.totalBudget)} a month</SubText>
                  </td>
                  <td>{c.accountManager ?? <SubText>None in HubSpot</SubText>}</td>
                  <td>
                    <ClientPill view={v} />
                    {v.muted && c.muteUntil && <SubText>Alerts muted to {shortDate(c.muteUntil)}</SubText>}
                  </td>
                  <td>
                    <div className={styles.channels}>
                      {v.liveLines
                        .filter((d) => d.channel)
                        .sort((a, b) => (b.monthlyBudget ?? 0) - (a.monthlyBudget ?? 0))
                        .map((d) => {
                          const s = lineState(c, d, { today, hasLinkedAccount: linked.has(d.id) });
                          return (
                            <Tag key={d.id} title={`${d.dealName}: ${money(d.monthlyBudget)} a month, ${s.label}`} icon={<ChannelMark channel={d.channel!} />}>
                              {CHANNEL_LABELS[d.channel!]}
                              {s.status === "paused" && <span className={styles.paused}> · Paused</span>}
                            </Tag>
                          );
                        })}
                      {v.needsSetup > 0 && (
                        <Tag tone="warn" title="Performance Channel is empty or Other in HubSpot, so this deal isn't paced.">
                          {v.needsSetup} needs setup
                        </Tag>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      {(notActiveClients.length > 0 || endedLines.length > 0) && (
        <Collapsible
          title="Not active"
          count={notActiveClients.length + endedLines.length}
          description="Ended in HubSpot, or removed from it. Nothing here is paced or alerted, and its history is kept. Set it back to Active in HubSpot and it returns."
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
                  <td>{c.removedReason ? REMOVED_REASON_LABELS[c.removedReason] : c.ppcStatus === "ended" ? "PPC Status Ended in HubSpot" : "Every channel Ended in HubSpot"}</td>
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
      )}
    </>
  );
}

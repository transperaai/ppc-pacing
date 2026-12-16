import { LayoutGrid } from "lucide-react";
import { Card, ChannelIcon, EmptyState, PageHeader, SubText, Table, tableStyles, Tag, type Channel as IconChannel } from "@/components/ui";
import { CHANNEL_LABELS, PPC_STATUS_LABELS, SIZE_BAND_LABELS, type Channel } from "@/lib/clients";
import { pageUserWith } from "@/server/page-access";
import { supabaseDeps } from "@/server/supabase-deps";
import styles from "./board.module.css";

const money = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `$${n.toLocaleString("en-AU", { maximumFractionDigits: 0 })}`);

/** HubSpot's channel ids to the logo set's names. */
const ICON: Record<Channel, IconChannel> = {
  google_ads: "google",
  meta: "meta",
  microsoft: "microsoft",
  linkedin: "linkedin",
  tiktok: "tiktok",
  pinterest: "pinterest",
  reddit: "reddit",
  chatgpt: "chatgpt",
};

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
    <>
      <PageHeader
        title="Pacing board"
        description={
          clients.length === 0
            ? undefined
            : `${clients.length} clients · ${money(total)} a month in total.${testMode ? " Seeded pilot data, as on 15 Dec 2026." : ""} Pacing figures arrive in a later update.`
        }
      />
      {clients.length === 0 ? (
        <Card>
          <EmptyState icon={<LayoutGrid size={22} />} title="No clients yet">
            {testMode ? "No seeded clients. Reset the seed on System health." : "They appear here once HubSpot is connected."}
          </EmptyState>
        </Card>
      ) : (
        <Card padded={false}>
          <Table>
            <thead>
              <tr>
                <th>Client</th>
                <th>AM</th>
                <th>Channels (budget a month)</th>
                <th className={tableStyles.num}>Total a month</th>
              </tr>
            </thead>
            <tbody>
              {clients.map((c) => {
                const own = deals.filter((d) => d.clientId === c.id);
                return (
                  <tr key={c.id} className={styles.row}>
                    <td>
                      <strong>{c.name}</strong>
                      <SubText>{c.sizeBand ? SIZE_BAND_LABELS[c.sizeBand] : "No size band"}</SubText>
                    </td>
                    <td>{c.accountManager ?? <SubText>None</SubText>}</td>
                    <td>
                      <div className={styles.tags}>
                        {own
                          .filter((d) => d.channel)
                          .sort((a, b) => (b.monthlyBudget ?? 0) - (a.monthlyBudget ?? 0))
                          .map((d) => (
                            <Tag key={d.id} title={d.dealName} icon={<ChannelIcon channel={ICON[d.channel!]} size={20} label={CHANNEL_LABELS[d.channel!]} />}>
                              {CHANNEL_LABELS[d.channel!]} {money(d.monthlyBudget)}
                              {d.ppcStatus !== "active" ? ` · ${PPC_STATUS_LABELS[d.ppcStatus]}` : ""}
                            </Tag>
                          ))}
                        {own
                          .filter((d) => !d.channel)
                          .map((d) => (
                            <Tag key={d.id} tone="warn" title="Performance Channel is empty or Other in HubSpot, so this deal isn't paced.">
                              Needs setup: {d.dealName.replace(`${c.name} - `, "")}
                            </Tag>
                          ))}
                      </div>
                    </td>
                    <td className={tableStyles.num}>{money(c.totalBudget)}</td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </Card>
      )}
    </>
  );
}

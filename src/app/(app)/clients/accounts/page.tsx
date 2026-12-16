import Link from "next/link";
import { Link2 } from "lucide-react";
import { buttonClass, Card, Collapsible, Count, EmptyState, FilterForm, Notice, SearchField, Select, SubText, Table, TabCount, tableStyles, TaskRow, Toolbar } from "@/components/ui";
import { ChannelMark, money, shortDate } from "@/components/client-bits";
import { can } from "@/lib/auth/permissions";
import { agencyToday, clientView } from "@/lib/client-state";
import { CHANNEL_LABELS, type Channel } from "@/lib/clients";
import { formatDay, formatWhen } from "@/lib/format";
import { accountLabel, channelOfConnector, dealChoices, IGNORE_DAYS, ignoredAccounts, ignoredUntil, nothingToPace, suggestionFor, unmappedAccounts } from "@/lib/linking";
import { pageUserWith } from "@/server/page-access";
import { supabaseDeps } from "@/server/supabase-deps";
import { loadToday } from "@/server/windsor/daily-load";
import { ClientsHead } from "../clients-head";
import styles from "../clients.module.css";
import { AccountEdit, CheckWindsorButton, LinkTask, StopIgnoring } from "./account-actions";

type Params = { ch?: string; q?: string };

/**
 * Clients & accounts → Ad accounts (ticket #8; F-01, F-02, F-03; AC-04), laid out as the
 * prototype's Ad accounts tab: Needs linking first (each account with its suggested
 * channel deal and match score; nothing links until Confirm), then the channel deals with
 * a budget and nothing to pace, then the linked accounts, then Ignored accounts, folded.
 */
export default async function AdAccountsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await pageUserWith("board.view");
  const p = await searchParams;
  const deps = await supabaseDeps();
  const [clients, deals, links, accounts, testMode] = await Promise.all([
    deps.clients.list(),
    deps.deals.list(),
    deps.linkedAccounts.list(),
    deps.windsorAccounts.list(),
    deps.testMode(),
  ]);
  const today = agencyToday();
  const dataDay = await loadToday(deps);
  const spend = await deps.metrics.spendByAccount(`${dataDay.slice(0, 7)}-01`);
  const canEdit = can(user.role, "links.write");
  const linkedDeals = new Set(links.map((l) => l.dealId));
  const liveClients = clients.filter((c) => clientView(c, deals, today, linkedDeals).active).length;

  const unmapped = unmappedAccounts(accounts, links, deps.now());
  const noAccount = nothingToPace(clients, deals, linkedDeals, today).sort((a, b) => a.client.name.localeCompare(b.client.name));
  const ignored = ignoredAccounts(accounts, deps.now());

  const q = (p.q ?? "").trim().toLowerCase();
  const chFilter = p.ch ?? "";
  const linkedRows = links
    .map((l) => {
      const deal = deals.find((d) => d.id === l.dealId);
      const client = clients.find((c) => c.id === deal?.clientId);
      const listed = accounts.find((a) => a.connector === l.connector && a.accountId === l.accountId);
      return { l, deal, client, name: listed?.accountName ?? l.accountName ?? l.accountId, channel: deal?.channel ?? channelOfConnector(l.connector), money: spend.find((s) => s.accountId === l.accountId) };
    })
    .filter((r) => (!chFilter || r.channel === chFilter) && (!q || `${r.name} ${r.l.accountId} ${r.client?.name ?? ""}`.toLowerCase().includes(q)))
    .sort((a, b) => (a.client?.name ?? "").localeCompare(b.client?.name ?? "") || (a.channel ?? "").localeCompare(b.channel ?? ""));
  const channels = [...new Set(links.map((l) => channelOfConnector(l.connector)).filter((c): c is Channel => !!c))];
  const mark = (connector: string) => {
    const ch = channelOfConnector(connector);
    return ch ? <ChannelMark channel={ch} /> : null;
  };

  return (
    <>
      <ClientsHead tab="accounts" clients={liveClients} toLink={unmapped.length} testMode={testMode} />

      <div className={`${styles.stack} ${styles.toolbar}`}>
        <Card
          title={<>Needs linking {unmapped.length > 0 && <TabCount tone="warn">{unmapped.length}</TabCount>}</>}
          description="Spend from these accounts isn't counted in pacing until they're linked to a client's channel. Nothing is linked until someone clicks Confirm."
        >
          <div className={styles.taskList}>
            {unmapped.length === 0 ? (
              <Notice tone="success">Every ad account Windsor lists is linked or ignored.</Notice>
            ) : (
              unmapped.map((a) => {
                const choices = dealChoices(a, clients, deals, today);
                const s = suggestionFor(a, clients, deals, today);
                const ch = channelOfConnector(a.connector);
                return (
                  <LinkTask
                    key={`${a.connector}|${a.accountId}`}
                    connector={a.connector}
                    accountId={a.accountId}
                    icon={mark(a.connector)}
                    title={a.accountName}
                    meta={`${accountLabel(a)}, first seen ${shortDate(a.firstSeenAt.slice(0, 10))}`}
                    hint={
                      s
                        ? `Looks like ${s.client.name} · ${CHANNEL_LABELS[s.deal.channel!]}, ${Math.round(s.score * 100)}% match`
                        : choices.length
                          ? `No ${ch ? CHANNEL_LABELS[ch] : ""} channel deal matches the name. Choose one, or ignore it.`
                          : `No client has a ${ch ? CHANNEL_LABELS[ch] : a.connector} channel deal in HubSpot. Add the deal in HubSpot, or ignore it.`
                    }
                    choices={choices.map((c) => ({ dealId: c.deal.id, label: `${c.client.name} · ${CHANNEL_LABELS[c.deal.channel!]}` }))}
                    suggested={s?.deal.id ?? null}
                    canEdit={canEdit}
                  />
                );
              })
            )}
            <SubText>Matches come from the account name and its channel. A channel can have more than one account; their spend is added together.</SubText>
          </div>

          {noAccount.length > 0 && (
            <div className={`${styles.taskList} ${styles.after}`}>
              <h3 className={styles.taskHead}>
                Budget but nothing to pace <TabCount tone="warn">{noAccount.length}</TabCount>
              </h3>
              <SubText>Channel deals with a budget in HubSpot and no Windsor account linked, so their spend isn&apos;t tracked. Connect the account in Windsor, then Check Windsor now.</SubText>
              {noAccount.map(({ client, deal }) => {
                const waiting = unmapped.filter((a) => channelOfConnector(a.connector) === deal.channel).length;
                return (
                  <TaskRow
                    key={deal.id}
                    tone="info"
                    icon={<ChannelMark channel={deal.channel!} />}
                    title={`${client.name} · ${CHANNEL_LABELS[deal.channel!]}`}
                    meta={`${money(deal.monthlyBudget)} a month · AM ${deal.accountManager ?? client.accountManager ?? "none"}`}
                    hint={waiting ? `${waiting} unlinked ${CHANNEL_LABELS[deal.channel!]} account${waiting === 1 ? "" : "s"} above` : `No ${CHANNEL_LABELS[deal.channel!]} account in Windsor is waiting to be linked`}
                    actions={<Link href={`/clients/${client.id}`} className={buttonClass("secondary", "sm")}>Open client</Link>}
                  />
                );
              })}
            </div>
          )}
        </Card>

        <FilterForm action="/clients/accounts">
          <Toolbar
            start={
              <Select name="ch" defaultValue={chFilter} aria-label="Channel" className={styles.select}>
                <option value="">All channels</option>
                {channels.map((c) => (
                  <option key={c} value={c}>{CHANNEL_LABELS[c]}</option>
                ))}
              </Select>
            }
            end={
              <>
                <Count>{linkedRows.length} linked account{linkedRows.length === 1 ? "" : "s"}</Count>
                <SearchField name="q" placeholder="Search account or client" aria-label="Search account or client" defaultValue={p.q ?? ""} />
                <CheckWindsorButton disabled={!canEdit} />
              </>
            }
          />
        </FilterForm>

        <Card padded={false}>
          {linkedRows.length === 0 ? (
            <EmptyState icon={<Link2 size={22} />} title={links.length ? "No accounts match" : "No accounts linked yet"}>
              {links.length ? "Try All channels or a shorter search." : "Confirm an account in Needs linking above and it shows here."}
            </EmptyState>
          ) : (
            <Table>
              <thead>
                <tr>
                  <th>Ad account</th>
                  <th>Client</th>
                  <th className={tableStyles.num}>Spend this month</th>
                  <th>Last load</th>
                  <th><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {linkedRows.map((r) => (
                  <tr key={r.l.id}>
                    <td>
                      <span className={styles.channel}>
                        {mark(r.l.connector)}
                        <strong>{r.name}</strong>
                      </span>
                      <SubText>{r.l.accountId}</SubText>
                    </td>
                    <td>
                      {r.client ? <Link href={`/clients/${r.client.id}`} className={styles.name}>{r.client.name}</Link> : "—"}
                      <SubText>{r.channel ? CHANNEL_LABELS[r.channel] : r.l.connector}</SubText>
                    </td>
                    <td className={tableStyles.num}>{r.money ? money(r.money.spend) : <SubText>Next load</SubText>}</td>
                    <td>{r.money?.loadedAt ? formatWhen(r.money.loadedAt) : <SubText>Not loaded yet</SubText>}</td>
                    <td className={tableStyles.actions}>
                      <AccountEdit
                        connector={r.l.connector}
                        accountId={r.l.accountId}
                        name={r.name}
                        canEdit={canEdit}
                        details={[
                          { label: "Account", value: accountLabel(r.l) },
                          { label: "Linked to", value: r.client ? `${r.client.name} · ${r.channel ? CHANNEL_LABELS[r.channel] : ""}` : "—" },
                          { label: "Spend this month", value: r.money ? money(r.money.spend) : "Not loaded yet" },
                          { label: "Last load", value: r.money?.loadedAt ? formatWhen(r.money.loadedAt) : "Not loaded yet" },
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        {ignored.length > 0 && (
          <Collapsible title="Ignored accounts" count={ignored.length} description={`Hidden from Needs linking and the Slack summary for ${IGNORE_DAYS} days, then back to be linked. Stop ignoring brings one back now.`}>
            <Table>
              <thead>
                <tr>
                  <th>Ad account</th>
                  <th>Ignored</th>
                  <th>Back in Needs linking</th>
                  <th><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {ignored.map((a) => (
                  <tr key={`${a.connector}|${a.accountId}`}>
                    <td>
                      <span className={styles.channel}>
                        {mark(a.connector)}
                        <strong>{a.accountName}</strong>
                      </span>
                      <SubText>{accountLabel(a)}</SubText>
                    </td>
                    <td>
                      {formatWhen(a.ignoredAt!)}
                      {a.ignoreReason && <SubText>{a.ignoreReason}</SubText>}
                    </td>
                    <td>{formatDay(ignoredUntil(a)!)}</td>
                    <td className={tableStyles.actions}>
                      <StopIgnoring connector={a.connector} accountId={a.accountId} name={a.accountName} canEdit={canEdit} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Collapsible>
        )}
      </div>
    </>
  );
}

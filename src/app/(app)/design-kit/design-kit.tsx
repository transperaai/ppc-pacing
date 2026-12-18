"use client";
import { useState } from "react";
import { Download, Plus, RefreshCw, Search, Trash2, Trophy } from "lucide-react";
import {
  TreeTable, Badge, Button, ButtonTabs, KpiCard, KpiCardGrid, RowCheckbox, Pending, SortHeader, Twisty, SplitBar, Card, Collapsible, Count, DetailList, LinkTabs, SearchField, SectionNav, Segmented, TabCount, Toolbar, Textarea, Checkbox, MoneyInput, CHANNEL_NAMES, CHANNELS, ChannelIcon, Dialog, DialogClose, DialogSection, EmptyState, Field, Input, KpiChip, Menu, MenuContent, MenuItem,
  MenuLabel, MenuSeparator, MenuTrigger, Notice, PageSkeleton, PanelTabs, Pill, StatusDot, TrendChart, TrendExtrasKey, TrendLegend, Tag, TaskRow, ProgressBar, Select, Skeleton, StatTile, SubText, Switch, ChoiceCards, Table, tableStyles, Tabs, Tooltip, useToast, type Status,
} from "@/components/ui";
import { COLOR_GROUPS, MOTION, RADII, SHADOWS, SPACING, TYPE_SCALE } from "@/styles/tokens";
import { TestModeBanner } from "@/components/test-mode-banner";
import styles from "./kit.module.css";

const SECTIONS = ["Colours", "Type", "Spacing", "Radius and shadow", "Motion", "Buttons", "Fields", "Status", "Stat tiles", "KPI cards", "Progress", "Tables", "Tabs", "List toolbars", "Section nav", "Menus and dialogs", "Feedback", "Channels"];
const slug = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, "-");

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <Card id={slug(title)} className={styles.section} title={title} description={description}>
      {children}
    </Card>
  );
}

// Sample rows use seed-reference clients with illustrative figures for 14 Dec; they are not live data.
const SAMPLE: { name: string; channel: (typeof CHANNELS)[number]; spent: string; budget: string; status: Status; label: string; forecast: string }[] = [
  { name: "Bargain Car Rentals", channel: "meta", spent: "$3,360", budget: "$6,000", status: "critical", label: "Critical +24%", forecast: "$7.4k" },
  { name: "Aussie Buckets", channel: "google", spent: "$3,089", budget: "$6,000", status: "over", label: "Over +14%", forecast: "$6.8k" },
  { name: "MUJI", channel: "tiktok", spent: "$903", budget: "$2,500", status: "under", label: "Under −20%", forecast: "$2k" },
  { name: "Seeded Pinterest Co.", channel: "pinterest", spent: "$910", budget: "$2,000", status: "on-track", label: "On track", forecast: "$2k" },
];

export function DesignKit() {
  const toast = useToast();
  const [sw, setSw] = useState(true);
  const [filter, setFilter] = useState("all");
  const [seg, setSeg] = useState<"mine" | "all">("all");
  const [twisty, setTwisty] = useState(true);
  const [picked, setPicked] = useState<string[]>([]);
  const [dialog, setDialog] = useState(false);
  const [bigDialog, setBigDialog] = useState(false);
  const [tick, setTick] = useState(false);
  const [choice, setChoice] = useState("add");
  const [replay, setReplay] = useState(0);

  return (
    <div className={styles.kit}>
      <nav className={styles.nav} aria-label="Kit sections">
        {SECTIONS.map((s) => <a key={s} href={`#${slug(s)}`}>{s}</a>)}
      </nav>

      <Section title="Colours" description="Use the token, never the hex. Values switch with the theme: try Light and Dark from your avatar menu.">
        {COLOR_GROUPS.map((g) => (
          <div key={g.title}>
            <h3 className={styles.groupTitle}>{g.title}</h3>
            <div className={styles.grid}>
              {g.tokens.map((t) => (
                <div key={t.name} className={styles.swatch}>
                  <div className={styles.chip} style={{ background: `var(--${t.name})` }} />
                  <div className={styles.swatchText}>
                    <span className={styles.mono}>--{t.name}</span>
                    <span className={styles.note}>{t.usage}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </Section>

      <Section title="Type" description="Inter for everything, sentence case, tabular figures for numbers.">
        {TYPE_SCALE.map((t) => (
          <div key={t.name} className={styles.typeRow}>
            <div>
              <div className={styles.mono}>--{t.name}</div>
              <div className={styles.note}>{t.usage}</div>
            </div>
            <div style={{ font: `var(--${t.name})`, color: t.name === "text-title" ? "var(--brand-ink)" : undefined, letterSpacing: t.name.includes("title") || t.name.includes("display") ? "var(--tracking-tight)" : undefined }}>{t.sample}</div>
          </div>
        ))}
      </Section>

      <Section title="Spacing" description="4px base. Cards pad 24, gaps between cards 24, page sections 32 apart.">
        <div className={styles.col} style={{ gap: 10 }}>
          {SPACING.map((s) => (
            <div key={s} className={styles.row}>
              <span className={styles.mono} style={{ width: 90 }}>--{s}</span>
              <span className={styles.spaceBar} style={{ width: `var(--${s})` }} />
            </div>
          ))}
        </div>
      </Section>

      <Section title="Radius and shadow" description="Controls 10, cards and dialogs 16, pills round. Cards float on a soft shadow; menus and dialogs higher.">
        <div className={styles.row} style={{ gap: 24 }}>
          {RADII.map((r) => (
            <div key={r} className={styles.col} style={{ gap: 6 }}>
              <div className={styles.shape} style={{ borderRadius: `var(--${r})` }} />
              <span className={styles.mono}>--{r}</span>
            </div>
          ))}
          {SHADOWS.map((s) => (
            <div key={s} className={styles.col} style={{ gap: 6 }}>
              <div className={styles.shape} style={{ borderRadius: "var(--radius-md)", boxShadow: `var(--${s})`, border: 0 }} />
              <span className={styles.mono}>--{s}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Motion" description="Quick and calm, so the app feels alive without slowing work. Turned off for people who ask their computer for reduced motion.">
        <div className={styles.col}>
          {MOTION.map((m) => (
            <div key={m.name} className={styles.row}>
              <span className={styles.mono} style={{ width: 140 }}>--{m.name}</span>
              <span className={styles.note}>{m.usage}</span>
            </div>
          ))}
          <div className={styles.row}>
            <div className={styles.motionBox} style={{ animation: "ap-slide 2.4s var(--ease-spring) infinite" }} />
          </div>
        </div>
      </Section>

      <Section title="Buttons" description="One primary per view. Labels start with a verb, 1 to 3 words. Danger only for removing access or data.">
        <div className={styles.col}>
          <div className={styles.row}>
            <Button variant="primary" icon={<Plus size={16} />}>Edit budget</Button>
            <Button icon={<Download size={16} />}>Export</Button>
            <Button variant="ghost">View history</Button>
            <Button variant="danger" icon={<Trash2 size={16} />}>Remove user</Button>
            <Button variant="danger-ghost">Deactivate</Button>
          </div>
          <div className={styles.row}>
            <Button variant="primary" size="sm">Save</Button>
            <Button size="sm">Cancel</Button>
            <Button variant="primary" loading>Saving</Button>
            <Button disabled>Not allowed</Button>
            <Tooltip content="Refresh data"><Button variant="ghost" size="sm" aria-label="Refresh data"><RefreshCw size={16} /></Button></Tooltip>
          </div>
        </div>
      </Section>

      <Section title="Fields" description="Label above, hint or error below. Errors say what happened, then what to do.">
        <div className={styles.two}>
          <div className={styles.col}>
            <Field label="Monthly budget" hint="From HubSpot. Changes here are logged.">{(id, d) => <Input id={id} aria-describedby={d} defaultValue="$12,000" />}</Field>
            <Field label="Google email" error="That address isn't a Google account. Check the spelling and try again.">{(id, d) => <Input id={id} aria-describedby={d} aria-invalid="true" defaultValue="priya@aperitif" />}</Field>
            <Field label="Search">{(id) => <Input id={id} placeholder="Search clients" />}</Field>
          </div>
          <div className={styles.col}>
            <Field label="Role">{(id) => <Select id={id} defaultValue="editor"><option value="viewer">Viewer</option><option value="editor">Editor</option><option value="admin">Admin</option></Select>}</Field>
            <Field label="Disabled">{(id) => <Input id={id} disabled defaultValue="Read only" />}</Field>
            <Field label="Why are you changing it?" hint="Saved in the change log with the change.">{(id, d) => <Textarea id={id} aria-describedby={d} defaultValue="MUJI is in a sale month, so a bigger swing is normal." />}</Field>
            <Field label="Monthly budget (money)" hint="MoneyInput: $ in front, figures right-aligned.">{(id, d) => <MoneyInput id={id} aria-describedby={d} defaultValue="6,600" />}</Field>
            <Field label="Type $6,600 to confirm" hint="With noPaste, pasting is blocked so the amount is typed.">{(id, d) => <MoneyInput id={id} aria-describedby={d} noPaste placeholder="0" />}</Field>
            <Checkbox checked={tick} onCheckedChange={setTick} label="The client approved this change" />
            <Switch checked={sw} onCheckedChange={setSw} label="Send Slack alerts for this client" />
            <Switch checked={false} onCheckedChange={() => {}} label="Disabled switch" disabled />
          </div>
        </div>
      </Section>

      <Section title="Status" description="Pacing status always pairs a colour with a word and a dot. KPI chips show the value against target. Tags label things, such as a channel and its budget, and are never a status.">
        <div className={styles.col}>
          <div className={styles.row}>
            <Pill status="critical-strong">Budget mismatch</Pill>
            <Pill status="critical">Critical −32%</Pill>
            <Pill status="over">Over +14%</Pill>
            <Pill status="under">Under −18%</Pill>
            <Pill status="on-track">On track</Pill>
            <Pill status="neutral">No KPIs set</Pill>
            <Pill status="brand" dot={false}>You</Pill>
            <Badge label="2 waiting">2</Badge>
          </div>
          <div className={styles.row}>
            <KpiChip name="ROAS" value="2.58×" change="▲1%" good />
            <KpiChip name="CPA" value="$41.20" change="▲12%" good={false} />
            <KpiChip name="CTR" value="4.78%" change="▲6%" good />
            <KpiChip name="Frequency" value="2.70" change="▲13%" good={false} alert />
          </div>
          <div className={styles.row}>
            <KpiChip name="ROAS" value="2.58×" change="▲1%" good against="vs target" />
            <KpiChip name="CTR" value="3.31%" change="▼25%" good={false} against="vs 4-wk avg" alert />
          </div>
          <div className={styles.row}>
            <Tag icon={<ChannelIcon channel="google" size={20} />}>Google Ads $12,000</Tag>
            <Tag icon={<ChannelIcon channel="meta" size={20} />}>Meta $6,500 · Paused</Tag>
            <Tag tone="warn">Needs setup: Programmatic</Tag>
            <Tag tone="winner" icon={<Trophy size={14} />} title="Winner in the Monday scan">Winner</Tag>
          </div>
        </div>
      </Section>

      <Section title="Stat tiles" description="Headline numbers. On the pacing board they double as status filters: click one.">
        <div className={styles.tiles}>
          {([["all", "All clients", 8, undefined], ["critical", "Critical", 2, "critical"], ["over", "Over", 1, "over"], ["under", "Under", 2, "under"], ["on-track", "On track", 3, "on-track"]] as const).map(([k, label, n, st], i) => (
            <StatTile key={k} label={label} value={n} status={st} selected={filter === k} onSelect={() => setFilter(k)} style={{ ["--i" as string]: i }} />
          ))}
        </div>
      </Section>

      <Section title="KPI cards" description="The client page's KPIs tab (ticket #17): one card per KPI, the main one marked, the value, what it's compared with, then its status pills. On alert: critical border and tint; watched for a day: over border.">
        <KpiCardGrid>
          <KpiCard name="CPA" main value="$100.00" state="breach" lines={["Target $80.00"]} muted={["4-wk avg $61.00", "Lower is better"]} pills={<><Pill status="critical">▲25% worse</Pill><Pill status="critical">On alert 2 days</Pill></>} />
          <KpiCard name="CTR" value="3.31%" lines={["vs 4-wk avg 3.28%"]} muted={["No target set", "Higher is better"]} pills={<><Pill status="on-track">▲1% better</Pill><Pill status="on-track">Within threshold</Pill></>} />
          <KpiCard name="Conversions" value="6" lines={["Target 10"]} muted={["Not enough volume yet: 6 of 10 conversions"]} pills={<Pill status="neutral">Low volume</Pill>} />
        </KpiCardGrid>
      </Section>

      <Section title="Progress" description="The big pacing bar for the client page (Aussie Buckets shown, illustrative figures): spend against budget, the marker is where spend should be today. Never squeezed into a table.">
        <div className={styles.row} style={{ marginBottom: 8 }}>
          <Button size="sm" icon={<RefreshCw size={14} />} onClick={() => setReplay((n) => n + 1)}>Replay</Button>
        </div>
        <div key={replay}>
          {[
            { ch: "google" as const, budget: "$6,000", status: "on-track" as Status, pill: "On track", spent: 2690, max: 6000, plan: 2710, note: "$20 behind plan" },
            { ch: "meta" as const, budget: "$3,000", status: "critical" as Status, pill: "Critical +24%", spent: 1680, max: 3000, plan: 1355, note: "$325 ahead of plan" },
            { ch: "microsoft" as const, budget: "$1,000", status: "under" as Status, pill: "Under −18%", spent: 371, max: 1000, plan: 452, note: "$81 behind plan" },
          ].map((c) => (
            <div key={c.ch} className={styles.channelLine}>
              <div className={styles.channelHead}>
                <ChannelIcon channel={c.ch} size={24} />
                {CHANNEL_NAMES[c.ch]} <span className={styles.muted}>{c.budget} budget</span>
                <Pill status={c.status}>{c.pill}</Pill>
              </div>
              <ProgressBar value={c.spent} max={c.max} plan={c.plan} planLabel={`Plan for today $${c.plan.toLocaleString("en-AU")}`} status={c.status} label={`${CHANNEL_NAMES[c.ch]} spend`} />
              <div className={styles.note}><strong style={{ color: "var(--ink)" }}>${c.spent.toLocaleString("en-AU")}</strong> spent of ${c.max.toLocaleString("en-AU")} · {c.note}</div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Spend trend" description="The client page's chart for one channel (ticket #9): the plan line in ink, spend and forecast in the channel's pace colour, the budget line and Today, a labelled moment, and the day's figures on hover. One y axis. A table of the same figures sits behind it for screen readers.">
        <div className={styles.channelHead}>
          <StatusDot status="over" /> Over <StatusDot status="critical" /> Critical <StatusDot status="under" /> Under <StatusDot status="on-track" /> On track
          <span className={styles.muted}>Status dots beside a word (status tabs, trend tabs), never alone.</span>
        </div>
        <TrendLegend status="over" extras extraLines />
        <TrendChart
          label="Meta (sample): plan, spend and forecast for December"
          budget={4000}
          today="2026-12-09"
          status="over"
          markers={[{ date: "2026-12-04", on: "spent", label: "Went over pace · 4 Dec" }]}
          extras={[{
            start: "2026-12-10",
            end: "2026-12-19",
            name: "Boxing Day push",
            pace: "Under −25%",
            detail: "Extra: Boxing Day push, +$2,000, 10–19 Dec. Agreed with the client on 9 Dec",
            points: Array.from({ length: 10 }, (_, i) => ({ date: `2026-12-${String(10 + i).padStart(2, "0")}`, plan: 200 * (i + 1), spent: i < 5 ? 150 * (i + 1) : null, forecast: i >= 4 ? 750 + 150 * (i - 4) : null })),
          }]}
          points={Array.from({ length: 31 }, (_, i) => {
            const d = `2026-12-${String(i + 1).padStart(2, "0")}`;
            const plan = Math.round((4000 * (i + 1) / 31) * 100) / 100;
            const spent = i < 9 ? Math.round(plan * (i < 3 ? 1 : 1.08) * 100) / 100 : null;
            const forecast = i >= 8 ? Math.round((1251 + 139 * (i - 8)) * 100) / 100 : null;
            return { date: d, plan, spent, forecast };
          })}
        />
        <TrendExtrasKey extras={[{ start: "2026-12-10", end: "2026-12-19", name: "Boxing Day push", detail: "Extra: Boxing Day push, +$2,000, 10–19 Dec. Agreed with the client on 9 Dec" }]} />
      </Section>

      <Card id="tables" className={styles.section} padded={false} title="Tables" description="Numbers right-aligned in tabular figures. Rows fade in and highlight on hover. Comfortable density. A row checkbox picks rows for a bulk action (KPI targets); the heading one picks all shown.">
        <Table>
          <thead>
            <tr><th style={{ width: "1%" }}><RowCheckbox label="Select all (sample)" checked={picked.length === SAMPLE.length} indeterminate={picked.length > 0} onCheckedChange={(on) => setPicked(on ? SAMPLE.map((r) => r.name) : [])} /></th><th>Client / channel</th><th className={tableStyles.num}>Spent / budget</th><th>Pace</th><th className={tableStyles.num}>Forecast</th></tr>
          </thead>
          <tbody>
            {SAMPLE.map((r, i) => (
              <tr key={r.name} style={{ animationDelay: `${i * 40}ms` }}>
                <td><RowCheckbox label={`Select ${r.name}`} checked={picked.includes(r.name)} onCheckedChange={(on) => setPicked((p) => (on ? [...p, r.name] : p.filter((x) => x !== r.name)))} /></td>
                <td>
                  <div className={styles.row} style={{ gap: 10, flexWrap: "nowrap" }}>
                    <ChannelIcon channel={r.channel} />
                    <div><strong style={{ fontWeight: 600 }}>{r.name}</strong><SubText>{CHANNEL_NAMES[r.channel]}</SubText></div>
                  </div>
                </td>
                <td className={tableStyles.num}><strong style={{ fontWeight: 600 }}>{r.spent}</strong> <span className={styles.muted}>/ {r.budget}</span></td>
                <td><Pill status={r.status}>{r.label}</Pill></td>
                <td className={tableStyles.num}>{r.forecast}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>

      <Section title="Tabs" description="For views of the same thing (a client's plan, campaigns, KPIs). The coral underline slides to the active tab.">
        <Tabs
          tabs={[
            { value: "plan", label: "Plan & pacing", content: <p className={styles.note}>Budget split and channel pacing go here.</p> },
            { value: "campaigns", label: "Campaigns", content: <p className={styles.note}>Campaign table goes here.</p> },
            { value: "kpis", label: "KPIs", content: <p className={styles.note}>KPI targets go here.</p> },
            { value: "activity", label: <>Activity <Badge>1</Badge></>, content: <p className={styles.note}>Change log goes here.</p> },
          ]}
        />
        <p className={styles.note}>Link tabs look the same but are links, for a filter kept in the address (like the Change log&apos;s source filter).</p>
        <LinkTabs label="Filter changes (sample)" tabs={[{ href: "/design-kit", label: <>All <TabCount>20</TabCount></>, current: true }, { href: "/design-kit?source=app", label: <>App <TabCount>13</TabCount></>, current: false }, { href: "/design-kit?source=hubspot", label: <>HubSpot <TabCount>5</TabCount></>, current: false }]} />
        <p className={styles.note}>Panel tabs look the same and keep the tab in the address too, but every panel comes with the page, so a click switches at once with no wait (like a client page&apos;s tabs). Use them when the panels are already loaded; use link tabs when a tab needs its own request.</p>
        <PanelTabs
          label="Client sections (sample)"
          param="kitTab"
          initial="plan"
          initialSearch=""
          tabs={[{ id: "plan", href: "/design-kit", label: "Plan & pacing" }, { id: "campaigns", href: "/design-kit?kitTab=campaigns", label: "Campaigns" }, { id: "alerts", href: "/design-kit?kitTab=alerts", label: <>Alerts <TabCount tone="warn">2</TabCount></> }]}
          panels={{ plan: <p className={styles.note}>Budget split and channel pacing.</p>, campaigns: <p className={styles.note}>Campaign table.</p>, alerts: <p className={styles.note}>Two open alerts.</p> }}
        />
      </Section>

      <Section title="List toolbars" description="From the prototype: filters on the left; the count, search and main action on the right. Segmented switches flip between views of one list (Mine / All AMs). Inset, the toolbar sits inside a card above its table.">
        <Toolbar
          start={<><Segmented label="Whose clients (sample)" items={[{ label: "Mine", current: seg === "mine", onSelect: () => setSeg("mine") }, { label: "All AMs", current: seg === "all", onSelect: () => setSeg("all") }]} /><Select aria-label="Status (sample)" defaultValue="" style={{ width: 180 }}><option value="">Any status</option><option>Active</option></Select></>}
          end={<><Count>8 clients</Count><SearchField placeholder="Search clients" aria-label="Search clients (sample)" /></>}
        />
        <Card padded={false} as="div">
          <Toolbar inset start={<Count>9 active</Count>} end={<SearchField size="sm" placeholder="Search people" aria-label="Search people (sample)" />} />
          <p className={styles.note} style={{ padding: "var(--space-4)" }}>The table goes here.</p>
          <Collapsible flush title="Deactivated" count={1}>
            <p className={styles.note} style={{ padding: "0 var(--space-5) var(--space-4)" }}>A flush collapsible closes off a card, like Team&apos;s deactivated people.</p>
          </Collapsible>
        </Card>
      </Section>

      <Section title="Expanding rows and placeholders" description="From the prototype's pacing board. A twisty opens a row to show the rows under it; sort headings sort the table. Pending stands in for a figure a later ticket builds, so the layout matches the prototype without faking data: dashed, muted, and its tooltip names the ticket.">
        <ButtonTabs label="Pace status (sample)" items={[{ label: <>All <TabCount>8</TabCount></>, current: true }, { label: <><StatusDot status="critical" />Critical <TabCount>2</TabCount></>, current: false, onSelect: () => {} }, { label: <>Budgets</>, current: false, disabled: true, title: "Comes with ticket #13" }]} end={<Pending title="Comes with ticket #17">KPI alerts</Pending>} />
        <Card padded={false} as="div">
          <Table>
            <thead><tr><th aria-label="Open" /><th>Client / channel</th><th className={tableStyles.num}><SortHeader dir="desc" onSort={() => {}}>Spent / budget</SortHeader></th><th><SortHeader onSort={() => {}}>Pace</SortHeader></th></tr></thead>
            <tbody>
              <tr><td><Twisty open={twisty} label="Aussie Buckets (sample)" onToggle={() => setTwisty(!twisty)} /></td><td>Aussie Buckets</td><td className={tableStyles.num}>$4,334 / $10k</td><td><Pill status="critical">Critical · G +18.1%</Pill></td></tr>
              {twisty && <tr><td /><td>Google Ads</td><td className={tableStyles.num}>$2,650 / $6k</td><td><Pill status="critical">Out of date</Pill></td></tr>}
            </tbody>
          </Table>
        </Card>
        <p className={styles.note}>Tree table: a campaign&apos;s ad sets and their ads in one table. Names indent one step per level behind a twisty; every other column stays aligned, so figures read straight down. Deeper rows are lighter. A linked-to row is outlined in gold and scrolled to (the Winners page&apos;s Show). Expand all on the Campaigns tab opens every row.</p>
        <Card padded={false} as="div">
          <TreeTable
            label="Ad sets and ads (sample)"
            columns={[{ key: "n", label: "Ad set / ad" }, { key: "s", label: "Spent this month", num: true }, { key: "cpa", label: "CPA", num: true }, { key: "c", label: "Conv.", num: true }, { key: "ctr", label: "CTR", num: true }]}
            rows={[
              { key: "a", name: "Lookalike 1%", open: true, cells: ["Lookalike 1%", <strong key="s">$955</strong>, "$67.46", "14.16", "2.74%"], children: [
                { key: "a1", name: "Video 15s", cells: ["Video 15s", "$499", "$58.20", "8.57", "2.34%"] },
                { key: "a2", name: "Carousel", focused: true, cells: ["Carousel", "$456", "$52.34", "8.72", "3.15%"] },
              ] },
              { key: "b", name: "Interests - Travel", cells: ["Interests - Travel", <strong key="s">$931</strong>, "$50.10", "18.42", "3.01%"], children: [{ key: "b1", name: "Static", cells: ["Static", "$931", "$50.10", "18.42", "3.01%"] }] },
            ]}
          />
        </Card>
        <p className={styles.note}>Split bar: how one total divides into parts (the client page&apos;s budget split). A series colour per part in a fixed order, not status colours; hover a segment to name it.</p>
        <SplitBar label="Budget split (sample)" total={10000} parts={[{ key: "g", label: "Google Ads", amount: 6000, note: <><strong>$6,000</strong> · 60%</> }, { key: "m", label: "Meta", amount: 3000, note: <><strong>$3,000</strong> · 30%</> }, { key: "ms", label: "Microsoft", amount: 1000, note: <><strong>$1,000</strong> · 10%</> }]} />
        <p className={styles.note}>Segmented and tab items can be disabled with a title saying which ticket brings them (the board&apos;s Budgets view and status tabs).</p>
      </Section>

      <Section title="Section nav" description="From the prototype's Settings: the groups on the left, the chosen group on the right. Each group is a link, so the choice survives a reload. A count marks groups with changed values.">
        <SectionNav
          label="Settings groups (sample)"
          top={<SearchField placeholder="Find a setting" aria-label="Find a setting (sample)" />}
          foot={<Switch checked={!sw} onCheckedChange={(v) => setSw(!v)} label="Only changed" />}
          groups={[[{ href: "/design-kit#section-nav", label: "Pacing", count: 1, current: true }, { href: "/design-kit?g=connections#section-nav", label: "Connections and safety", current: false }], [{ href: "/design-kit?g=overrides#section-nav", label: "Overrides", count: 2, current: false }]]}
        >
          <Card as="div" title="Pacing" description="When a client counts as off pace, and what gets flagged."><p className={styles.note}>The group&apos;s settings go here.</p></Card>
        </SectionNav>
      </Section>

      <Section title="Menus and dialogs" description="Menus for a short list of actions; dialogs for a focused task or a confirmation.">
        <div className={styles.row}>
          <Menu>
            <MenuTrigger asChild><Button>Open menu</Button></MenuTrigger>
            <MenuContent align="start">
              <MenuLabel>Client</MenuLabel>
              <MenuItem icon={<Search size={16} />}>View in HubSpot</MenuItem>
              <MenuItem icon={<Download size={16} />}>Export month</MenuItem>
              <MenuSeparator />
              <MenuItem icon={<Trash2 size={16} />} danger>Archive client</MenuItem>
            </MenuContent>
          </Menu>
          <Dialog
            open={dialog}
            onOpenChange={setDialog}
            trigger={<Button variant="primary">Open dialog</Button>}
            title="Deactivate Sam Lee?"
            description="They are signed out within a minute and can&apos;t sign back in. You can reactivate them later with the same role."
            footer={<><DialogClose asChild><Button>Cancel</Button></DialogClose><Button variant="danger" onClick={() => { setDialog(false); toast("Sam Lee deactivated"); }}>Deactivate</Button></>}
          />
          <Dialog
            open={bigDialog}
            onOpenChange={setBigDialog}
            size="lg"
            eyebrow="Edit budget · Client"
            trigger={<Button>Open large dialog</Button>}
            title="December budget"
            description="Large dialogs (800 px) hold a form; the body scrolls and the footer stays put, with a summary on its left."
            footerStart="Total $6,600 → $7,000"
            footer={<><DialogClose asChild><Button>Cancel</Button></DialogClose><Button variant="primary" onClick={() => { setBigDialog(false); toast("Budget saved"); }}>Save</Button></>}
          >
            <Field label="Monthly budget">{(id) => <MoneyInput id={id} defaultValue="7,000" />}</Field>
          </Dialog>
          <Dialog
            size="wide"
            trigger={<Button>Open wide dialog</Button>}
            title="Mark PA-1030 known"
            description="A short form: wider, with room between the fields."
            footer={<><DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose><DialogClose asChild><Button variant="primary">Mark known</Button></DialogClose></>}
          >
            <Field label="Why it's known" hint="Shown on the alert with your name.">
              {(fid, d) => <Textarea id={fid} aria-describedby={d} rows={3} placeholder="Client approved a push week" />}
            </Field>
            <Field label="Remind me again in" hint="If it's still there then, it comes back to Open and the AM is reminded.">
              {() => <Segmented label="Remind me again in" items={[{ label: "1 day", current: true }, { label: "3 days", current: false }, { label: "7 days", current: false }]} />}
            </Field>
          </Dialog>
          <Dialog
            size="xl"
            trigger={<Button>Open extra-large dialog</Button>}
            eyebrow="Plan flights · White & Co."
            title="Meta"
            footerStart="Adds $2,000 Extra, 10–19 Dec"
            footer={<DialogClose asChild><Button>Close</Button></DialogClose>}
          >
            <p className={styles.note}>Extra-large (up to 1040 × 880 px) holds a form with a live preview beside it, such as the Flight planner (ticket #16). The body scrolls, the footer stays put, full screen on a phone.</p>
          </Dialog>
          <Dialog
            size="lg"
            trigger={<Button>Open a sectioned form</Button>}
            title="Sam Lee"
            description="sam@aperitif.agency"
            footerStart="No changes yet"
            footer={<><DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose><Button variant="primary">Save</Button></>}
          >
            <DialogSection title="Slack" description="How the 9:00 summary reaches them.">
              <Field label="Slack member ID">{(id) => <Input id={id} placeholder="U04ABC12DEF" />}</Field>
            </DialogSection>
            <DialogSection title="Access" description="Signs them out at once. Their history is kept.">
              <Button variant="danger" size="sm">Deactivate</Button>
            </DialogSection>
          </Dialog>
        </div>
        <p className={styles.note}>A longer form can split its body into DialogSections: a title and a line on the left, the controls on the right (Team&apos;s Edit).</p>
        <p className={styles.note}>Choice cards start a task with two or three big options (the Flight planner&apos;s jobs).</p>
        <ChoiceCards
          label="What do you want to do? (sample)"
          items={[
            { key: "add", title: "Add an Extra", sub: "Promo or launch money on top", current: choice === "add", onSelect: () => setChoice("add") },
            { key: "edit", title: "Edit Extras", sub: "Change or remove an Extra", current: choice === "edit", onSelect: () => setChoice("edit") },
          ]}
        />
        <p className={styles.note}>A detail list shows one record&apos;s fields, such as a change in the change log.</p>
        <DetailList items={[{ label: "Where", value: "MUJI: Meta only" }, { label: "Before", value: "20%" }, { label: "After", value: <strong>35%</strong> }, { label: "Why", value: "Sale month, bigger swings are normal." }]} />
      </Section>

      <Section title="Feedback" description="Toasts confirm what just happened, in past tense. Notices sit in the page. Skeletons hold space while data loads; a page skeleton shows a whole page's outline the moment a link is clicked. Empty states say what will appear. The test mode banner sits on top of every screen while test mode is on.">
        <div className={styles.col}>
          <div className={styles.row}>
            <Button onClick={() => toast("Budget saved")}>Show success toast</Button>
            <Button onClick={() => toast("HubSpot didn't respond. Try again in a minute.", "critical")}>Show error toast</Button>
          </div>
          <Notice tone="info">Data up to Wed 9 Dec. The next load runs at 6:00 am.</Notice>
          <Notice tone="warn">3 open No data alerts: Aussie Buckets, Easy AML and Red Rooster. Their figures are marked &quot;out of date&quot; until the data is back.</Notice>
          <Notice tone="critical">Meta connection expired. Reconnect the account to keep pacing.</Notice>
          <Notice tone="critical-strong">Client total and channels don&apos;t add up: $2,000 not given to any channel.</Notice>
          <Notice tone="success">Budget sent to HubSpot.</Notice>
          <div style={{ borderRadius: "var(--radius-md)", overflow: "hidden", border: "1px solid var(--border)" }}><TestModeBanner /></div>
          <div className={styles.col} style={{ gap: 8, maxWidth: 420 }}>
            <Skeleton width="80%" /><Skeleton width="60%" /><Skeleton width="70%" />
          </div>
          <p className={styles.note}>A page skeleton is the page&apos;s outline, shown the moment a link is clicked while its figures load. The list one is every page; the client one adds the four tiles and the tab bar.</p>
          <div style={{ border: "1px dashed var(--border)", borderRadius: "var(--radius-md)", padding: "var(--space-4)" }}><PageSkeleton rows={3} /></div>
          <div style={{ border: "1px dashed var(--border)", borderRadius: "var(--radius-md)", padding: "var(--space-4)" }}><PageSkeleton variant="client" rows={2} /></div>
          <p className={styles.note}>A task row is one item on a short to-do list in the page, such as an ad account waiting to be linked. Warn when a suggestion is ready, info when someone has to decide.</p>
          <TaskRow
            icon={<ChannelIcon channel="google" size={20} />}
            title="Aussie Buckets AU"
            meta="Google Ads 412-873-1190 · first seen 15 Dec"
            hint="Looks like Aussie Buckets · Google Ads, 92% match"
            actions={<><Select size="sm" aria-label="Channel deal" defaultValue="a"><option value="a">Aussie Buckets · Google Ads</option></Select><Button size="sm" variant="primary" onClick={() => toast("Linked")}>Confirm</Button><Button size="sm" variant="ghost">Ignore</Button></>}
          />
          <TaskRow tone="info" icon={<ChannelIcon channel="meta" size={20} />} title="Harbour Physio" meta="Meta act_7712093345 · first seen 15 Dec" hint="No channel deal matches. Link it to one, or ignore it." actions={<Button size="sm" variant="ghost">Ignore</Button>} />
          <Collapsible title="Not active" count={2} description="Ended or removed in HubSpot. Kept for the record, never paced, and closed until you open it.">
            <p className={styles.note} style={{ padding: "0 var(--space-5) var(--space-4)" }}>MUJI · Whole client, every deal Ended in HubSpot</p>
          </Collapsible>
          <Card as="div"><EmptyState icon={<Search size={22} />} title="No clients match" action={<Button size="sm" onClick={() => setFilter("all")}>Clear filters</Button>}>Try another status or AM.</EmptyState></Card>
        </div>
      </Section>

      <Section title="Channels" description="Each ad platform's own logo, always with its name nearby.">
        <div className={styles.row} style={{ gap: 20 }}>
          {CHANNELS.map((c) => (
            <span key={c} className={styles.row} style={{ gap: 8 }}><ChannelIcon channel={c} size={28} />{CHANNEL_NAMES[c]}</span>
          ))}
        </div>
      </Section>
    </div>
  );
}

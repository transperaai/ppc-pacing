"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { SearchX } from "lucide-react";
import {
  Button,
  ButtonTabs,
  Card,
  ChannelIcon,
  Dialog,
  DialogClose,
  EmptyState,
  Field,
  Notice,
  Pill,
  ProgressBar,
  RowCheckbox,
  SearchField,
  Select,
  Table,
  TabCount,
  tableStyles,
  Textarea,
  useToast,
} from "@/components/ui";
import { CHANNEL_ICON } from "@/components/channel-icon-map";
import { KpiEditor } from "@/components/kpi-editor";
import type { Channel } from "@/lib/clients";
import { templateFills, type KpiEditorClient } from "@/lib/kpi-view";
import { KPIS, OVERALL, TEMPLATES, type ClientType } from "@/lib/kpis";
import styles from "./kpi-targets.module.css";

export type KpiTargetRow = {
  id: string;
  name: string;
  am: string | null;
  type: string | null;
  main: { name: string; target: string | null; fromType: boolean } | null;
  channels: { channel: Channel; label: string; main: string | null }[];
  have: number;
  of: number;
  complete: boolean;
  editor: KpiEditorClient;
};

type Tab = "need" | "done" | "all";
const TEMPLATE_CHOICES = ["lead_gen", "ecommerce", "awareness"] as const satisfies readonly ClientType[];

/** The list under the KPI targets header: progress, tabs and filters, the bulk bar and the table. */
export function KpiTargetsView({ rows, canEdit }: { rows: KpiTargetRow[]; canEdit: boolean }) {
  const [tab, setTab] = useState<Tab>("need");
  const [am, setAm] = useState("");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<{ id: string; missing: boolean } | null>(null);
  const [bulk, setBulk] = useState(false);

  const done = rows.filter((r) => r.complete).length;
  const ams = useMemo(() => [...new Set(rows.map((r) => r.am).filter((a): a is string => !!a))].sort(), [rows]);
  const filtered = rows.filter((r) => (!am || r.am === am) && (!q.trim() || r.name.toLowerCase().includes(q.trim().toLowerCase())));
  const counts = { need: filtered.filter((r) => !r.complete).length, done: filtered.filter((r) => r.complete).length, all: filtered.length };
  const shown = filtered.filter((r) => tab === "all" || (tab === "need" ? !r.complete : r.complete));
  const picked = shown.filter((r) => sel.has(r.id));
  const toggle = (id: string, on: boolean) => setSel((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });
  const editRow = editing ? rows.find((r) => r.id === editing.id) : null;

  return (
    <>
      <div className={styles.progress}>
        <span><strong>{done} of {rows.length}</strong> clients complete</span>
        <div className={styles.bar}>
          <ProgressBar value={done} max={Math.max(rows.length, 1)} status="on-track" label={`${done} of ${rows.length} clients complete`} />
        </div>
        <span className={styles.muted}>{rows.length - done} still need a main KPI on every channel</span>
      </div>

      <div className={styles.toolbar}>
        <ButtonTabs
          label="Setup status"
          items={([
            ["need", "Incomplete"],
            ["done", "Complete"],
            ["all", "All"],
          ] as const).map(([k, l]) => ({ label: <>{l} <TabCount>{counts[k]}</TabCount></>, current: tab === k, onSelect: () => setTab(k) }))}
        />
        <span className={styles.filters}>
          <Select aria-label="Account manager" value={am} onChange={(e) => setAm(e.target.value)} className={styles.amSelect}>
            <option value="">All account managers</option>
            {ams.map((a) => <option key={a} value={a}>{a}</option>)}
          </Select>
          <SearchField placeholder="Search clients" aria-label="Search clients" value={q} onChange={(e) => setQ(e.target.value)} />
        </span>
      </div>

      {picked.length > 0 && (
        <div className={styles.bulk} role="region" aria-label="Bulk setup">
          <strong>{picked.length} client{picked.length === 1 ? "" : "s"} selected</strong>
          <Button size="sm" variant="primary" onClick={() => setBulk(true)}>Apply client type template</Button>
          <Button size="sm" variant="ghost" onClick={() => setSel(new Set())}>Clear</Button>
        </div>
      )}

      <Card padded={false} className={styles.card}>
        {shown.length === 0 ? (
          <EmptyState icon={<SearchX size={22} />} title={tab === "need" && !q && !am ? "Every client is complete. Nice." : "No clients match"}>
            {(q || am) && <Button variant="ghost" size="sm" onClick={() => { setQ(""); setAm(""); }}>Clear filters</Button>}
          </EmptyState>
        ) : (
          <Table className={styles.table}>
            <thead>
              <tr>
                <th className={styles.cb}>
                  <RowCheckbox label="Select all shown" disabled={!canEdit} checked={picked.length === shown.length} indeterminate={picked.length > 0} onCheckedChange={(on) => setSel(on ? new Set(shown.map((r) => r.id)) : new Set())} />
                </th>
                <th>Client</th>
                <th className={styles.wide}>Owner</th>
                <th className={styles.wide}>Type</th>
                <th className={styles.wide}>Main KPI</th>
                <th className={styles.wide}>Channels</th>
                <th className={styles.wide}>Status</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const missing = r.channels.filter((c) => !c.main);
                return (
                  <tr key={r.id}>
                    <td className={styles.cb}>
                      <RowCheckbox label={`Select ${r.name}`} disabled={!canEdit} checked={sel.has(r.id)} onCheckedChange={(on) => toggle(r.id, on)} />
                    </td>
                    <td>
                      <Link href={`/clients/${r.id}?tab=kpis`} className={styles.name}>{r.name}</Link>
                      <span className={styles.marks}>
                        {r.channels.map((c) => (
                          <span key={c.channel} className={c.main ? undefined : styles.miss}>
                            <ChannelIcon channel={CHANNEL_ICON[c.channel]} size={16} label={`${c.label}: ${c.main ? `main KPI ${c.main}` : "needs a main KPI"}`} />
                          </span>
                        ))}
                      </span>
                    </td>
                    <td className={styles.wide}>{r.am ?? "—"}</td>
                    <td className={styles.wide}>{r.type ?? <span className={styles.muted}>Not set</span>}</td>
                    <td className={styles.wide}>
                      {r.main ? (
                        <>
                          {r.main.name} {r.main.target ? <strong className={styles.num}>{r.main.target}</strong> : <span className={styles.muted}>vs 4-wk</span>}
                        </>
                      ) : (
                        <span className={styles.muted}>None</span>
                      )}
                    </td>
                    <td className={styles.wide}>
                      <span className={missing.length ? styles.countMiss : styles.count} title={missing.length ? `Missing a main KPI: ${missing.map((c) => c.label).join(", ")}` : "Every channel has a main KPI"}>
                        {r.have} of {r.of}
                      </span>
                    </td>
                    <td className={styles.wide}>
                      {r.complete ? <Pill status="on-track">Complete</Pill> : <span title={`${missing.map((c) => c.label).join(", ")} need${missing.length === 1 ? "s" : ""} a main KPI`}><Pill status="over">Incomplete</Pill></span>}
                    </td>
                    <td className={tableStyles.num}>
                      {r.complete ? (
                        <Button size="sm" onClick={() => setEditing({ id: r.id, missing: false })}>{canEdit ? "Edit" : "View"}</Button>
                      ) : canEdit ? (
                        <Button size="sm" variant="primary" onClick={() => setEditing({ id: r.id, missing: true })}>Set up</Button>
                      ) : (
                        <Button size="sm" onClick={() => setEditing({ id: r.id, missing: false })}>View</Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>

      {editRow && (
        <KpiEditor
          key={editRow.id}
          client={editRow.editor}
          open={!!editing}
          onOpenChange={(o) => !o && setEditing(null)}
          canEdit={canEdit}
          startOn={editing?.missing ? (editRow.editor.firstMissing ?? OVERALL) : OVERALL}
        />
      )}
      <TemplateDialog open={bulk} onOpenChange={setBulk} rows={picked} onDone={() => setSel(new Set())} />
    </>
  );
}

/** "Apply client type template" for the picked clients: the template, a preview of what fills, and the reason. */
function TemplateDialog({ open, onOpenChange, rows, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; rows: KpiTargetRow[]; onDone: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const types = [...new Set(rows.map((r) => r.editor.setup.clientType).filter((t): t is ClientType => !!t && t !== "custom"))];
  const [template, setTemplate] = useState<ClientType>("lead_gen");
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setTemplate(types.length === 1 ? types[0] : "lead_gen");
      setReason("");
      setTried(false);
      setError(null);
    }
  }
  const plan = rows.map((r) => ({ r, fills: templateFills(r.editor.setup, template, r.editor.channels) })).filter((p) => p.fills.length);
  const lines = plan.flatMap((p) => p.fills.map((f) => ({ ...f, client: p.r.name })));
  const channelLines = lines.filter((l) => l.scope !== OVERALL).length;

  const apply = async () => {
    setTried(true);
    setError(null);
    if (!reason.trim()) return;
    setBusy(true);
    const res = await fetch("/api/kpis/apply-template", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ clientIds: rows.map((r) => r.id), template, reason }),
    });
    setBusy(false);
    if (!res.ok) return setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "That didn't apply. Try again.");
    onOpenChange(false);
    onDone();
    toast(`Filled ${channelLines} channel${channelLines === 1 ? "" : "s"} across ${plan.length} client${plan.length === 1 ? "" : "s"}`);
    router.refresh();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Apply client type template"
      description={`${rows.length} client${rows.length === 1 ? "" : "s"} selected`}
      footer={
        <>
          <DialogClose asChild>
            <Button variant="ghost">Cancel</Button>
          </DialogClose>
          <Button variant="primary" loading={busy} disabled={!lines.length} onClick={() => void apply()}>
            Apply to {channelLines} channel{channelLines === 1 ? "" : "s"}
          </Button>
        </>
      }
    >
      <Field label="Template" hint={`${TEMPLATES[template].kpis.map((k) => KPIS[k].name).join(", ")}, with ${KPIS[TEMPLATES[template].main!].name} as main.`}>
        {(id, d) => (
          <Select id={id} aria-describedby={d} value={template} onChange={(e) => setTemplate(e.target.value as ClientType)}>
            {TEMPLATE_CHOICES.map((t) => <option key={t} value={t}>{TEMPLATES[t].name}</option>)}
          </Select>
        )}
      </Field>
      {lines.length ? (
        <>
          <p className={styles.text}>
            Fills <strong>{channelLines} channel{channelLines === 1 ? "" : "s"}</strong>{lines.length > channelLines ? " and the overall KPIs" : ""} across <strong>{plan.length} client{plan.length === 1 ? "" : "s"}</strong>. Existing KPIs and targets are kept; a client with no type becomes {TEMPLATES[template].name}.
          </p>
          <ul className={styles.preview}>
            {lines.slice(0, 10).map((l) => (
              <li key={`${l.client}-${l.scope}`}>
                <strong>{l.client}</strong> {l.label}: {[l.main ? `main KPI ${KPIS[l.main].name}` : null, l.add.length ? `switch on ${l.add.map((k) => KPIS[k].name).join(", ")}` : null].filter(Boolean).join(", ")}
              </li>
            ))}
            {lines.length > 10 && <li className={styles.muted}>and {lines.length - 10} more</li>}
          </ul>
        </>
      ) : (
        <Notice tone="neutral">Nothing to fill: these clients already have this type&apos;s KPIs and a main KPI on every channel.</Notice>
      )}
      <Field label="Why? (required)" hint="Saved in the change log with your name." error={tried && !reason.trim() ? "Add a reason." : undefined}>
        {(id, d) => <Textarea id={id} aria-describedby={d} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Rollout: setting up Shrishti's clients" />}
      </Field>
      {error && <Notice tone="critical" role="alert">{error}</Notice>}
    </Dialog>
  );
}

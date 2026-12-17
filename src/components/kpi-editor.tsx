"use client";
import { useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Info, LayoutGrid, Pencil, X } from "lucide-react";
import { Button, ButtonTabs, ChannelIcon, Dialog, DialogClose, Field, Input, Notice, Pill, Select, StatusDot, Textarea, useToast } from "@/components/ui";
import { CHANNEL_ICON } from "@/components/channel-icon-map";
import { CHANNEL_LABELS } from "@/lib/clients";
import type { KpiEditorClient } from "@/lib/kpi-view";
import {
  CLIENT_TYPES,
  KPI_KEYS,
  KPIS,
  OVERALL,
  TEMPLATES,
  diffSetup,
  kpiApplies,
  kpisOn,
  mainOf,
  ruleWords,
  scopeLabel,
  switchType,
  targetFromInput,
  targetToInput,
  unitHint,
  DEFAULT_RULES,
  type ClientKpiSetup,
  type ClientType,
  type KpiKey,
  type KpiScope,
} from "@/lib/kpis";
import styles from "./kpi-editor.module.css";

const keyOf = (scope: KpiScope, k: KpiKey) => `${scope}:${k}`;

function textsOf(s: ClientKpiSetup): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [scope, sc] of Object.entries(s.scopes) as [KpiScope, NonNullable<ClientKpiSetup["scopes"][KpiScope]>][])
    for (const l of sc.kpis) out[keyOf(scope, l.kpi)] = targetToInput(l.kpi, l.target);
  return out;
}

/** The draft with the typed targets read in. Unreadable targets come back in `bad`. */
function withTargets(s: ClientKpiSetup, texts: Record<string, string>) {
  const bad: string[] = [];
  const scopes: ClientKpiSetup["scopes"] = {};
  for (const [scope, sc] of Object.entries(s.scopes) as [KpiScope, NonNullable<ClientKpiSetup["scopes"][KpiScope]>][]) {
    scopes[scope] = {
      main: sc.main,
      kpis: sc.kpis.map((l) => {
        const t = targetFromInput(l.kpi, texts[keyOf(scope, l.kpi)] ?? "");
        if (t !== null && Number.isNaN(t)) bad.push(`${KPIS[l.kpi].name} on ${scopeLabel(scope)}`);
        return { kpi: l.kpi, target: t !== null && Number.isNaN(t) ? null : t };
      }),
    };
  }
  return { setup: { ...s, scopes }, bad };
}

/**
 * The KPI targets pop-up (F-18), laid out as the prototype's KPI targets panel: the client
 * type, then Overall and each channel, then that scope's KPIs with the main one marked, the
 * value now, the target (blank = compared with its 4-week average), add and remove, and the
 * reason. Opened by Set up / Edit on KPI targets and by Edit targets on the client page.
 */
export function KpiEditor({ client, open, onOpenChange, canEdit, startOn }: { client: KpiEditorClient; open: boolean; onOpenChange: (open: boolean) => void; canEdit: boolean; startOn?: KpiScope }) {
  const router = useRouter();
  const toast = useToast();
  const [draft, setDraft] = useState<ClientKpiSetup>(client.setup);
  const [texts, setTexts] = useState(() => textsOf(client.setup));
  const [scope, setScope] = useState<KpiScope>(startOn ?? OVERALL);
  const [pendingType, setPendingType] = useState<ClientType | null>(null);
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Start fresh each time it opens.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setDraft(client.setup);
      setTexts(textsOf(client.setup));
      setScope(startOn ?? OVERALL);
      setPendingType(null);
      setReason("");
      setTried(false);
      setError(null);
    }
  }

  const scopes: KpiScope[] = [OVERALL, ...client.channels];
  const read = useMemo(() => withTargets(draft, texts), [draft, texts]);
  const changes = useMemo(() => diffSetup(client.setup, read.setup).length, [client.setup, read.setup]);
  const lines = kpisOn(draft, scope);
  const main = mainOf(draft, scope);
  const addable = KPI_KEYS.filter((k) => kpiApplies(k, scope) && !lines.some((l) => l.kpi === k));
  const tpl = draft.clientType && draft.clientType !== "custom" ? TEMPLATES[draft.clientType] : null;
  const defaults = tpl ? tpl.kpis.filter((k) => kpiApplies(k, scope)) : [];
  const label = scopeLabel(scope);

  const setScopeSetup = (fn: (cur: { main: KpiKey | null; kpis: { kpi: KpiKey; target: number | null }[] }) => { main: KpiKey | null; kpis: { kpi: KpiKey; target: number | null }[] }) =>
    setDraft((d) => {
      const next = fn(d.scopes[scope] ?? { main: null, kpis: [] });
      const s = { ...d.scopes };
      if (next.kpis.length) s[scope] = { main: next.main && next.kpis.some((l) => l.kpi === next.main) ? next.main : next.kpis[0].kpi, kpis: next.kpis };
      else delete s[scope];
      return { ...d, scopes: s };
    });
  const add = (k: KpiKey) => setScopeSetup((c) => ({ main: c.main, kpis: [...c.kpis, { kpi: k, target: null }] }));
  const remove = (k: KpiKey) => setScopeSetup((c) => ({ main: c.main === k ? null : c.main, kpis: c.kpis.filter((l) => l.kpi !== k) }));
  const makeMain = (k: KpiKey) => setScopeSetup((c) => ({ ...c, main: k }));
  const useDefaults = () =>
    setScopeSetup((c) => ({
      main: tpl!.main && defaults.includes(tpl!.main) ? tpl!.main : defaults[0],
      kpis: [...c.kpis, ...defaults.filter((k) => !c.kpis.some((l) => l.kpi === k)).map((k) => ({ kpi: k, target: null }))],
    }));
  const applyType = () => {
    if (!pendingType) return;
    const next = switchType(read.setup, pendingType, client.channels);
    setDraft(next);
    setTexts(textsOf(next));
    setPendingType(null);
  };

  const save = async () => {
    setTried(true);
    setError(null);
    if (read.bad.length) return setError(`Enter a number above 0 for ${read.bad.join(", ")}, or leave it blank to compare with its 4-week average.`);
    if (!changes) return setError("Nothing has changed yet.");
    if (!reason.trim()) return;
    setBusy(true);
    const res = await fetch("/api/kpis/save", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ clientId: client.id, clientType: read.setup.clientType, scopes: read.setup.scopes, reason }),
    });
    setBusy(false);
    if (!res.ok) return setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "That didn't save. Try again.");
    onOpenChange(false);
    toast(`KPI targets saved for ${client.name}`);
    router.refresh();
  };

  const tabLabel = (s: KpiScope): ReactNode => {
    const needsMain = s !== OVERALL && !mainOf(draft, s);
    return (
      <span className={styles.tab}>
        {s === OVERALL ? <><LayoutGrid size={14} aria-hidden="true" />Overall</> : <><ChannelIcon channel={CHANNEL_ICON[s]} size={18} /><span className={styles.tabName}>{CHANNEL_LABELS[s]}</span></>}
        {needsMain && <span title="Needs a main KPI" aria-label="needs a main KPI"><StatusDot status="over" /></span>}
      </span>
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={`KPI targets: ${client.name}`}
      description="Pick each channel's main KPI and set its targets. A blank target means the KPI is compared with its own last 4 weeks."
      footerStart={<span className={styles.sum}>{!canEdit ? "Read-only" : changes ? `${changes} change${changes === 1 ? "" : "s"}` : "No changes yet"}</span>}
      footer={
        <>
          <DialogClose asChild>
            <Button variant="ghost">{canEdit ? "Cancel" : "Close"}</Button>
          </DialogClose>
          {canEdit && (
            <Button variant="primary" loading={busy} onClick={() => void save()}>
              Save
            </Button>
          )}
        </>
      }
    >
      <div className={styles.body}>
        <div className={styles.typeRow}>
          <Field label="Client type" hint={draft.clientType && draft.clientType !== "custom" ? `${TEMPLATES[draft.clientType].name} clients start with ${TEMPLATES[draft.clientType].kpis.map((k) => KPIS[k].name).join(", ")}.` : undefined}>
            {(id, d) => (
              <Select id={id} aria-describedby={d} value={pendingType ?? draft.clientType ?? ""} disabled={!canEdit} onChange={(e) => setPendingType(e.target.value && e.target.value !== draft.clientType ? (e.target.value as ClientType) : null)}>
                <option value="">Choose a client type</option>
                {CLIENT_TYPES.map((t) => <option key={t} value={t}>{TEMPLATES[t].name}</option>)}
              </Select>
            )}
          </Field>
        </div>
        {pendingType && (
          <Notice tone="info">
            {pendingType === "custom" ? (
              <>Marks {client.name} as Custom. Its KPIs stay as they are.</>
            ) : (
              <>
                Switches every channel to the <strong>{TEMPLATES[pendingType].name}</strong> KPIs{TEMPLATES[pendingType].main ? ` (${KPIS[TEMPLATES[pendingType].main!].name} main)` : ""}. Targets for KPIs that stay are kept.
              </>
            )}
            <span className={styles.confirm}>
              <Button size="sm" variant="primary" onClick={applyType}>Apply</Button>
              <Button size="sm" variant="ghost" onClick={() => setPendingType(null)}>Cancel</Button>
            </span>
          </Notice>
        )}

        <ButtonTabs label="KPI scope" items={scopes.map((s) => ({ label: tabLabel(s), current: s === scope, onSelect: () => setScope(s) }))} />

        <section className={styles.pane} aria-label={`${label} KPIs`}>
          <h3 className={styles.title}>{scope === OVERALL ? "KPIs for the whole client" : `${label} KPIs`}</h3>
          {lines.length ? (
            <ul className={styles.list} aria-label={`${label} KPIs`}>
              <li className={styles.headRow} aria-hidden="true">
                <span>KPI</span>
                <span>Last 7 days</span>
                <span>Target</span>
                <span />
              </li>
              {lines.map((l) => {
                const u = unitHint(l.kpi);
                const off = (client.alerting[scope] ?? []).includes(l.kpi);
                return (
                  <li key={l.kpi} className={styles.row}>
                    <span className={styles.name}>
                      <span className={styles.nameLine}>
                        <strong>{KPIS[l.kpi].name}</strong>
                        {main === l.kpi ? <span className={styles.main}>Main</span> : canEdit ? <button type="button" className={styles.make} onClick={() => makeMain(l.kpi)}>Make main</button> : null}
                      </span>
                      <span className={styles.muted}>{KPIS[l.kpi].worse === "higher" ? "Lower is better" : "Higher is better"}</span>
                    </span>
                    <span className={styles.now}>
                      <strong>{client.now[scope]?.[l.kpi] ?? "—"}</strong>
                      {off && <Pill status="critical">Off target</Pill>}
                    </span>
                    <span className={styles.input}>
                      {u === "$" && <span className={styles.unit}>$</span>}
                      <Input
                        size="sm"
                        inputMode="decimal"
                        placeholder="No target"
                        aria-label={`${label} ${KPIS[l.kpi].name} target`}
                        disabled={!canEdit}
                        value={texts[keyOf(scope, l.kpi)] ?? ""}
                        onChange={(e) => setTexts((t) => ({ ...t, [keyOf(scope, l.kpi)]: e.target.value }))}
                      />
                      {u && u !== "$" && <span className={styles.unit}>{u}</span>}
                    </span>
                    {canEdit && (
                      <Button variant="ghost" size="sm" aria-label={`Stop watching ${KPIS[l.kpi].name}${scope === OVERALL ? "" : ` on ${label}`}`} title={`Stop watching ${KPIS[l.kpi].name}${scope === OVERALL ? " for the whole client" : ` on ${label} only`}`} icon={<X size={16} />} onClick={() => remove(l.kpi)} />
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className={styles.empty}>
              <p>{scope === OVERALL ? "No KPIs yet." : `${label} has no KPIs yet, so it has no main KPI.`}</p>
              {canEdit && tpl && defaults.length > 0 && (
                <>
                  <Button variant="primary" size="sm" onClick={useDefaults}>Use {tpl.name} defaults{scope === OVERALL ? "" : ` for ${label}`}</Button>
                  <span className={styles.muted}>
                    {KPIS[tpl.main && defaults.includes(tpl.main) ? tpl.main : defaults[0]].name} as main, plus {defaults.filter((k) => k !== (tpl.main && defaults.includes(tpl.main) ? tpl.main : defaults[0])).map((k) => KPIS[k].name).join(", ") || "nothing else"}
                  </span>
                </>
              )}
            </div>
          )}
          {canEdit && addable.length > 0 && (
            <Select size="sm" aria-label="Add KPI" value="" className={styles.add} onChange={(e) => e.target.value && add(e.target.value as KpiKey)}>
              <option value="">+ Add KPI</option>
              {addable.map((k) => <option key={k} value={k}>{KPIS[k].name}</option>)}
            </Select>
          )}
          <p className={styles.rule}>
            <Info size={16} aria-hidden="true" />
            <span>{scope === OVERALL ? ruleWords(DEFAULT_RULES, true) : client.rule}</span>
          </p>
        </section>

        {canEdit && (
          <Field label="Why? (required)" hint="Saved in the change log with your name." error={tried && !reason.trim() ? "Add a reason." : undefined}>
            {(id, d) => <Textarea id={id} aria-describedby={d} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Agreed CPA target with the client in the QBR" />}
          </Field>
        )}
        {error && <Notice tone="critical" role="alert">{error}</Notice>}
      </div>
    </Dialog>
  );
}

/** "Edit targets" on the client page: the button and its pop-up. */
export function KpiEditButton({ client, canEdit, label, primary, startOn }: { client: KpiEditorClient; canEdit: boolean; label?: string; primary?: boolean; startOn?: KpiScope }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant={primary ? "primary" : "secondary"} icon={<Pencil size={14} />} onClick={() => setOpen(true)}>
        {canEdit ? (label ?? "Edit targets") : "View targets"}
      </Button>
      <KpiEditor client={client} open={open} onOpenChange={setOpen} canEdit={canEdit} startOn={startOn} />
    </>
  );
}

"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MoreHorizontal, Plus, RefreshCw, RotateCcw, Trash2 } from "lucide-react";
import {
  Button, Card, Dialog, DialogClose, Field, Input, Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger, Notice, Select, SubText, Table, tableStyles, useToast,
} from "@/components/ui";
import styles from "./test-portal.module.css";

export type PortalDeal = { id: string; name: string; channel: string; budget: string | null; status: string; am: string; inPipeline: boolean; gone: string | null; rejectWrites?: boolean };
export type PortalCompany = { id: string; name: string; status: string; totalBudget: string | null; gone: string | null; inApp: string | null; deals: PortalDeal[]; rejectWrites?: boolean };

/**
 * Ticket #13: change a deal's budget in HubSpot, or hold it as a big change (ticket #14's rule).
 * Ticket #15: change a company's Client Total Budget, or make HubSpot drift from the app (no
 * webhook, the app keeps its value) so the nightly reconcile has something to find.
 */
type BudgetMode = "change" | "hold" | "drift";
type BudgetFor = { kind: "deal" | "company"; id: string; name: string; current: string | null; mode: BudgetMode };
const BUDGET_TITLE: Record<BudgetMode, string> = { change: "Change the budget on ", hold: "Hold a big change on ", drift: "Make HubSpot drift on " };
const dollars = (n: number) => "$" + n.toLocaleString("en-AU");

const STATUSES = [["active", "Active"], ["paused", "Paused"], ["ended", "Ended"]] as const;
const CHANNEL_CHOICES = ["Google Ads", "Meta", "Microsoft Ads", "LinkedIn Ads", "TikTok Ads", "Pinterest Ads", "Reddit Ads", "ChatGPT Ads", "Other", ""];
const AUSSIE = "5eed0000-0000-4000-8000-000000000001";
const money = (v: string | null) => (v === null || v === "" ? "—" : `$${Number(v).toLocaleString("en-AU")}`);

type Body = Record<string, unknown>;

export function TestPortal({ companies, missingSeed, ams }: { companies: PortalCompany[]; missingSeed: { id: string; name: string }[]; ams: string[] }) {
  const router = useRouter();
  const toast = useToast();
  const [webhook, setWebhook] = useState<"send" | "drop">("send");
  const [busy, setBusy] = useState<string | null>(null);
  const [amFor, setAmFor] = useState<PortalCompany | null>(null);
  const [am, setAm] = useState("");
  const [budgetFor, setBudgetFor] = useState<BudgetFor | null>(null);
  const [amount, setAmount] = useState("");

  const send = async (key: string, body: Body, done: string, url = "/api/test-mode/hubspot") => {
    setBusy(key);
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    setBusy(null);
    const out = (await res.json().catch(() => ({}))) as { error?: string; webhook?: string; run?: { result?: string; recordCount?: number } };
    if (!res.ok) toast(out.error ?? "That didn't work. Try again.", "critical");
    else if (out.webhook === "dropped") toast(`${done} in HubSpot. Webhook dropped: the app hears at the next 15-minute check.`, "info");
    else if (out.webhook === "sent") toast(out.run?.result === "succeeded" ? `${done}. The app updated (${out.run.recordCount ?? 0} change${out.run.recordCount === 1 ? "" : "s"}).` : `${done}, but the app's update failed. See System health.`, out.run?.result === "succeeded" ? "success" : "critical");
    else toast(done);
    router.refresh();
  };
  const act = (key: string, body: Body, done: string) => void send(key, { ...body, webhook }, done);

  return (
    <div className={styles.stack}>
      <Card title="How changes reach the app" description="HubSpot calls the app's webhook within seconds of a change. Drop it to see the 15-minute check catch the change instead. The HubSpot reconcile (every night at 2:00 am, after every budget save, or on Force reconcile) compares every budget and status with HubSpot and changes nothing.">
        <div className={styles.row}>
          <Field label="When you change something here">
            {(id) => (
              <Select id={id} value={webhook} onChange={(e) => setWebhook(e.target.value as "send" | "drop")}>
                <option value="send">Send the webhook (normal)</option>
                <option value="drop">Drop the webhook (as if it never arrived)</option>
              </Select>
            )}
          </Field>
          <Button icon={<RefreshCw size={14} />} loading={busy === "check"} disabled={busy !== null} onClick={() => void send("check", {}, "15-minute check ran", "/api/hubspot/check")}>
            Run the 15-minute check now
          </Button>
          <Button icon={<RefreshCw size={14} />} loading={busy === "reconcile"} disabled={busy !== null} onClick={() => void send("reconcile", {}, "Reconcile finished", "/api/hubspot/reconcile")}>
            Force reconcile
          </Button>
        </div>
        {webhook === "drop" && <Notice tone="info">Webhooks are being dropped. Changes stay in this portal until you run the 15-minute check (on production it also runs on its own every 15 minutes).</Notice>}
      </Card>

      <Card title="Add a client in HubSpot" description="A client is a company with at least one Closed won or Paused deal in the Performance Pipeline. Choose Ended to add one as a lost client, which the app should leave out.">
        <div className={styles.row}>
          {missingSeed.map((s) => (
            <Button key={s.id} variant="primary" icon={<Plus size={14} />} loading={busy === `seed-${s.id}`} disabled={busy !== null} onClick={() => act(`seed-${s.id}`, { action: "add_seed_company", clientId: s.id }, `${s.name} created`)}>
              Create {s.name} in HubSpot
            </Button>
          ))}
          <NewCompany ams={ams} disabled={busy !== null} onCreate={(b) => act("create", b, `${String(b.name)} created`)} />
          {!missingSeed.some((s) => s.id === AUSSIE) && (
            <Button variant="ghost" icon={<RotateCcw size={14} />} loading={busy === "reset"} disabled={busy !== null} onClick={() => void send("reset", { action: "reset_without", clientIds: [AUSSIE] }, "Seed reset without Aussie Buckets")}>
              Reset the seed without Aussie Buckets
            </Button>
          )}
        </div>
      </Card>

      <Card title="Companies and Performance Pipeline deals" padded={false}>
        <Table>
          <thead>
            <tr><th>Company or deal</th><th>Performance Channel</th><th>Status (deal stage)</th><th>Account Manager</th><th className={tableStyles.num}>Budget</th><th><span className="sr-only">Actions</span></th></tr>
          </thead>
          <tbody>
            {companies.map((c) => (
              <CompanyRows
                key={c.id}
                c={c}
                busy={busy}
                act={act}
                send={(k, b, done) => void send(k, b, done)}
                onAm={(co) => { setAmFor(co); setAm(co.deals.find((d) => !d.gone)?.am ?? ""); }}
                onBudget={(b) => { setBudgetFor(b); setAmount(b.mode === "hold" ? String(Math.round(Number(b.current ?? 0) * 1.75)) : (b.current ? String(Number(b.current)) : "")); }}
              />
            ))}
          </tbody>
        </Table>
      </Card>

      <Dialog
        open={budgetFor !== null}
        onOpenChange={(o) => !o && setBudgetFor(null)}
        title={budgetFor ? BUDGET_TITLE[budgetFor.mode] + budgetFor.name : ""}
        description={
          budgetFor?.mode === "hold"
            ? "Changes the Client Channel Budget in HubSpot and holds it as a big change, the way ticket #14's rule will: pacing stays on the old budget and the channel can't be edited in the app until it's decided."
            : budgetFor?.mode === "drift"
              ? "Changes the value here without telling the app: no webhook, and the app keeps its own value (as it does after a save with write-back off). Only the reconcile finds it (nightly, or Force reconcile)."
              : `Changes the ${budgetFor?.kind === "company" ? "Client Total Budget" : "Client Channel Budget"} here, as someone would in HubSpot. The webhook follows the choice at the top of the page.`
        }
        footer={
          <>
            <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
            <Button
              variant="primary"
              disabled={!amount || busy !== null}
              onClick={() => {
                const b = budgetFor!;
                const key = (b.kind === "deal" ? "deal-" : "co-") + b.id;
                setBudgetFor(null);
                if (b.mode === "hold") void send(key, { action: "hold_big_change", dealId: b.id, budget: Number(amount) }, b.name + ": " + dollars(Number(amount)) + " held as a big change");
                else if (b.mode === "drift") void send(key, { action: "make_drift", objectType: b.kind, id: b.id, budget: Number(amount) }, b.name + ": HubSpot now says " + dollars(Number(amount)) + ", the app wasn't told");
                else if (b.kind === "company") act(key, { action: "update_company", companyId: b.id, totalBudget: Number(amount) }, b.name + ": Client Total Budget set to " + dollars(Number(amount)));
                else act(key, { action: "update_deal", dealId: b.id, budget: Number(amount) }, b.name + ": budget set to " + dollars(Number(amount)));
              }}
            >
              {budgetFor?.mode === "hold" ? "Hold change" : budgetFor?.mode === "drift" ? "Make it drift" : "Change budget"}
            </Button>
          </>
        }
      >
        <Field label={budgetFor?.kind === "company" ? "Client Total Budget a month" : "Client Channel Budget a month"}>
          {(id) => <Input id={id} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} />}
        </Field>
      </Dialog>

      <Dialog
        open={amFor !== null}
        onOpenChange={(o) => !o && setAmFor(null)}
        title={`Change the AM for ${amFor?.name ?? ""}`}
        description="Sets the Account Manager on every one of the company's deals, as you'd do in HubSpot for a handover."
        footer={
          <>
            <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
            <Button variant="primary" disabled={!am || busy !== null} onClick={() => { const co = amFor!; setAmFor(null); act(`am-${co.id}`, { action: "set_account_manager", companyId: co.id, accountManager: am }, `${co.name}: AM set to ${am}`); }}>
              Change AM
            </Button>
          </>
        }
      >
        <Field label="Account Manager">
          {(id) => (
            <Select id={id} value={am} onChange={(e) => setAm(e.target.value)}>
              {ams.map((a) => <option key={a} value={a}>{a}</option>)}
            </Select>
          )}
        </Field>
      </Dialog>
    </div>
  );
}

function CompanyRows({ c, busy, act, send, onAm, onBudget }: { c: PortalCompany; busy: string | null; act: (k: string, b: Body, done: string) => void; send: (k: string, b: Body, done: string) => void; onAm: (c: PortalCompany) => void; onBudget: (b: BudgetFor) => void }) {
  const live = !c.gone;
  return (
    <>
      <tr className={styles.company}>
        <td>
          <strong>{c.name}</strong>
          <SubText>
            Company #{c.id}
            {c.gone ? ` · ${c.gone}` : c.inApp ? <> · <Link href={`/clients/${c.inApp}`}>open in the app</Link></> : " · not a client in the app"}
          </SubText>
        </td>
        <td />
        <td>{c.status || "—"}</td>
        <td />
        <td className={tableStyles.num}>{money(c.totalBudget)}<SubText>Client Total Budget{c.rejectWrites ? " · refuses app writes" : ""}</SubText></td>
        <td className={tableStyles.actions}>
          {live && (
            <Menu>
              <MenuTrigger asChild>
                <Button variant="ghost" size="sm" aria-label={`Change ${c.name}`} loading={busy?.endsWith(c.id)} disabled={busy !== null}><MoreHorizontal size={16} /></Button>
              </MenuTrigger>
              <MenuContent>
                <MenuLabel>Move every deal to</MenuLabel>
                {STATUSES.map(([v, l]) => (
                  <MenuItem key={v} checked={c.status === l} onSelect={() => act(`co-${c.id}`, { action: "update_company", companyId: c.id, ppcStatus: v }, `${c.name} set to ${l}`)}>{l}</MenuItem>
                ))}
                <MenuSeparator />
                <MenuItem onSelect={() => onAm(c)}>Change the AM…</MenuItem>
                <MenuItem onSelect={() => onBudget({ kind: "company", id: c.id, name: c.name, current: c.totalBudget, mode: "change" })}>Change the Client Total Budget…</MenuItem>
                <MenuItem onSelect={() => onBudget({ kind: "company", id: c.id, name: c.name, current: c.totalBudget, mode: "drift" })}>Make HubSpot drift from the app…</MenuItem>
                <MenuItem checked={c.rejectWrites} onSelect={() => send("co-" + c.id, { action: "reject_writes", objectType: "company", id: c.id, reject: !c.rejectWrites }, c.rejectWrites ? c.name + " accepts the app's writes again" : c.name + " now refuses the app's writes")}>Refuse the app&apos;s writes</MenuItem>
                <MenuItem danger icon={<Trash2 size={14} />} onSelect={() => act(`co-${c.id}`, { action: "delete_company", companyId: c.id }, `${c.name} deleted`)}>Delete company</MenuItem>
              </MenuContent>
            </Menu>
          )}
        </td>
      </tr>
      {c.deals.map((d) => (
        <tr key={d.id} className={d.gone || !d.inPipeline ? styles.muted : undefined}>
          <td className={styles.deal}>
            {d.name}
            <SubText>Deal #{d.id}{d.gone ? ` · ${d.gone}` : d.inPipeline ? "" : " · not in the Performance Pipeline"}</SubText>
          </td>
          <td>{d.channel || <SubText>Empty</SubText>}</td>
          <td>{d.status || "—"}</td>
          <td>{d.am || "—"}</td>
          <td className={tableStyles.num}>{money(d.budget)}{d.rejectWrites && <SubText>Refuses app writes</SubText>}</td>
          <td className={tableStyles.actions}>
            {live && !d.gone && (
              <Menu>
                <MenuTrigger asChild>
                  <Button variant="ghost" size="sm" aria-label={`Change ${d.name}`} loading={busy === `deal-${d.id}`} disabled={busy !== null}><MoreHorizontal size={16} /></Button>
                </MenuTrigger>
                <MenuContent>
                  <MenuLabel>Move the deal to</MenuLabel>
                  {STATUSES.map(([v, l]) => (
                    <MenuItem key={v} checked={d.status === l} onSelect={() => act(`deal-${d.id}`, { action: "update_deal", dealId: d.id, ppcStatus: v }, `${d.name} set to ${l}`)}>{l}</MenuItem>
                  ))}
                  <MenuSeparator />
                  <MenuItem onSelect={() => onBudget({ kind: "deal", id: d.id, name: d.name, current: d.budget, mode: "change" })}>Change the budget…</MenuItem>
                  <MenuItem onSelect={() => onBudget({ kind: "deal", id: d.id, name: d.name, current: d.budget, mode: "hold" })}>Hold a big change…</MenuItem>
                  <MenuItem onSelect={() => onBudget({ kind: "deal", id: d.id, name: d.name, current: d.budget, mode: "drift" })}>Make HubSpot drift from the app…</MenuItem>
                  <MenuItem checked={d.rejectWrites} onSelect={() => send("deal-" + d.id, { action: "reject_writes", objectType: "deal", id: d.id, reject: !d.rejectWrites }, d.rejectWrites ? d.name + " accepts the app's writes again" : d.name + " now refuses the app's writes")}>Refuse the app&apos;s writes</MenuItem>
                  <MenuSeparator />
                  {d.inPipeline ? (
                    <MenuItem onSelect={() => act(`deal-${d.id}`, { action: "update_deal", dealId: d.id, pipeline: "seo" }, `${d.name} moved out of the Performance Pipeline`)}>Move out of the Performance Pipeline</MenuItem>
                  ) : (
                    <MenuItem onSelect={() => act(`deal-${d.id}`, { action: "update_deal", dealId: d.id, pipeline: "performance" }, `${d.name} moved back`)}>Move back to the Performance Pipeline</MenuItem>
                  )}
                  <MenuItem danger icon={<Trash2 size={14} />} onSelect={() => act(`deal-${d.id}`, { action: "delete_deal", dealId: d.id }, `${d.name} deleted`)}>Delete deal</MenuItem>
                </MenuContent>
              </Menu>
            )}
          </td>
        </tr>
      ))}
    </>
  );
}

type DealIn = { channel: string; budget: string; status: string; am: string };

function NewCompany({ ams, disabled, onCreate }: { ams: string[]; disabled: boolean; onCreate: (b: Body) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [total, setTotal] = useState("");
  const blank = (): DealIn => ({ channel: "Google Ads", budget: "", status: "active", am: ams[0] ?? "" });
  const [deals, setDeals] = useState<DealIn[]>([blank()]);
  const set = (i: number, k: keyof DealIn, v: string) => setDeals((ds) => ds.map((d, j) => (j === i ? { ...d, [k]: v } : d)));
  const create = () => {
    setOpen(false);
    onCreate({
      action: "create_company",
      name,
      totalBudget: total ? Number(total) : null,
      ppcStatus: "active",
      deals: deals.map((d) => ({ channel: d.channel, budget: d.budget ? Number(d.budget) : null, ppcStatus: d.status, accountManager: d.am })),
    });
    setName("");
    setTotal("");
    setDeals([blank()]);
  };
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      trigger={<Button icon={<Plus size={14} />} disabled={disabled}>Add a company</Button>}
      title="Add a company in HubSpot"
      description="With one deal per channel in the Performance Pipeline. Leave a channel empty or pick Other to see how the app flags it."
      footer={
        <>
          <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
          <Button variant="primary" disabled={!name.trim() || deals.length === 0} onClick={create}>Create in HubSpot</Button>
        </>
      }
    >
      <Field label="Company name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} placeholder="Example Co." />}</Field>
      <Field label="Client Total Budget a month">{(id) => <Input id={id} inputMode="numeric" value={total} onChange={(e) => setTotal(e.target.value.replace(/[^\d.]/g, ""))} placeholder="5000" />}</Field>
      {deals.map((d, i) => (
        <div key={i} className={styles.dealForm}>
          <Field label={`Deal ${i + 1}: Performance Channel`}>
            {(id) => (
              <Select id={id} value={d.channel} onChange={(e) => set(i, "channel", e.target.value)}>
                {CHANNEL_CHOICES.map((c) => <option key={c} value={c}>{c || "(empty)"}</option>)}
              </Select>
            )}
          </Field>
          <Field label="Budget a month">{(id) => <Input id={id} inputMode="numeric" value={d.budget} onChange={(e) => set(i, "budget", e.target.value.replace(/[^\d.]/g, ""))} />}</Field>
          <Field label="Account Manager">
            {(id) => (
              <Select id={id} value={d.am} onChange={(e) => set(i, "am", e.target.value)}>
                {ams.map((a) => <option key={a} value={a}>{a}</option>)}
              </Select>
            )}
          </Field>
        </div>
      ))}
      <div className={styles.row}>
        <Button size="sm" variant="ghost" icon={<Plus size={14} />} onClick={() => setDeals((ds) => [...ds, blank()])}>Add a deal</Button>
        {deals.length > 1 && <Button size="sm" variant="ghost" onClick={() => setDeals((ds) => ds.slice(0, -1))}>Remove the last deal</Button>}
      </div>
    </Dialog>
  );
}

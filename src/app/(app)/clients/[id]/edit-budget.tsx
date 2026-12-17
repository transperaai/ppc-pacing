"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Check, CircleAlert, Pencil, Plus, X } from "lucide-react";
import { Button, Checkbox, ChannelIcon, Dialog, DialogClose, Field, MoneyInput, Notice, Pill, Segmented, Select, Textarea, useToast, type Channel } from "@/components/ui";
import { cents, mergeLine, money, parseAmount, planEdit, sameMoney, shareTotal, splitDays, splitLine, type EditContext, type EditLine } from "@/lib/budget-edit";
import styles from "./edit-budget.module.css";

export type EditBudgetDeal = { id: string; label: string; channel: Channel; held: { oldValue: number | null; newValue: number | null } | null };

export type EditBudgetProps = {
  clientId: string;
  clientName: string;
  monthLabel: string;
  ctx: EditContext;
  deals: EditBudgetDeal[];
  writeBackOff: boolean;
  /** Where the button sits: the page header (primary) or the Budget split card. */
  place: "header" | "split";
};

const fmt = (n: number) => Math.round(n).toLocaleString("en-AU");
const typed = (n: number) => (Number.isInteger(cents(n)) ? fmt(n) : n.toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const dayNum = (d: string) => Number(d.slice(8));
const monthShort = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { month: "short", timeZone: "UTC" });
const dayLong = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const range = (l: { start: string; end: string }) => `${dayNum(l.start)}–${dayNum(l.end)} ${monthShort(l.end)}`;

/**
 * Edit budget (F-06, F-10), laid out as the prototype's pop-up: "What's changing?" (whole
 * client or one channel), the amounts, Starts, Why, the client-approved tick when it's
 * needed, then a summary and Save. Every save needs a reason and the new amount typed
 * again (paste blocked). The server checks it all again before anything is saved.
 */
export function EditBudget(p: EditBudgetProps) {
  const router = useRouter();
  const toast = useToast();
  const { ctx } = p;
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"client" | "channel">("client");
  const [one, setOne] = useState(ctx.deals[0]?.id ?? "");
  const [totalText, setTotalText] = useState(fmt(ctx.total ?? 0));
  const [chText, setChText] = useState<Record<string, string>>({});
  const [touchedCh, setTouchedCh] = useState(false);
  const [lines, setLines] = useState<Record<string, EditLine[]>>({});
  const [lineText, setLineText] = useState<Record<string, string[]>>({});
  const [splitOpen, setSplitOpen] = useState(false);
  const [splitDay, setSplitDay] = useState("");
  const [starts, setStarts] = useState<"today" | "custom">("today");
  const [startDay, setStartDay] = useState(ctx.today);
  const [reason, setReason] = useState("");
  const [retype, setRetype] = useState("");
  const [approved, setApproved] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [problem, setProblem] = useState<ReactNode>(null);
  const [busy, setBusy] = useState(false);
  const [pasteBlocked, setPasteBlocked] = useState(false);
  const firstField = useRef<HTMLInputElement>(null);

  const reset = (m: "client" | "channel" = mode, deal = one) => {
    setMode(m);
    setOne(deal);
    setTotalText(fmt(ctx.total ?? 0));
    setChText(Object.fromEntries(ctx.deals.map((d) => [d.id, fmt(d.budget ?? 0)])));
    setTouchedCh(false);
    setLines(Object.fromEntries(ctx.deals.map((d) => [d.id, d.lines])));
    setLineText(Object.fromEntries(ctx.deals.map((d) => [d.id, d.lines.map((l) => typed(l.amount))])));
    setSplitOpen(false);
    setRetype("");
    setApproved(false);
    setTouched({});
    setProblem(null);
    setPasteBlocked(false);
  };

  const heldHere = mode === "channel" ? p.deals.filter((d) => d.id === one && d.held) : p.deals.filter((d) => d.held);
  const plan = useMemo(
    () =>
      planEdit(ctx, {
        mode,
        total: parseAmount(totalText),
        channels: Object.fromEntries(ctx.deals.map((d) => [d.id, parseAmount(chText[d.id] ?? "")])),
        dealId: one,
        lines: (lines[one] ?? []).map((l, i) => ({ ...l, amount: parseAmount(lineText[one]?.[i] ?? "") ?? NaN })),
        startsOn: starts === "today" ? ctx.today : startDay,
        reason,
        retype,
        clientApproved: approved,
      }),
    [ctx, mode, totalText, chText, one, lines, lineText, starts, startDay, reason, retype, approved],
  );
  const err = (k: string, force = false) => ((touched[k] || force) && plan.errors[k] ? plan.errors[k] : undefined);
  const blocked = heldHere.length > 0;
  const canSave = !blocked && !Object.keys(plan.errors).length;

  const onTotal = (v: string) => {
    setTotalText(v);
    const n = parseAmount(v);
    if (!touchedCh && n !== null) {
      const shared = shareTotal(n, ctx.deals.map((d) => ({ id: d.id, amount: d.budget ?? 0 })));
      setChText(Object.fromEntries(Object.entries(shared).map(([k, x]) => [k, fmt(x)])));
    }
  };

  const setLine = (i: number, v: string) => setLineText((t) => ({ ...t, [one]: (t[one] ?? []).map((x, k) => (k === i ? v : x)) }));
  const currentLines = (): EditLine[] => (lines[one] ?? []).map((l, i) => ({ ...l, amount: parseAmount(lineText[one]?.[i] ?? "") ?? l.amount }));
  const applyLines = (next: EditLine[]) => {
    setLines((x) => ({ ...x, [one]: next }));
    setLineText((x) => ({ ...x, [one]: next.map((l) => typed(l.amount)) }));
  };

  const deal = ctx.deals.find((d) => d.id === one);
  const shownLines = lines[one] ?? [];
  const daysToSplit = splitDays(shownLines, ctx.today, ctx.monthEnd);
  const newTotal = plan.totalAfter;
  const channelAfter = cents((lineText[one] ?? []).reduce((s, x) => s + (parseAmount(x) ?? 0), 0));

  const summary = (() => {
    if (blocked) return "A HubSpot change is waiting";
    if (!plan.changes.length && plan.errors.none) return "No changes yet";
    const when = plan.startsOn === ctx.today ? "from today" : `from ${dayLong(plan.startsOn)}`;
    if (mode === "channel" && deal) {
      const c = plan.changes.find((x) => x.dealId === deal.id);
      if (!c) return `${deal.label}: dated lines changed`;
      return `${deal.label} ${c.after > (c.before ?? 0) ? "up" : "down"} ${money(Math.abs(c.after - (c.before ?? 0)))} for ${p.monthLabel}`;
    }
    const t = plan.changes.find((x) => x.dealId === null);
    if (t) return `Monthly budget ${t.after > (t.before ?? 0) ? "up" : "down"} ${money(Math.abs(t.after - (t.before ?? 0)))} ${when}`;
    const moved = plan.changes.length;
    return `${moved} channel${moved === 1 ? "" : "s"} changed ${when}`;
  })();
  const firstError = Object.entries(plan.errors).find(([k]) => k !== "none")?.[1];

  const save = async () => {
    setTouched({ total: true, retype: true, reason: true, approved: true, left: true, startsOn: true, ...Object.fromEntries(Object.keys(plan.errors).map((k) => [k, true])) });
    if (!canSave) return;
    setBusy(true);
    setProblem(null);
    const body = {
      clientId: p.clientId,
      mode,
      ...(mode === "client"
        ? { total: parseAmount(totalText), channels: ctx.deals.map((d) => ({ dealId: d.id, amount: parseAmount(chText[d.id] ?? "") })), startsOn: plan.startsOn }
        : { dealId: one, lines: currentLines() }),
      reason,
      retype,
      clientApproved: approved,
      base: { total: ctx.total, deals: ctx.deals.map((d) => ({ dealId: d.id, budget: d.budget })) },
    };
    const res = await fetch("/api/budget/edit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const out = (await res.json().catch(() => ({}))) as { status?: string; message?: string; error?: string; held?: boolean };
    setBusy(false);
    if (!res.ok) {
      setProblem(
        out.held ? (
          <>{out.error} <Link href="/budget-changes">Open Budget changes</Link></>
        ) : (
          out.error ?? "That didn't save. Try again."
        ),
      );
      return;
    }
    setOpen(false);
    toast(out.message ?? "Saved", out.status === "failed" ? "critical" : out.status === "scheduled" ? "info" : "success");
    router.refresh();
  };

  const trigger =
    p.place === "header" ? (
      <Button variant="primary" icon={<Pencil size={16} />}>Edit budget</Button>
    ) : (
      <Button size="sm" icon={<Pencil size={14} />}>Edit budget</Button>
    );

  const retypeBox = (
    <div className={styles.retype}>
      <label htmlFor="eb-retype" className={styles.retypeLabel}>
        {plan.big ? "Big change. " : ""}Type <strong className={styles.num}>{typed(plan.retypeAmount)}</strong> to confirm
      </label>
      <MoneyInput
        id="eb-retype"
        className={styles.wide}
        noPaste
        value={retype}
        invalid={!!err("retype")}
        aria-describedby="eb-retype-note"
        onPaste={() => setPasteBlocked(true)}
        onChange={(e) => {
          setRetype(e.target.value);
          setPasteBlocked(false);
        }}
        onBlur={() => setTouched((t) => ({ ...t, retype: true }))}
      />
      <span id="eb-retype-note" className={styles.retypeNote} role={pasteBlocked || err("retype") ? "alert" : undefined}>
        {pasteBlocked ? "Pasting is turned off here. Type the amount." : (err("retype") ?? "")}
      </span>
    </div>
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) reset("client", ctx.deals[0]?.id ?? "");
        setOpen(o);
      }}
      trigger={trigger}
      size="lg"
      eyebrow={`Edit budget · ${p.clientName}`}
      title={`${p.monthLabel} budget`}
      footerStart={blocked ? summary : canSave ? summary : (firstError && Object.keys(touched).length ? firstError : summary)}
      footer={
        <>
          <DialogClose asChild>
            <Button variant="ghost">Cancel</Button>
          </DialogClose>
          <Button variant="primary" loading={busy} disabled={!canSave || busy} title={canSave ? undefined : (firstError ?? "Fill in the details to save")} onClick={() => void save()}>
            {p.writeBackOff ? "Save" : "Save and sync"}
          </Button>
        </>
      }
    >
      <div className={styles.form}>
        <div className={styles.top}>
          <div className={styles.field}>
            <span className={styles.label} id="eb-mode">What&apos;s changing?</span>
            <div className={styles.fit}>
              <Segmented
                label="What's changing"
                items={[
                  { label: "Whole client budget", current: mode === "client", onSelect: () => reset("client") },
                  { label: "One channel", current: mode === "channel", onSelect: () => reset("channel") },
                ]}
              />
            </div>
          </div>
          {mode === "channel" && (
            <div className={styles.field}>
              <span className={styles.label}>Channel</span>
              <div className={styles.fit}>
                <Segmented
                  label="Channel"
                  items={p.deals.map((d) => ({
                    label: <span className={styles.chTab}><ChannelIcon channel={d.channel} size={16} />{d.label}</span>,
                    current: one === d.id,
                    onSelect: () => reset("channel", d.id),
                  }))}
                />
              </div>
            </div>
          )}
        </div>

        {heldHere.map((d) => (
          <Notice key={d.id} tone="critical" role="alert">
            <strong>{d.label} has a big HubSpot change waiting</strong> ({money(d.held!.oldValue ?? 0)} → {money(d.held!.newValue ?? 0)}). Confirm it or keep {money(d.held!.oldValue ?? 0)} first, then edit the budget here.{" "}
            <Link href="/budget-changes">Open Budget changes</Link>
          </Notice>
        ))}

        <div className={styles.columns}>
        <div className={styles.change}>
        {mode === "client" ? (
          <>
            <section className={styles.section}>
              <div className={styles.row}>
                <label htmlFor="eb-total" className={styles.rowLabel}>
                  <span className={styles.rowName}>Monthly budget</span>
                  {!sameMoney(parseAmount(totalText), ctx.total) && <span className={styles.was}>was {money(ctx.total ?? 0)}</span>}
                </label>
                <MoneyInput id="eb-total" ref={firstField} value={totalText} disabled={blocked} invalid={!!err("total")} onChange={(e) => onTotal(e.target.value)} onBlur={() => setTouched((t) => ({ ...t, total: true }))} />
              </div>
              {err("total") && <FieldError>{err("total")}</FieldError>}
            </section>

            <section className={styles.section}>
              <div className={styles.paneHead}>
                <h3>Channels</h3>
                {Math.abs(cents((parseAmount(totalText) ?? 0) - ctx.deals.reduce((s, d) => s + (parseAmount(chText[d.id] ?? "") ?? 0), 0))) < 0.5 ? (
                  <Pill status="on-track" dot={false}><Check size={12} aria-hidden="true" /> Adds up to {money(parseAmount(totalText) ?? 0)}</Pill>
                ) : (
                  <Pill status="over" dot={false}>{plan.errors.left?.replace(/\.$/, "") ?? "Doesn't add up"}</Pill>
                )}
              </div>
              {!touchedCh && !sameMoney(parseAmount(totalText), ctx.total) && <p className={styles.hint}>Shared across channels in the same proportions as now. Change any channel to adjust.</p>}
              {ctx.deals.map((d) => {
                const info = p.deals.find((x) => x.id === d.id)!;
                return (
                  <div key={d.id}>
                    <div className={styles.row}>
                      <label htmlFor={`eb-${d.id}`} className={styles.rowLabel}>
                        <ChannelIcon channel={info.channel} size={18} />
                        <span>{d.label}</span>
                        {!sameMoney(parseAmount(chText[d.id] ?? ""), d.budget) && <span className={styles.was}>was {money(d.budget ?? 0)}</span>}
                      </label>
                      <MoneyInput
                        id={`eb-${d.id}`}
                        value={chText[d.id] ?? ""}
                        disabled={blocked}
                        invalid={!!err(`ch-${d.id}`, true)}
                        aria-label={`${d.label} budget`}
                        onChange={(e) => {
                          setTouchedCh(true);
                          setChText((t) => ({ ...t, [d.id]: e.target.value }));
                        }}
                      />
                    </div>
                    {err(`ch-${d.id}`, true) && <FieldError>{err(`ch-${d.id}`, true)}</FieldError>}
                  </div>
                );
              })}
              {err("left") && <FieldError>{err("left")}</FieldError>}
            </section>

            <div className={`${styles.field} ${styles.section}`}>
              <span className={styles.label}>Starts</span>
              <div className={styles.when}>
                <Segmented
                  label="When it starts"
                  items={[
                    { label: "Today", current: starts === "today", onSelect: () => setStarts("today") },
                    { label: "Custom date", current: starts === "custom", onSelect: () => setStarts("custom") },
                  ]}
                />
                {starts === "custom" && (
                  <Select aria-label="Start date" value={startDay} onChange={(e) => setStartDay(e.target.value)}>
                    {dates(ctx.today, ctx.lastStart).map((d) => <option key={d} value={d}>{dayLong(d)}</option>)}
                  </Select>
                )}
              </div>
              <p className={styles.hint}>
                Spend so far is kept; the change is spread over the rest of the month from this day.
                {starts === "custom" && startDay > ctx.today && ` It waits on Budget changes and is ${p.writeBackOff ? "saved" : "written to HubSpot"} on ${dayLong(startDay)}.`}
              </p>
              {err("startsOn", true) && <FieldError>{err("startsOn", true)}</FieldError>}
            </div>
          </>
        ) : (
          <section className={styles.section}>
            {deal && (
              <>
                <div className={styles.paneHead}>
                  <h3>{deal.label} budget for {p.monthLabel}</h3>
                  {!sameMoney(channelAfter, deal.budget) && <span className={styles.was}>was {money(deal.budget ?? 0)}</span>}
                </div>
                <div className={styles.lines}>
                  {shownLines.map((l, i) => {
                    const past = l.end < ctx.today;
                    const e = err(`line-${i}`, true);
                    return (
                      <div key={`${l.start}-${l.end}`} className={styles.lineWrap}>
                        <div className={past ? `${styles.line} ${styles.linePast}` : styles.line}>
                          <div className={styles.lineDates}>
                            <span className={styles.lineTitle}>
                              <strong>{l.start === ctx.monthStart && l.end === ctx.monthEnd ? `All of ${p.monthLabel}` : range(l)}</strong>
                              {i > 0 && l.start >= ctx.today && !blocked && (
                                <Button variant="ghost" size="sm" className={styles.remove} aria-label={`Remove the line from ${range(l)}`} title="Remove this date. Its days join the line before." onClick={() => applyLines(mergeLine(currentLines(), i, ctx.today))}>
                                  <X size={14} />
                                </Button>
                              )}
                            </span>
                            <span className={styles.hint}>
                              {past ? `Ended. Planned ${money(l.plannedBefore)}` : l.start < ctx.today ? `${money(l.plannedBefore)} planned before today` : `Starts ${dayLong(l.start)}`}
                            </span>
                          </div>
                          <MoneyInput
                            value={lineText[one]?.[i] ?? ""}
                            disabled={past || blocked}
                            invalid={!!e}
                            aria-label={`Budget for ${range(l)}`}
                            onChange={(ev) => setLine(i, ev.target.value)}
                          />
                        </div>
                        {e && <FieldError>{e}</FieldError>}
                      </div>
                    );
                  })}
                </div>
                {!blocked &&
                  (splitOpen ? (
                    <div className={styles.split}>
                      <label htmlFor="eb-split" className={styles.hint}>New budget from</label>
                      <Select id="eb-split" size="sm" value={splitDay || daysToSplit[0]} onChange={(e) => setSplitDay(e.target.value)}>
                        {daysToSplit.map((d) => <option key={d} value={d}>{dayLong(d)}</option>)}
                      </Select>
                      <Button size="sm" onClick={() => { applyLines(splitLine(currentLines(), splitDay || daysToSplit[0], ctx.today)); setSplitOpen(false); setSplitDay(""); }}>Add</Button>
                      <Button size="sm" variant="ghost" onClick={() => setSplitOpen(false)}>Cancel</Button>
                    </div>
                  ) : (
                    <div>
                      <Button size="sm" icon={<Plus size={14} />} disabled={!daysToSplit.length} onClick={() => setSplitOpen(true)}>Change from a date</Button>
                    </div>
                  ))}
                <p className={styles.effect}>
                  {sameMoney(newTotal, ctx.total) ? (
                    <span className={styles.hint}>Monthly budget stays {money(ctx.total ?? 0)}. Other channels stay the same.</span>
                  ) : (
                    <>Monthly budget goes from {money(ctx.total ?? 0)} to <strong>{money(newTotal)}</strong>. <span className={styles.hint}>Other channels stay the same.</span></>
                  )}
                </p>
                <p className={styles.hint}>Days before today keep their plan and spend so far is kept.</p>
              </>
            )}
          </section>
        )}

        </div>

        <div className={styles.confirm}>
          {!blocked && retypeBox}
          <Field label={<>Why? <span className={styles.hint}>(required)</span></>} error={err("reason")}>
            {(id, d) => (
              <Textarea id={id} aria-describedby={d} rows={3} value={reason} disabled={blocked} aria-invalid={!!err("reason") || undefined} onChange={(e) => setReason(e.target.value)} onBlur={() => setTouched((t) => ({ ...t, reason: true }))} placeholder="e.g. Client increased December spend on 10 Dec" />
            )}
          </Field>
          {plan.needsApproval && !blocked && (
            <div>
              <Checkbox checked={approved} onCheckedChange={setApproved} invalid={!!err("approved")} label="The client has approved this budget" />
              <p className={styles.hint}>{plan.big ? "This is a big change for a client this size, so it needs the client's OK." : "This client's channel split is Locked, so moving money needs the client's OK."}</p>
              {err("approved") && <FieldError>{err("approved")}</FieldError>}
            </div>
          )}
          {p.writeBackOff && <p className={styles.hint}>HubSpot write-back is off: this saves in the app only and is not written to HubSpot.</p>}
        </div>
        </div>

        {problem && <Notice tone="critical" role="alert">{problem}</Notice>}
      </div>
    </Dialog>
  );
}

function FieldError({ children }: { children: ReactNode }) {
  return (
    <p className={styles.error} role="alert">
      <CircleAlert size={14} aria-hidden="true" />
      {children}
    </p>
  );
}

function dates(from: string, to: string) {
  const out: string[] = [];
  const d = new Date(`${from}T00:00:00Z`);
  while (d.toISOString().slice(0, 10) <= to) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

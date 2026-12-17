"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { CalendarRange, ChevronLeft, Lock, Pencil, Plus, Trash2 } from "lucide-react";
import {
  Button,
  ButtonTabs,
  ChannelIcon,
  Checkbox,
  ChoiceCards,
  Dialog,
  DialogClose,
  Field,
  Input,
  MoneyInput,
  Notice,
  Pill,
  ProgressBar,
  Tag,
  Textarea,
  useToast,
  type Channel as IconChannel,
} from "@/components/ui";
import { extraDates, extraProblem, moneyCents, moneyWhole, parseAmount, type ExtraInput } from "@/lib/flights";
import { pace, type ExtraOwnPace, type PacingInput } from "@/lib/pacing";
import { PACE_TONE, ownWords, paceWords } from "@/lib/pacing-view";
import styles from "./client.module.css";

export type PlannerExtra = { id: string; name: string; amount: number; start: string; end: string; reason: string; campaigns: { id: string; name: string }[]; ended: boolean; spent: number | null; unspent: number | null };

/** A campaign on the channel this month, with its spend by day (for the preview). */
export type PlannerCampaign = { id: string; name: string; spend: Record<string, number> };

export type PlannerChannel = {
  dealId: string;
  label: string;
  icon: IconChannel;
  normalBudget: number;
  /** How the normal budget is spread ("spread evenly all month"). */
  spread: string;
  extras: PlannerExtra[];
  /** The engine's input without Extras, for the preview; null when the channel has no figures yet. */
  input: Omit<PacingInput, "extras"> | null;
  /** The channel's campaigns this month: a flight is tied to the ones that run it (Austin, 17 Dec). */
  campaigns: PlannerCampaign[];
};

/** A flight's spend by day: its campaigns' spend on its dates. Undefined for an Extra with no campaigns (saved before linking). */
const flightSpend = (campaigns: PlannerCampaign[], ids: string[], start: string, end: string) => {
  if (!ids.length) return undefined;
  const out: Record<string, number> = {};
  for (const c of campaigns) {
    if (!ids.includes(c.id)) continue;
    for (const [d, v] of Object.entries(c.spend)) if (d >= start && d <= end) out[d] = Math.round(((out[d] ?? 0) + v) * 100) / 100;
  }
  return out;
};

type Job = null | "add" | "edit" | "remove";
type Form = { id: string | null; name: string; amount: string; start: string; end: string; campaigns: string[]; reason: string; approved: boolean; retype: string };

const k = (n: number) => (Math.abs(n) >= 1000 ? `$${(n / 1000).toLocaleString("en-AU", { maximumFractionDigits: 1 })}k` : `$${Math.round(n).toLocaleString("en-AU")}`);
const tomorrow = (d: string) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + 1);
  return x.toISOString().slice(0, 10);
};

/**
 * The Flight planner (ticket #16, F-11), laid out as the prototype's planner panel: the client
 * and channel at the top, a tab per channel, what the plan is now, the two jobs (Add an Extra,
 * Edit Extras), the job's form, then a preview of what the change does to the plan, with the
 * summary, Cancel and Save plan at the foot. Viewers see the plan read-only.
 */
export function FlightPlanner({
  clientName,
  channels,
  initialDealId,
  today,
  monthStart,
  monthEnd,
  canEdit,
}: {
  clientName: string;
  channels: PlannerChannel[];
  initialDealId?: string;
  today: string;
  monthStart: string;
  monthEnd: string;
  canEdit: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [dealId, setDealId] = useState(initialDealId ?? channels[0]?.dealId);
  const [job, setJob] = useState<Job>(null);
  const [fromEdit, setFromEdit] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const blank = (): Form => ({
    id: null,
    name: "",
    amount: "",
    start: today > monthEnd ? monthEnd : tomorrow(today) > monthEnd ? today : tomorrow(today),
    end: monthEnd,
    campaigns: [],
    reason: "",
    approved: false,
    retype: "",
  });
  const [form, setForm] = useState<Form>(blank);
  const ch = channels.find((c) => c.dealId === dealId) ?? channels[0];

  const reset = (j: Job = null) => {
    setJob(j);
    setTried(false);
    setConfirm(null);
    setServerError(null);
    setFromEdit(false);
    setForm(blank());
  };

  const existing = form.id ? (ch?.extras.find((x) => x.id === form.id) ?? null) : null;
  const input: ExtraInput | null =
    !ch || !job || job === "edit"
      ? null
      : job === "remove"
        ? {
            id: form.id,
            dealId: ch.dealId,
            name: existing?.name ?? "",
            amount: existing?.amount ?? 0,
            start: existing?.start ?? today,
            end: existing?.end ?? today,
            reason: form.reason,
            clientApproved: false,
            campaigns: [],
            retype: "",
            remove: true,
          }
        : {
            id: form.id,
            dealId: ch.dealId,
            name: form.name,
            amount: parseAmount(form.amount),
            start: form.start,
            end: form.end,
            reason: form.reason,
            clientApproved: form.approved,
            campaigns: ch.campaigns.filter((c) => form.campaigns.includes(c.id)).map((c) => ({ id: c.id, name: c.name })),
            retype: form.retype,
            remove: false,
          };
  const changed =
    !existing ||
    job === "remove" ||
    !input ||
    existing.name !== input.name.trim() ||
    existing.amount !== input.amount ||
    existing.start !== input.start ||
    existing.end !== input.end ||
    existing.campaigns.map((c) => c.id).sort().join() !== input.campaigns.map((c) => c.id).sort().join();
  const problem = input
    ? (extraProblem(input, { today, existing: existing ? { amount: existing.amount, start: existing.start, end: existing.end } : null }) ??
      (changed ? null : "Nothing has changed yet."))
    : null;
  const needsApproval = job === "add" || (job === "edit" && !!existing && parseAmount(form.amount) > existing.amount);

  // The proposed Extras on this channel, for the preview.
  const proposed = useMemo(() => {
    if (!ch || !input) return null;
    const others = ch.extras.filter((x) => x.id !== input.id);
    if (input.remove) return others;
    const amount = input.amount > 0 ? input.amount : 0;
    return [
      ...others,
      {
        id: input.id ?? "new",
        name: input.name || "New Extra",
        amount,
        start: input.start,
        end: input.end < input.start ? input.start : input.end,
        reason: input.reason,
        campaigns: input.campaigns,
        ended: false,
        spent: null,
        unspent: null,
      },
    ];
  }, [ch, input]);

  const preview = useMemo(() => {
    if (!ch?.input || !proposed) return null;
    const lines = (xs: PlannerExtra[]) =>
      xs.filter((x) => x.amount > 0).map((x) => ({ id: x.id, start: x.start, end: x.end, amount: x.amount, spend: flightSpend(ch.campaigns, x.campaigns.map((c) => c.id), x.start, x.end) }));
    const now = pace({ ...ch.input, extras: lines(ch.extras) });
    const next = pace({ ...ch.input, extras: lines(proposed) });
    const words = (p: typeof now) => paceWords(p);
    return {
      next,
      text: [
        Math.abs(next.budget - now.budget) >= 0.5
          ? `Channel budget goes from ${moneyWhole(now.budget)} to ${moneyWhole(next.budget)}; HubSpot keeps ${moneyWhole(ch.normalBudget)}.`
          : `Channel budget stays ${moneyWhole(now.budget)}.`,
        now.expected === next.expected
          ? `Plan for today stays ${moneyCents(now.expected)}.`
          : `Plan for today becomes ${moneyCents(next.expected)} (was ${moneyCents(now.expected)}).`,
        words(next) === words(now) ? `Still ${words(now)}.` : `Pace becomes ${words(next)} (was ${words(now)}).`,
      ].join(" "),
    };
  }, [ch, proposed]);

  const summary = !input
    ? job === "edit"
      ? "Choose an Extra to edit or remove"
      : canEdit
        ? "No changes yet"
        : "Read-only"
    : input.remove
      ? `Removes ${existing?.name ?? "the Extra"} (−${moneyWhole(existing?.amount ?? 0)})`
      : input.id
        ? changed
          ? `Changes ${existing?.name}: ${existing && existing.amount !== input.amount && input.amount > 0 ? `${moneyWhole(existing.amount)} → ${moneyWhole(input.amount)}, ` : ""}${extraDates(input.start, input.end)}`
          : "No changes yet"
        : `Adds ${input.amount > 0 ? moneyWhole(input.amount) : "$—"} Extra, ${extraDates(input.start, input.end < input.start ? input.start : input.end)}`;

  const save = async () => {
    if (!input) return;
    setTried(true);
    if (problem) return;
    setBusy(true);
    setServerError(null);
    const res = await fetch("/api/flights/extras", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...input, name: input.name.trim(), reason: input.reason.trim() }),
    });
    setBusy(false);
    if (!res.ok) return setServerError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "That didn't save. Try again.");
    toast(input.remove ? "Extra removed" : input.id ? "Extra changed" : "Extra added");
    reset();
    setOpen(false);
    router.refresh();
  };

  const err = (show: boolean) => (tried && show ? problem : undefined);
  const is = (re: RegExp) => !!problem && re.test(problem);

  const running = ch?.extras.filter((x) => !x.ended) ?? [];
  const ended = ch?.extras.filter((x) => x.ended) ?? [];

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) reset();
      }}
      size="xl"
      trigger={<Button icon={<CalendarRange size={16} />}>Flight planner</Button>}
      eyebrow={`Plan flights · ${clientName}`}
      title={ch?.label ?? "No channels"}
      footer={
        <div className={styles.fpFoot}>
          <span className={styles.fpSum}>
            <strong>{summary}</strong>
            {preview && <span className={styles.muted}>{preview.text}</span>}
          </span>
          <DialogClose asChild>
            <Button variant="ghost">Cancel</Button>
          </DialogClose>
          {canEdit && (
            <Button
              variant="primary"
              loading={busy}
              disabled={busy || !input}
              title={!input ? "Choose what to change first" : problem && tried ? "Fill in the highlighted details to save" : undefined}
              onClick={() => void save()}
            >
              Save plan
            </Button>
          )}
        </div>
      }
    >
      {!ch ? (
        <p className={styles.muted}>This client has no channels with a budget to plan.</p>
      ) : (
        <div className={styles.fp}>
          <div className={styles.fpTop}>
            <ButtonTabs
              label="Channel"
              items={channels.map((c) => ({
                label: (
                  <>
                    <ChannelIcon channel={c.icon} size={16} label={c.label} />
                    {c.label}
                  </>
                ),
                current: c.dealId === ch.dealId,
                onSelect: () => {
                  setDealId(c.dealId);
                  reset();
                },
              }))}
            />
            <div className={styles.fpNow} aria-label="Current plan">
              <span className={styles.overline}>Now</span>
              <Tag>
                Normal budget {moneyWhole(ch.normalBudget)} {ch.spread}
              </Tag>
              {running.map((x) => (
                <Tag key={x.id} tone="warn" title={x.reason}>
                  Extra {x.name} {moneyWhole(x.amount)} {extraDates(x.start, x.end)}
                </Tag>
              ))}
              {ended.map((x) => (
                <Tag key={x.id} title={x.reason}>
                  {x.name} ended, {moneyCents(x.unspent ?? 0)} unspent
                </Tag>
              ))}
            </div>
          </div>

          <div className={styles.fpGrid}>
            <div className={styles.fpMain}>
              <ChoiceCards
                label="What do you want to do?"
                items={[
                  {
                    key: "add",
                    title: "Add an Extra",
                    sub: "Promo or launch money on top",
                    icon: <Plus size={18} />,
                    current: job === "add" && !fromEdit,
                    onSelect: () => reset("add"),
                    disabled: !canEdit,
                    note: canEdit ? undefined : (
                      <>
                        <Lock size={12} /> Editors only
                      </>
                    ),
                  },
                  {
                    key: "edit",
                    title: "Edit Extras",
                    sub: "Change or remove an Extra",
                    icon: <Pencil size={18} />,
                    current: job === "edit" || job === "remove" || fromEdit,
                    onSelect: () => reset("edit"),
                    disabled: !canEdit,
                    note: canEdit ? undefined : (
                      <>
                        <Lock size={12} /> Editors only
                      </>
                    ),
                  },
                ]}
              />

              {!job && <p className={styles.muted}>{canEdit ? "Choose what you want to do." : "You can see the plan. Only Editors can change it."}</p>}

              {(job === "add" || (job === "edit" && form.id)) && (
                <div className={styles.fpPane}>
                  {fromEdit && (
                    <Button variant="ghost" size="sm" icon={<ChevronLeft size={14} />} onClick={() => reset("edit")}>
                      Back to the list
                    </Button>
                  )}
                  <h3>{form.id ? "Edit Extra" : "Add an Extra"}</h3>
                  <div className={styles.fpSection}>
                    <span className={styles.fpSectionTitle}>The Extra</span>
                    <div className={styles.fpTwo}>
                      <Field label="Name" error={err(is(/name/))}>
                        {(id, d) => (
                          <Input
                            id={id}
                            aria-describedby={d}
                            aria-invalid={tried && is(/name/)}
                            value={form.name}
                            placeholder="e.g. Boxing Day sale"
                            onChange={(e) => setForm({ ...form, name: e.target.value })}
                          />
                        )}
                      </Field>
                      <Field label="Amount on top" error={err(is(/amount above/))}>
                        {(id, d) => (
                          <MoneyInput
                            id={id}
                            aria-describedby={d}
                            invalid={tried && is(/amount above/)}
                            value={form.amount}
                            placeholder="2,000"
                            onChange={(e) => setForm({ ...form, amount: e.target.value })}
                          />
                        )}
                      </Field>
                    </div>
                    <div className={styles.fpTwo}>
                      <Field label="Start date">
                        {(id, d) => (
                          <Input
                            id={id}
                            aria-describedby={d}
                            type="date"
                            min={monthStart}
                            max={monthEnd}
                            value={form.start}
                            onChange={(e) => setForm({ ...form, start: e.target.value })}
                          />
                        )}
                      </Field>
                      <Field label="End date" error={err(is(/date|month|over\./))}>
                        {(id, d) => (
                          <Input
                            id={id}
                            aria-describedby={d}
                            type="date"
                            min={monthStart}
                            max={monthEnd}
                            aria-invalid={tried && is(/date|month|over\./)}
                            value={form.end}
                            onChange={(e) => setForm({ ...form, end: e.target.value })}
                          />
                        )}
                      </Field>
                    </div>
                  </div>
                  <div className={styles.fpSection}>
                    <span className={styles.fpSectionTitle}>Campaigns that run it</span>
                    <p className={styles.muted}>
                      The flight&apos;s spend is these campaigns&apos; spend on its dates. More budget with no campaigns of its own? That&apos;s a temporary budget increase: use Edit budget to add a dated budget instead.
                    </p>
                    {ch.campaigns.length === 0 ? (
                      <Notice tone="info">No campaigns have loaded for {ch.label} this month yet, so a flight can&apos;t be tied to one. Try again after the next 6:00 load.</Notice>
                    ) : (
                      <div className={styles.fpCampaigns} role="group" aria-label="Campaigns that run this flight">
                        {ch.campaigns.map((c) => (
                          <Checkbox
                            key={c.id}
                            checked={form.campaigns.includes(c.id)}
                            invalid={tried && is(/campaigns/)}
                            onCheckedChange={(v) => setForm({ ...form, campaigns: v ? [...form.campaigns, c.id] : form.campaigns.filter((x) => x !== c.id) })}
                            label={c.name}
                          />
                        ))}
                      </div>
                    )}
                    {tried && is(/campaigns/) && (
                      <span className={styles.fpErr} role="alert">
                        {problem}
                      </span>
                    )}
                  </div>
                  <div className={styles.fpSection}>
                    <span className={styles.fpSectionTitle}>Why and sign-off</span>
                    <Field label="Why? (required)" hint="Goes in the change log for everyone to see, and in Slack status lines while the Extra runs." error={err(is(/^Say why/))}>
                      {(id, d) => (
                        <Textarea
                          id={id}
                          aria-describedby={d}
                          aria-invalid={tried && is(/^Say why/)}
                          value={form.reason}
                          placeholder="e.g. Boxing Day sale agreed with the client on 9 Dec"
                          onChange={(e) => setForm({ ...form, reason: e.target.value })}
                        />
                      )}
                    </Field>
                    {needsApproval && (
                      <>
                        <Checkbox
                          checked={form.approved}
                          invalid={tried && is(/client approved/)}
                          onCheckedChange={(v) => setForm({ ...form, approved: v })}
                          label="The client has approved this extra spend"
                        />
                        {tried && is(/client approved/) && (
                          <span className={styles.fpErr} role="alert">
                            {problem}
                          </span>
                        )}
                      </>
                    )}
                    <Field label="Type the amount again to confirm" hint="Pasting is turned off here, on purpose." error={err(is(/again/))}>
                      {(id, d) => (
                        <MoneyInput
                          id={id}
                          aria-describedby={d}
                          noPaste
                          invalid={tried && is(/again/)}
                          value={form.retype}
                          onChange={(e) => setForm({ ...form, retype: e.target.value })}
                        />
                      )}
                    </Field>
                  </div>
                </div>
              )}

              {(job === "edit" || job === "remove") && !form.id && (
                <div className={styles.fpPane}>
                  <h3>Edit Extras</h3>
                  {ch.extras.length === 0 ? (
                    <div className={styles.fpEmpty}>
                      <span className={styles.muted}>No Extras on {ch.label} this month.</span>
                      <Button size="sm" icon={<Plus size={14} />} onClick={() => reset("add")}>
                        Add an Extra
                      </Button>
                    </div>
                  ) : (
                    <div className={styles.fpList}>
                      {[...running, ...ended].map((x) => (
                        <div key={x.id} className={`${styles.fpItem} ${x.ended ? styles.fpEnded : ""}`}>
                          <div className={styles.fpItemText} title={x.reason}>
                            <strong>{x.name}</strong>
                            <span className={styles.muted}>
                              {x.ended ? `Ended, ${moneyCents(x.unspent ?? 0)} unspent` : `${moneyWhole(x.amount)}, ${extraDates(x.start, x.end)}`}
                            </span>
                          </div>
                          {x.ended ? (
                            <span className={styles.muted}>Read-only</span>
                          ) : job === "remove" && confirm === x.id ? (
                            <>
                              <Tag tone="warn">To be removed</Tag>
                              <Button variant="ghost" size="sm" onClick={() => reset("edit")}>
                                Undo
                              </Button>
                            </>
                          ) : (
                            <>
                              <Button
                                size="sm"
                                icon={<Pencil size={14} />}
                                onClick={() => {
                                  reset("edit");
                                  setFromEdit(true);
                                  setForm({ id: x.id, name: x.name, amount: String(x.amount), start: x.start, end: x.end, campaigns: x.campaigns.map((c) => c.id), reason: "", approved: false, retype: "" });
                                }}
                              >
                                Edit
                              </Button>
                              <Button variant="ghost" size="sm" icon={<Trash2 size={14} />} onClick={() => setConfirm(x.id)}>
                                Remove
                              </Button>
                            </>
                          )}
                          {confirm === x.id && job === "edit" && (
                            <div className={styles.fpConfirm} role="alert">
                              <span>
                                Remove {x.name}? This lowers the channel budget by {moneyWhole(x.amount)}.
                              </span>
                              <Button
                                size="sm"
                                variant="danger"
                                onClick={() => {
                                  setJob("remove");
                                  setForm({ ...blank(), id: x.id });
                                }}
                              >
                                Remove
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => setConfirm(null)}>
                                Keep it
                              </Button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  {job === "remove" && (
                    <Field label="Why? (required)" hint="Goes in the change log." error={err(is(/^Say why/))}>
                      {(id, d) => (
                        <Textarea
                          id={id}
                          aria-describedby={d}
                          aria-invalid={tried && is(/^Say why/)}
                          value={form.reason}
                          placeholder="e.g. Client cancelled the launch"
                          onChange={(e) => setForm({ ...form, reason: e.target.value })}
                        />
                      )}
                    </Field>
                  )}
                </div>
              )}

              {tried && problem === "Nothing has changed yet." && <Notice tone="info">Nothing has changed yet.</Notice>}
              {serverError && (
                <Notice tone="critical" role="alert">
                  {serverError}
                </Notice>
              )}
            </div>

            <aside className={styles.fpSide} aria-label="Plan for this channel">
              {preview && proposed ? (
                <>
                  <div className={styles.fpSideHead}>
                    <h3>Preview</h3>
                    <span className={styles.muted}>with this change</span>
                  </div>
                  <PlanParts
                    stacked
                    normal={{ amount: ch.normalBudget, planned: preview.next.normalExpected, dates: ch.spread, spent: preview.next.normalSpent }}
                    extras={proposed.map((x) => {
                      const e = preview.next.extras.find((p) => p.id === x.id);
                      return { ...x, plannedToDate: e?.plannedToDate ?? 0, own: e?.own };
                    })}
                    total={{ spent: preview.next.spent, budget: preview.next.budget, expected: preview.next.expected }}
                  />
                </>
              ) : ch.input ? (
                <>
                  <div className={styles.fpSideHead}>
                    <h3>Current plan</h3>
                    <span className={styles.muted}>to today</span>
                  </div>
                  {(() => {
                    const p = pace({ ...ch.input, extras: ch.extras.map((x) => ({ id: x.id, start: x.start, end: x.end, amount: x.amount, spend: flightSpend(ch.campaigns, x.campaigns.map((c) => c.id), x.start, x.end) })) });
                    return (
                      <PlanParts
                        stacked
                        normal={{ amount: ch.normalBudget, planned: p.normalExpected, dates: ch.spread, spent: p.normalSpent }}
                        extras={ch.extras.map((x) => { const e = p.extras.find((y) => y.id === x.id); return { ...x, plannedToDate: e?.plannedToDate ?? 0, own: e?.own }; })}
                        total={{ spent: p.spent, budget: p.budget, expected: p.expected }}
                      />
                    );
                  })()}
                </>
              ) : (
                <p className={styles.muted}>No figures for this channel yet.</p>
              )}
            </aside>
          </div>
        </div>
      )}
    </Dialog>
  );
}

/**
 * A channel's plan as one bar per part (the prototype's channel block): Total (actual spend
 * against the whole plan, with today's plan marked), then the normal budget and each Extra.
 * Spend is only ever shown combined, so each part's bar is how much of it is planned by today;
 * an ended Extra shows what it spent (combined) and what was left, greyed.
 */
export function PlanParts({
  normal,
  extras,
  total,
  status = "neutral",
  stacked = false,
}: {
  /** spent: the normal budget's own spend when every flight is tied to campaigns (else only its plan is shown). */
  normal: { amount: number; planned: number; dates: string; spent?: number | null };
  /** Each Extra with its planned-to-date and, from the engine, its own pacing (Austin, 17 Dec). */
  extras: (PlannerExtra & { plannedToDate: number; own?: ExtraOwnPace })[];
  total: { spent: number; budget: number; expected: number };
  status?: "critical" | "over" | "under" | "on-track" | "neutral";
  /** Name and figure on one line with the bar below, for a narrow card. */
  stacked?: boolean;
}) {
  const list = [...extras.filter((x) => !x.ended), ...extras.filter((x) => x.ended)];
  return (
    <div className={`${styles.parts} ${stacked ? styles.partsStacked : ""}`}>
      <div className={styles.part}>
        <span className={styles.partName}>
          <strong>Total</strong>
        </span>
        <ProgressBar
          value={total.spent}
          max={total.budget || total.spent || 1}
          plan={total.expected}
          status={status}
          label={`Total: ${moneyWhole(total.spent)} spent of ${moneyWhole(total.budget)}, plan for today ${moneyWhole(total.expected)}`}
        />
        <span className={styles.partRight}>
          <strong>{moneyWhole(total.spent)}</strong> of {k(total.budget)}
        </span>
      </div>
      <div className={styles.part}>
        <span className={styles.partName} title="Spread evenly across the month">
          Normal budget<span className={styles.muted}>{normal.dates}</span>
        </span>
        {normal.spent !== undefined && normal.spent !== null ? (
          <>
            <ProgressBar
              value={normal.spent}
              max={normal.amount || 1}
              plan={normal.planned}
              status="neutral"
              label={`Normal budget: ${moneyWhole(normal.spent)} spent of ${moneyWhole(normal.amount)}, plan for today ${moneyWhole(normal.planned)}`}
            />
            <span className={styles.partRight}>
              <strong>{moneyWhole(normal.spent)}</strong> of {k(normal.amount)}
              <span className={styles.partNote}>plan {moneyWhole(normal.planned)}</span>
            </span>
          </>
        ) : (
          <>
            <ProgressBar
              value={normal.planned}
              max={normal.amount || 1}
              status="neutral"
              label={`Normal budget: ${moneyWhole(normal.planned)} planned by today of ${moneyWhole(normal.amount)}`}
            />
            <span className={styles.partRight}>
              {moneyWhole(normal.planned)} planned of {k(normal.amount)}
            </span>
          </>
        )}
      </div>
      {list.map((x) => (
        <div key={x.id} className={`${styles.part} ${x.ended ? styles.partEnded : ""}`}>
          <span className={styles.partName} title={`${x.name}: ${x.reason}${x.campaigns.length ? `\nCampaigns: ${x.campaigns.map((c) => c.name).join(", ")}` : ""}`}>
            {x.ended ? `${x.name} · ended` : `Extra · ${x.name}`}
            {!x.ended && <span className={styles.muted}>{extraDates(x.start, x.end)}</span>}
          </span>
          {x.own && !x.ended && !x.own.upcoming ? (
            <ProgressBar
              value={x.own.spent}
              max={x.amount || 1}
              plan={x.own.expected}
              status={PACE_TONE[x.own.status]}
              label={`Extra ${x.name}: ${moneyWhole(x.own.spent)} spent of ${moneyWhole(x.amount)}, plan for today ${moneyWhole(x.own.expected)}, ${ownWords(x.own, x.amount)}`}
            />
          ) : (
          <ProgressBar
            value={x.ended ? (x.spent ?? 0) : x.plannedToDate}
            max={x.amount || 1}
            status="neutral"
            label={
              x.ended
                ? `${x.name} ended: ${moneyCents(x.spent ?? 0)} spent of ${moneyWhole(x.amount)}, combined`
                : `Extra ${x.name}: starts ${extraDates(x.start, x.end)}, ${moneyWhole(x.amount)}`
            }
          />
          )}
          <span className={styles.partRight}>
            {x.ended ? (
              <>
                {moneyCents(x.spent ?? 0)} of {k(x.amount)}
                <span className={styles.partNote}>{moneyCents(x.unspent ?? 0)} unspent</span>
              </>
            ) : x.own && !x.own.upcoming ? (
              <>
                <strong>{moneyWhole(x.own.spent)}</strong> of {k(x.amount)}
                <Pill status={PACE_TONE[x.own.status]}>{ownWords(x.own, x.amount)}</Pill>
                {x.own.perDayNeeded !== null && <span className={styles.partNote}>needs ~{moneyWhole(x.own.perDayNeeded)}/day on top</span>}
              </>
            ) : (
              <>
                {x.own?.upcoming ? "Starts soon · " : ""}{moneyWhole(x.plannedToDate)} planned of {k(x.amount)}
              </>
            )}
          </span>
        </div>
      ))}
    </div>
  );
}

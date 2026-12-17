"use client";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { CircleAlert } from "lucide-react";
import { Button, ChannelIcon, Dialog, Field, MoneyInput, Notice, Pill, Textarea, useToast, type Channel } from "@/components/ui";
import { cents, money, parseAmount, sameMoney } from "@/lib/budget-edit";
import type { HeldView } from "@/lib/hubspot-changes";
import styles from "./confirm-held.module.css";

const TZ = "Australia/Melbourne";
const when = (iso: string) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso)).replace(",", "");
const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).replace(",", "");
const amount = (n: number | null) => (n === null ? "empty" : money(n));
const typed = (n: number) => (Number.isInteger(cents(n)) ? Math.round(n).toLocaleString("en-AU") : n.toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const waitedFor = (iso: string) => {
  const h = Math.floor((Date.now() - Date.parse(iso)) / 3_600_000);
  return h < 1 ? "less than an hour" : h < 24 ? `${h} h` : `${Math.floor(h / 24)} day${Math.floor(h / 24) === 1 ? "" : "s"}`;
};

export type ConfirmHeldProps = {
  held: HeldView;
  icon: Channel | null;
  writeBackOff: boolean;
  /** Who gets tagged when it escalates (Team: escalation contacts). */
  contacts: string[];
  canEdit: boolean;
  size?: "sm" | "md";
};

/**
 * The confirm screen for a held HubSpot change (F-07), laid out as the prototype's: the change
 * and who made it on the left, with what the monthly budget becomes; the amount typed again and
 * the reason on the right. "Keep $old" writes the old value back to HubSpot; "Confirm $new"
 * applies it from today. Both need the reason; Confirm also needs the new amount typed (paste off).
 */
export function ConfirmHeld({ held: h, icon, writeBackOff, contacts, canEdit, size = "sm" }: ConfirmHeldProps) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [retype, setRetype] = useState("");
  const [tried, setTried] = useState<"confirm" | "keep" | null>(null);
  const [busy, setBusy] = useState<"confirm" | "keep" | null>(null);
  const [problem, setProblem] = useState<ReactNode>(null);
  const [pasteBlocked, setPasteBlocked] = useState(false);

  const reasonError = tried && !reason.trim() ? "Add a reason." : undefined;
  const retypeOk = h.newValue !== null && sameMoney(parseAmount(retype), h.newValue) && parseAmount(retype) !== null;
  const retypeError = tried === "confirm" && !retypeOk ? `Type ${amount(h.newValue)} to confirm.` : undefined;
  const total = h.confirm.total;
  const others = h.confirm.channels.filter((c) => c.label !== h.label);

  const send = async (action: "confirm" | "keep") => {
    setTried(action);
    if (!reason.trim() || (action === "confirm" && !retypeOk)) return;
    setBusy(action);
    setProblem(null);
    const res = await fetch("/api/budget/held", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ heldId: h.id, action, reason, ...(action === "confirm" ? { retype } : {}) }) });
    const out = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
    setBusy(null);
    if (!res.ok) {
      setProblem(out.error ?? "That didn't save. Try again.");
      return;
    }
    setOpen(false);
    toast(out.message ?? "Done", "success");
    router.refresh();
  };

  const escalation = h.escalatedAt
    ? `Escalated to ${contacts.join(" and ") || "the escalation contacts"}${h.reminders ? `, reminded ${h.reminders}×` : ""}.`
    : `Escalates to ${contacts.join(" and ") || "the escalation contacts"} on ${when(h.nextEscalation)}.`;

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) {
          setReason("");
          setRetype("");
          setTried(null);
          setProblem(null);
          setPasteBlocked(false);
        }
        setOpen(o);
      }}
      trigger={
        <Button variant="primary" size={size} disabled={!canEdit} title={canEdit ? undefined : "Editors and Admins can confirm budget changes"}>
          Confirm
        </Button>
      }
      size="lg"
      eyebrow={`Budget change · ${h.clientName}`}
      title={`Confirm ${h.label === "Monthly budget" ? "monthly budget" : `${h.label} budget`} change`}
      footerStart={h.conflict ? "Pick which change stands" : "Starts today. Spend so far is kept."}
      footer={
        <>
          <Button loading={busy === "keep"} disabled={!!busy} onClick={() => void send("keep")} title={`Writes ${amount(h.oldValue)} back to HubSpot`}>
            Keep {amount(h.oldValue)}
          </Button>
          <Button variant="primary" loading={busy === "confirm"} disabled={!!busy || h.newValue === null} onClick={() => void send("confirm")}>
            Confirm {amount(h.newValue)}
          </Button>
        </>
      }
    >
      <div className={styles.form}>
      <div className={styles.columns}>
        <div className={styles.change}>
          <div className={styles.line}>
            <span className={styles.lineLabel}>
              {icon && <ChannelIcon channel={icon} size={18} />}
              <strong>{h.label}</strong>
            </span>
            <span className={styles.num}>
              {amount(h.oldValue)} → <strong>{amount(h.newValue)}</strong>
            </span>
            <Pill status="neutral" dot={false}>{h.words}</Pill>
          </div>
          <p className={styles.hint}>
            Changed in HubSpot{h.changedBy ? ` by ${h.changedBy}` : ""}, {when(h.createdAt)}. Waiting {waitedFor(h.createdAt)}. {escalation}
          </p>
          {h.conflict && (
            <Notice tone="warn">
              <strong>Conflicts with a scheduled change.</strong> {h.conflict.by} scheduled {h.label} to {amount(h.conflict.amount)} from {day(h.conflict.day)}. Confirm {amount(h.newValue)} and the scheduled change is cancelled; keep {amount(h.oldValue)} and HubSpot is set back, and the scheduled change still applies on {day(h.conflict.day)}.
            </Notice>
          )}
          <div className={styles.effect}>
            <span className={styles.label}>If you confirm</span>
            <p className={styles.body}>
              {total && total.after !== null && h.label !== "Monthly budget" ? (
                <>Monthly budget becomes <strong>{amount(total.after)}</strong> (was {amount(total.before)}). </>
              ) : h.label === "Monthly budget" ? (
                <>Shared across the channels in proportion: {h.confirm.channels.map((c) => `${c.label} ${amount(c.after)}`).join(", ") || "the channels stay the same"}. </>
              ) : (
                <>Monthly budget stays the same. </>
              )}
              {h.label !== "Monthly budget" && <span className={styles.hint}>{others.length ? "" : "Other channels stay the same. "}</span>}
              <span className={styles.hint}>Pacing uses it from today; spend so far is kept.</span>
            </p>
          </div>
          <div className={styles.effect}>
            <span className={styles.label}>If you keep {amount(h.oldValue)}</span>
            <p className={styles.hint}>
              {writeBackOff ? `HubSpot write-back is off, so HubSpot keeps ${amount(h.newValue)}; the app keeps ${amount(h.oldValue)} and won't ask again unless HubSpot changes.` : `HubSpot is set back to ${amount(h.oldValue)} and read back. Pacing stays as it is.`}
            </p>
          </div>
        </div>

        <div className={styles.confirm}>
          <div className={styles.retype}>
            <label htmlFor={`held-${h.id}-retype`} className={styles.label}>
              To confirm, type <strong className={styles.num}>{h.newValue === null ? "—" : typed(h.newValue)}</strong>
            </label>
            <MoneyInput
              id={`held-${h.id}-retype`}
              className={styles.wide}
              noPaste
              value={retype}
              invalid={!!retypeError}
              aria-describedby={`held-${h.id}-retype-note`}
              onPaste={() => setPasteBlocked(true)}
              onChange={(e) => {
                setRetype(e.target.value);
                setPasteBlocked(false);
              }}
            />
            <span id={`held-${h.id}-retype-note`} className={styles.note} role={pasteBlocked || retypeError ? "alert" : undefined}>
              {pasteBlocked ? "Pasting is turned off here. Type the amount." : retypeError ? <><CircleAlert size={14} aria-hidden="true" /> {retypeError}</> : "Only needed to confirm."}
            </span>
          </div>
          <Field label={<>Why? <span className={styles.hint}>(required)</span></>} error={reasonError}>
            {(id, d) => <Textarea id={id} aria-describedby={d} rows={4} value={reason} aria-invalid={!!reasonError || undefined} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Checked with the client on the 17 Dec call" />}
          </Field>
        </div>
      </div>
      {problem && (
        <Notice tone="critical" role="alert">
          {problem}
        </Notice>
      )}
      </div>
    </Dialog>
  );
}

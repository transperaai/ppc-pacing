"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button, buttonClass, Dialog, DialogClose, Field, Notice, Pill, Segmented, Textarea, useToast } from "@/components/ui";
import { REMIND_DAYS, type RemindDays } from "@/lib/alerts";
import { agencyToday } from "@/lib/client-state";
import { addDays } from "@/lib/windsor-load";
import styles from "./alerts.module.css";

/** "Fri 18 Dec": the agency day (Melbourne) a Known alert comes back, as Mark known sets it on the server. */
const remindDay = (days: number) =>
  new Date(`${addDays(agencyToday(), days)}T00:00:00Z`).toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

const NOT_ALLOWED = "Editors and Admins can mark alerts known or resolve them";

/**
 * An alert's two actions, as in the prototype (Alerts log and the client's Activity tab):
 * Mark known (open alerts only; needs a note and when to remind again: it stays open and
 * quiet until then, then comes back to Open and the AM is reminded) and Resolve (closes it now).
 */
export function AlertActions({ id, alertRef, status, canEdit, type }: { id: number; alertRef: string; status: "open" | "known"; canEdit: boolean; type?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [days, setDays] = useState<RemindDays>(1);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"known" | "resolve" | null>(null);
  // Speed (17 Dec): what was just done shows in the row at once; the page's fresh read replaces it.
  const [done, setDone] = useState<"known" | "resolve" | null>(null);
  useEffect(() => setDone(null), [status]);

  const send = async (what: "known" | "resolve") => {
    setBusy(what);
    setError(null);
    const res = await fetch(`/api/alerts/${what}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(what === "known" ? { id, note, days } : { id }),
    });
    setBusy(null);
    const msg = !res.ok ? (((await res.json().catch(() => ({}))) as { error?: string }).error ?? "That didn't save. Try again.") : null;
    if (msg) {
      if (what === "known") setError(msg);
      else toast(msg, "critical");
      return;
    }
    setDone(what);
    setOpen(false);
    setNote("");
    setDays(1);
    toast(what === "known" ? `${alertRef} marked known. You'll be reminded in ${days === 1 ? "1 day" : `${days} days`} if it's still there.` : `${alertRef} resolved`);
    router.refresh();
  };

  // Ticket #14: a held HubSpot change is decided on Budget changes (Confirm or Keep old), not resolved here.
  if (type === "hubspot_change_held") {
    return (
      <span className={styles.actionsInner} onClick={(e) => e.stopPropagation()}>
        <Link href="/budget-changes" className={buttonClass("primary", "sm")}>Confirm</Link>
      </span>
    );
  }

  if (done) {
    return (
      <span className={styles.actionsInner} onClick={(e) => e.stopPropagation()}>
        <Pill status={done === "resolve" ? "on-track" : "neutral"}>{done === "resolve" ? "Resolved" : "Known"}</Pill>
      </span>
    );
  }

  return (
    <span className={styles.actionsInner} onClick={(e) => e.stopPropagation()}>
      {status === "open" && (
        <Dialog
          open={open}
          onOpenChange={setOpen}
          trigger={
            <Button variant="ghost" size="sm" disabled={!canEdit} title={canEdit ? "Stays open and quiet until the day you choose, then reminds you again if it's still there" : NOT_ALLOWED}>
              Mark known
            </Button>
          }
          size="wide"
          title={`Mark ${alertRef} known`}
          description="It stays open with your note and goes quiet until the day you pick."
          footer={
            <>
              <DialogClose asChild>
                <Button variant="ghost">Cancel</Button>
              </DialogClose>
              <Button variant="primary" loading={busy === "known"} disabled={busy !== null || !note.trim()} onClick={() => void send("known")}>
                Mark known
              </Button>
            </>
          }
        >
          <Field label="Why it's known" hint="Shown on the alert with your name.">
            {(fid, d) => <Textarea id={fid} aria-describedby={d} rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Client approved a push week" />}
          </Field>
          <Field label="Remind me again in" hint={`If it's still there on ${remindDay(days)}, it comes back to Open and the AM is reminded. From the 2nd reminder, the escalation contacts are tagged too.`}>
            {() => (
              <Segmented
                label="Remind me again in"
                items={REMIND_DAYS.map((d) => ({ label: d === 1 ? "1 day" : `${d} days`, current: days === d, onSelect: () => setDays(d) }))}
              />
            )}
          </Field>
          {error && <Notice tone="critical" role="alert">{error}</Notice>}
        </Dialog>
      )}
      <Button size="sm" loading={busy === "resolve"} disabled={!canEdit || busy !== null} title={canEdit ? "Close it now. If the issue is still there on the next load, a new alert opens." : NOT_ALLOWED} onClick={() => void send("resolve")}>
        Resolve
      </Button>
    </span>
  );
}

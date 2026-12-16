"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Dialog, DialogClose, Field, Notice, Textarea, useToast } from "@/components/ui";
import styles from "./alerts.module.css";

const NOT_ALLOWED = "Editors and Admins can mark alerts known or resolve them";

/**
 * An alert's two actions, as in the prototype (Alerts log and the client's Activity tab):
 * Mark known (open alerts only; needs a note; stays open but stops repeating each morning)
 * and Resolve (closes it now).
 */
export function AlertActions({ id, alertRef, status, canEdit }: { id: number; alertRef: string; status: "open" | "known"; canEdit: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"known" | "resolve" | null>(null);

  const send = async (what: "known" | "resolve") => {
    setBusy(what);
    setError(null);
    const res = await fetch(`/api/alerts/${what}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(what === "known" ? { id, note } : { id }),
    });
    setBusy(null);
    const msg = !res.ok ? (((await res.json().catch(() => ({}))) as { error?: string }).error ?? "That didn't save. Try again.") : null;
    if (msg) {
      if (what === "known") setError(msg);
      else toast(msg, "critical");
      return;
    }
    setOpen(false);
    setNote("");
    toast(what === "known" ? `${alertRef} marked known` : `${alertRef} resolved`);
    router.refresh();
  };

  return (
    <span className={styles.actionsInner} onClick={(e) => e.stopPropagation()}>
      {status === "open" && (
        <Dialog
          open={open}
          onOpenChange={setOpen}
          trigger={
            <Button variant="ghost" size="sm" disabled={!canEdit} title={canEdit ? "Stays open, but stops repeating each morning until its status changes" : NOT_ALLOWED}>
              Mark known
            </Button>
          }
          title={`Mark ${alertRef} known`}
          description="It stays open with your note, but stops repeating each morning and leaves the 9:00 summary. If its status changes, a new alert speaks up."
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
          <Field label="Note" hint="Shown on the alert with your name.">
            {(fid, d) => <Textarea id={fid} aria-describedby={d} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Client approved a push week" />}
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

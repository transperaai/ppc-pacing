"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BellOff } from "lucide-react";
import { Button, Dialog, DialogClose, Field, Input, Notice, Textarea, useToast } from "@/components/ui";

/** Mute a client's alerts until a date (app only, F-04). HubSpot is not changed. */
export function MuteDialog({ clientId, name, current, today }: { clientId: string; name: string; current: string | null; today: string }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [until, setUntil] = useState(current ?? "");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"save" | "clear" | null>(null);

  const send = async (clear: boolean) => {
    setBusy(clear ? "clear" : "save");
    setError(null);
    const res = await fetch("/api/clients/mute", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ clientId, until: clear ? null : until || null, reason }),
    });
    setBusy(null);
    if (!res.ok) return setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "That didn't save. Try again.");
    setOpen(false);
    setReason("");
    toast(clear ? "Alerts unmuted" : "Alerts muted");
    router.refresh();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      trigger={<Button icon={<BellOff size={14} />}>{current ? "Change mute" : "Mute alerts"}</Button>}
      title={`Mute alerts for ${name}`}
      description="For a short break without changing HubSpot. Pacing carries on; alerts stay quiet up to and including the date, then start again on their own. Logged on Change log."
      footer={
        <>
          {current && (
            <Button variant="ghost" loading={busy === "clear"} disabled={busy !== null || !reason.trim()} onClick={() => void send(true)}>
              Unmute now
            </Button>
          )}
          <DialogClose asChild>
            <Button variant="ghost">Cancel</Button>
          </DialogClose>
          <Button variant="primary" loading={busy === "save"} disabled={busy !== null || !until || !reason.trim()} onClick={() => void send(false)}>
            Mute
          </Button>
        </>
      }
    >
      <Field label="Mute until" hint="Alerts start again the day after.">
        {(id, d) => <Input id={id} aria-describedby={d} type="date" min={today} value={until} onChange={(e) => setUntil(e.target.value)} />}
      </Field>
      <Field label="Why" hint="Shown on Change log with your name.">
        {(id, d) => <Textarea id={id} aria-describedby={d} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Site down for a rebuild until Thursday" />}
      </Field>
      {error && <Notice tone="critical" role="alert">{error}</Notice>}
    </Dialog>
  );
}

"use client";
import { Power } from "lucide-react";
import { useState } from "react";
import { Button, Dialog, DialogClose, Notice } from "@/components/ui";
import styles from "./paused.module.css";

/** Only shown to the named approver. Switching on is final: the app runs again and everyone signs in. */
export function SwitchBackOn() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async () => {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/system/resume", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    setBusy(false);
    if (!res.ok) return setError(body.error ?? "That didn't work. Try again.");
    window.location.href = "/system-health";
  };
  return (
    <div className={styles.actions}>
      <p className={styles.keyText}>You&apos;re the approver. Before switching back on, do the keys marked &quot;Do by hand&quot; if they may have leaked.</p>
      {error && <Notice tone="critical" role="alert">{error}</Notice>}
      <Dialog
        title="Switch Pacing back on?"
        description="The app runs again: the morning load, the HubSpot sync and alerts start on their next schedule. The AI key is enabled again. Everyone signs in again."
        trigger={<Button variant="primary" icon={<Power size={16} />}>Switch back on</Button>}
        footer={
          <>
            <DialogClose asChild><Button>Cancel</Button></DialogClose>
            <Button variant="primary" loading={busy} onClick={() => void go()}>Switch back on</Button>
          </>
        }
      />
    </div>
  );
}

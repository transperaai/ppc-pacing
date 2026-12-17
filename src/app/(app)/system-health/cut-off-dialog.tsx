"use client";
import { Power } from "lucide-react";
import { useState } from "react";
import { Button, Dialog, DialogClose, Field, Input, Notice } from "@/components/ui";
import { CUT_OFF_KEYS, CUT_OFF_PHRASE, isCutOffPhrase } from "@/lib/cut-off";
import styles from "./health.module.css";

/** The emergency cut-off (F-28). Serious on purpose: you type CUT OFF, and it can't be undone from here. */
export function CutOffDialog({ approvers, testMode }: { approvers: string[]; testMode: boolean }) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async () => {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/system/cut-off", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ phrase: typed }) }).catch(() => null);
    const body = (await res?.json().catch(() => ({}))) as { error?: string; drill?: boolean } | undefined;
    if (!res || !res.ok) {
      setBusy(false);
      return setError(body?.error ?? "That didn't work. Try again.");
    }
    // Live: everyone is signed out, this person too, and the next page is "paused".
    // Test mode: a drill, so only this person sees the paused page.
    window.location.href = body?.drill ? "/paused?drill=1" : "/paused";
  };
  return (
    <Dialog
      size="wide"
      onOpenChange={(o) => { if (!o) { setTyped(""); setError(null); } }}
      title="Cut off the system"
      description="For an emergency: a leaked key, runaway spend, or the app doing something it shouldn't."
      trigger={<Button variant="danger" icon={<Power size={16} />}>Cut off system</Button>}
      footer={
        <>
          <DialogClose asChild><Button>Cancel</Button></DialogClose>
          <Button variant="danger" loading={busy} disabled={!isCutOffPhrase(typed)} onClick={() => void go()}>Cut off now</Button>
        </>
      }
    >
      <div className={styles.dialogStack}>
        <ul className={styles.list}>
          <li>The app pauses at once: every page shows &quot;paused&quot;, and no load, HubSpot sync or alert runs.</li>
          <li>Everyone is signed out, you included.</li>
          <li>
            Keys a program can disable are disabled ({CUT_OFF_KEYS.filter((k) => k.how === "program").map((k) => k.key).join(", ")}). The rest are listed on the paused page with the steps to do by hand.
          </li>
          <li>Only {approvers.join(", ")} can switch it back on.</li>
        </ul>
        {testMode && <Notice tone="info">Test mode is on, so this is a drill: nothing is paused and nobody is signed out. The keys are handled by fake responses, the test channel gets a drill alert, and only you see the paused page.</Notice>}
        {error && <Notice tone="critical" role="alert">{error}</Notice>}
        <Field label={`Type ${CUT_OFF_PHRASE} to confirm`}>
          {(id) => <Input id={id} autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={CUT_OFF_PHRASE} />}
        </Field>
      </div>
    </Dialog>
  );
}

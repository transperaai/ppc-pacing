"use client";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Link2Off, RefreshCw } from "lucide-react";
import styles from "../clients.module.css";
import { Button, DetailList, Dialog, DialogClose, Field, Notice, Select, TaskRow, Textarea, useToast } from "@/components/ui";
import { formatDay } from "@/lib/format";
import { IGNORE_DAYS } from "@/lib/linking";

// The Ad accounts tab's buttons (ticket #8). Each posts to its endpoint, which checks
// the role on the server, then confirms with a toast and refreshes the page.

async function post(url: string, body: unknown): Promise<{ ok: boolean; error?: string; data?: unknown }> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  return res.ok ? { ok: true, data } : { ok: false, error: data.error ?? "That didn't work. Try again." };
}

/** "Check Windsor now" (F-01 step 3): read Windsor's account list straight away instead of waiting for 6:00. */
export function CheckWindsorButton({ disabled }: { disabled?: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    const r = await post("/api/windsor/accounts/check", {});
    setBusy(false);
    if (!r.ok) return toast(r.error!, "critical");
    const d = r.data as { added: number; failed: string[] };
    if (d.failed.length) toast(`Windsor's list couldn't be read for ${d.failed.join(", ")}. The rest is up to date.`, "critical");
    else toast(d.added ? `${d.added} new account${d.added === 1 ? "" : "s"} from Windsor` : "Checked Windsor: nothing new");
    router.refresh();
  };
  return (
    <Button icon={<RefreshCw size={14} />} loading={busy} disabled={disabled} title={disabled ? "Editors and Admins can check Windsor" : undefined} onClick={() => void run()}>
      Check Windsor now
    </Button>
  );
}

export type Choice = { dealId: string; label: string };

/**
 * One account in Needs linking: the suggested channel deal is chosen already, and
 * nothing links until Confirm. Ignore hides it from Unmapped (logged, reversible).
 */
export function LinkTask({
  connector,
  accountId,
  icon,
  title,
  meta,
  hint,
  choices,
  suggested,
  canEdit,
}: {
  connector: string;
  accountId: string;
  icon: ReactNode;
  title: string;
  meta: string;
  hint: ReactNode;
  choices: Choice[];
  suggested: string | null;
  canEdit: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [deal, setDeal] = useState(suggested ?? "");
  const [busy, setBusy] = useState<"link" | "ignore" | null>(null);
  const confirm = async () => {
    if (!deal) return toast("Choose a channel deal first", "critical");
    setBusy("link");
    const r = await post("/api/links/confirm", { connector, accountId, dealId: deal });
    setBusy(null);
    if (!r.ok) return toast(r.error!, "critical");
    toast(`Linked to ${choices.find((c) => c.dealId === deal)?.label}. Spend joins pacing from the next load.`);
    router.refresh();
  };
  const ignore = async () => {
    setBusy("ignore");
    const r = await post("/api/windsor/accounts/ignore", { connector, accountId, ignored: true });
    setBusy(null);
    if (!r.ok) return toast(r.error!, "critical");
    toast(`${title} ignored until ${formatDay(new Date(Date.now() + IGNORE_DAYS * 86_400_000))}. It comes back to Needs linking then.`);
    router.refresh();
  };
  const ro = canEdit ? undefined : "Editors and Admins can link accounts";
  return (
    <TaskRow
      tone={suggested ? "warn" : "info"}
      icon={icon}
      title={title}
      meta={meta}
      hint={hint}
      actions={
        <>
          {choices.length > 0 && (
            <Select size="sm" className={styles.dealPick} aria-label={`Channel deal for ${title}`} value={deal} onChange={(e) => setDeal(e.target.value)} disabled={!canEdit}>
              <option value="">Choose a channel deal</option>
              {choices.map((c) => (
                <option key={c.dealId} value={c.dealId}>{c.label}</option>
              ))}
            </Select>
          )}
          {choices.length > 0 && (
            <Button size="sm" variant={suggested ? "primary" : "secondary"} loading={busy === "link"} disabled={!canEdit || busy !== null} title={ro} onClick={() => void confirm()}>
              Confirm
            </Button>
          )}
          <Button size="sm" variant="ghost" loading={busy === "ignore"} disabled={!canEdit || busy !== null} title={ro ?? `Hide it for ${IGNORE_DAYS} days. It comes back to Needs linking after that.`} onClick={() => void ignore()}>
            Ignore
          </Button>
        </>
      }
    />
  );
}

/** A linked account's Edit panel: its details, and Unlink (with a reason, logged). */
export function AccountEdit({
  connector,
  accountId,
  name,
  details,
  canEdit,
}: {
  connector: string;
  accountId: string;
  name: string;
  details: { label: string; value: ReactNode }[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const unlink = async () => {
    setBusy(true);
    setError(null);
    const r = await post("/api/links/unlink", { connector, accountId, reason });
    setBusy(false);
    if (!r.ok) return setError(r.error!);
    setOpen(false);
    setReason("");
    toast(`${name} unlinked. It's back in Needs linking.`);
    router.refresh();
  };
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      trigger={<Button size="sm">Edit</Button>}
      title={name}
      description="A Windsor ad account linked to a client's channel deal. Links live in the app only; nothing is written to HubSpot or Windsor."
      footer={
        <>
          <DialogClose asChild>
            <Button variant="ghost">Close</Button>
          </DialogClose>
          {canEdit && (
            <Button variant="danger" icon={<Link2Off size={14} />} loading={busy} disabled={busy || !reason.trim()} onClick={() => void unlink()}>
              Unlink
            </Button>
          )}
        </>
      }
    >
      <DetailList items={details} />
      {canEdit && (
        <Field label="Why unlink it" hint="Shown on Change log with your name. Figures already loaded stay with the client; new spend stops counting.">
          {(id, d) => <Textarea id={id} aria-describedby={d} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Wrong client: this is the NZ business" />}
        </Field>
      )}
      {error && <Notice tone="critical" role="alert">{error}</Notice>}
    </Dialog>
  );
}

/** Put an ignored account back on Needs linking. */
export function StopIgnoring({ connector, accountId, name, canEdit }: { connector: string; accountId: string; name: string; canEdit: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    const r = await post("/api/windsor/accounts/ignore", { connector, accountId, ignored: false });
    setBusy(false);
    if (!r.ok) return toast(r.error!, "critical");
    toast(`${name} is back in Needs linking`);
    router.refresh();
  };
  return (
    <Button size="sm" loading={busy} disabled={!canEdit || busy} title={canEdit ? undefined : "Editors and Admins can change this"} onClick={() => void run()}>
      Stop ignoring
    </Button>
  );
}

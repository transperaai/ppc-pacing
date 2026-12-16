"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, DetailList, Dialog, DialogClose, Notice, useToast } from "@/components/ui";

export type ChangeView = {
  id: number;
  when: string;
  who: string;
  source: string;
  what: string;
  where: string;
  action: "changed" | "removed" | "restored";
  before: string;
  after: string;
  reason: string;
  restorable: boolean;
  restoredNote: string | null;
};

function useRestore(id: number, what: string, before: string) {
  const router = useRouter();
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const restore = async () => {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/change-log/${id}/restore`, { method: "POST" });
    setBusy(false);
    if (!res.ok) {
      const msg = ((await res.json().catch(() => ({}))) as { error?: string }).error ?? "That didn't restore. Try again.";
      setError(msg);
      toast(msg, "critical");
      return false;
    }
    toast(`Restored ${what} to ${before}`);
    router.refresh();
    return true;
  };
  return { restore, error, busy };
}

/** One click: puts back the value from before this change (F-22). */
export function RestoreButton({ change: c }: { change: ChangeView }) {
  const { restore, busy } = useRestore(c.id, c.what, c.before);
  return (
    <Button size="sm" loading={busy} onClick={() => void restore()} title="Put back the value from before this change">
      Restore
    </Button>
  );
}

export function ChangeDetails({ change: c, canRestore }: { change: ChangeView; canRestore: boolean }) {
  const [open, setOpen] = useState(false);
  const { restore, error, busy } = useRestore(c.id, c.what, c.before);
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      trigger={<Button size="sm" variant="ghost">Details</Button>}
      title={`${c.action === "restored" ? "Restored: " : ""}${c.what}`}
      footer={
        <>
          {canRestore && c.restorable && (
            <Button
              loading={busy}
              onClick={async () => {
                if (await restore()) setOpen(false);
              }}
            >
              Restore {c.before}
            </Button>
          )}
          <DialogClose asChild>
            <Button variant="primary">Close</Button>
          </DialogClose>
        </>
      }
    >
      <DetailList
        items={[
          { label: "Where", value: c.where },
          { label: "Before", value: c.before },
          { label: "After", value: <strong>{c.after}</strong> },
          { label: "Why", value: c.reason },
          { label: "Who", value: c.who },
          { label: "When", value: c.when },
          { label: "Source", value: c.source },
        ]}
      />
      {c.restoredNote && <Notice tone="neutral">{c.restoredNote}.</Notice>}
      {error && <Notice tone="critical" role="alert">{error}</Notice>}
    </Dialog>
  );
}

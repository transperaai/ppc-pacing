"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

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

function useRestore(id: number) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const restore = async () => {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/change-log/${id}/restore`, { method: "POST" });
    setBusy(false);
    if (!res.ok) {
      setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "That did not work. Try again.");
      return false;
    }
    router.refresh();
    return true;
  };
  return { restore, error, busy };
}

/** One click: puts back the value from before this change (F-22). */
export function RestoreButton({ id }: { id: number }) {
  const { restore, error, busy } = useRestore(id);
  return (
    <>
      <button type="button" disabled={busy} onClick={() => void restore()} title="Put back the value from before this change">
        Restore
      </button>
      {error && <span className="error" role="alert">{error}</span>}
    </>
  );
}

export function ChangeDetails({ change: c, canRestore }: { change: ChangeView; canRestore: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { restore, error, busy } = useRestore(c.id);
  return (
    <>
      <button type="button" onClick={() => ref.current?.showModal()}>Details</button>
      <dialog ref={ref} aria-label="Change details">
        <h2 style={{ marginTop: 0, fontSize: 18 }}>
          {c.action === "restored" ? "Restored: " : ""}{c.what}
        </h2>
        <dl className="pairs">
          <dt>Where</dt><dd>{c.where}</dd>
          <dt>Before</dt><dd>{c.before}</dd>
          <dt>After</dt><dd><strong>{c.after}</strong></dd>
          <dt>Why</dt><dd>{c.reason}</dd>
          <dt>Who</dt><dd>{c.who}</dd>
          <dt>When</dt><dd>{c.when}</dd>
          <dt>Source</dt><dd>{c.source}</dd>
        </dl>
        {c.restoredNote && <p className="muted">{c.restoredNote}.</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row">
          {canRestore && c.restorable && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                if (await restore()) ref.current?.close();
              }}
            >
              Restore {c.before}
            </button>
          )}
          <button type="button" className="primary" onClick={() => ref.current?.close()}>Close</button>
        </div>
      </dialog>
    </>
  );
}

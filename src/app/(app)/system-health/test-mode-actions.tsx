"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

type Action = { label: string; url: string; body?: unknown; primary?: boolean };

/** Buttons that run something in test mode and refresh the page to show what happened. */
export function TestModeButtons({ actions }: { actions: Action[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async (a: Action) => {
    setBusy(a.label);
    setError(null);
    const res = await fetch(a.url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(a.body ?? {}),
    });
    setBusy(null);
    if (!res.ok) setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "That did not work.");
    router.refresh();
  };
  return (
    <div className="row">
      {actions.map((a) => (
        <button key={a.label} type="button" className={a.primary ? "primary" : undefined} disabled={busy !== null} onClick={() => void run(a)}>
          {busy === a.label ? "Working…" : a.label}
        </button>
      ))}
      {error && <span className="error" role="alert">{error}</span>}
    </div>
  );
}

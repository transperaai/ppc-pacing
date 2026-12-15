"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

/** Run the practice load on fake data, with a normal or an empty response (F-25). */
export function TestLoadButtons() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (response: "normal" | "empty") => {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/runs/test-load", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ response }),
    });
    setBusy(false);
    if (!res.ok) setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "That did not work.");
    router.refresh();
  };
  return (
    <div className="row">
      <button type="button" disabled={busy} onClick={() => void run("normal")}>Run test load (fake data)</button>
      <button type="button" disabled={busy} onClick={() => void run("empty")}>Run test load (empty response)</button>
      {error && <span className="error" role="alert">{error}</span>}
    </div>
  );
}

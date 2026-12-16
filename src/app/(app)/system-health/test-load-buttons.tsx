"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, useToast } from "@/components/ui";

/** Run the practice load on fake data, with a normal or an empty response (F-25). */
export function TestLoadButtons() {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<"normal" | "empty" | null>(null);
  const run = async (response: "normal" | "empty") => {
    setBusy(response);
    const res = await fetch("/api/runs/test-load", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ response }),
    });
    setBusy(null);
    if (!res.ok) toast(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "The test load didn't start. Try again.", "critical");
    else toast(response === "normal" ? "Test load finished" : "Test load with an empty response finished");
    router.refresh();
  };
  return (
    <div style={{ display: "flex", flexWrap: "nowrap", flex: "none", gap: "var(--space-2)" }}>
      <Button size="sm" loading={busy === "normal"} disabled={busy !== null} onClick={() => void run("normal")}>Run test load (fake data)</Button>
      <Button size="sm" loading={busy === "empty"} disabled={busy !== null} onClick={() => void run("empty")}>Run test load (empty response)</Button>
    </div>
  );
}

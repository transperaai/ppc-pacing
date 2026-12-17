"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button, useToast } from "@/components/ui";

/** Retry a budget save HubSpot refused (F-09). */
export function RetryWrite({ editId, size = "sm" }: { editId: number; size?: "sm" | "md" }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      size={size}
      icon={<RefreshCw size={14} />}
      loading={busy}
      onClick={async () => {
        setBusy(true);
        const res = await fetch("/api/budget/retry", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ editId }) });
        const out = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
        setBusy(false);
        toast(res.ok ? (out.message ?? "Written to HubSpot") : (out.error ?? out.message ?? "HubSpot still didn't save it."), res.ok ? "success" : "critical");
        router.refresh();
      }}
    >
      Retry
    </Button>
  );
}

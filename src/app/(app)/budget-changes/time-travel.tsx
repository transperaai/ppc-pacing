"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FastForward } from "lucide-react";
import { Button, Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger, useToast } from "@/components/ui";

/**
 * Test mode only (the prototype's "Demo" panel on Budget changes): move every waiting HubSpot
 * change forward in time, then run the escalation check, to see the 24-hour escalation and the
 * 3-day reminders without waiting.
 */
export function TimeTravel() {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const go = async (hours: number) => {
    setBusy(true);
    const res = await fetch("/api/test-mode/hubspot", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "time_travel", hours }) });
    const out = (await res.json().catch(() => ({}))) as { escalated?: number; reminded?: number; error?: string };
    setBusy(false);
    if (!res.ok) return toast(out.error ?? "That didn't work.", "critical");
    const did = [out.escalated ? `${out.escalated} escalated` : "", out.reminded ? `${out.reminded} reminded` : ""].filter(Boolean).join(", ");
    toast(`Moved ${hours / 24} day${hours === 24 ? "" : "s"} on. ${did ? `${did[0].toUpperCase()}${did.slice(1)} in Slack (#budget-alerts).` : "Nothing was due yet."}`, "info");
    router.refresh();
  };
  return (
    <Menu>
      <MenuTrigger asChild>
        <Button variant="ghost" icon={<FastForward size={16} />} loading={busy}>Time travel</Button>
      </MenuTrigger>
      <MenuContent align="end">
        <MenuLabel>Test mode: waiting changes get older</MenuLabel>
        <MenuItem onSelect={() => void go(24)}>Move forward 1 day</MenuItem>
        <MenuItem onSelect={() => void go(72)}>Move forward 3 days</MenuItem>
      </MenuContent>
    </Menu>
  );
}

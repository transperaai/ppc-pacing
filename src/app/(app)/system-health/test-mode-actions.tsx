"use client";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button, useToast, type ButtonVariant } from "@/components/ui";
import styles from "./health.module.css";

type Action = { label: string; url: string; body?: unknown; variant?: ButtonVariant; icon?: ReactNode; /** Toast once it has run, in the past tense. */ done: string };

/** Buttons that run something, confirm it with a toast (the answer's own `message` if it has one) and refresh the page to show what happened. */
export function TestModeButtons({ actions, size = "sm" }: { actions: Action[]; size?: "sm" | "md" }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (a: Action) => {
    setBusy(a.label);
    const res = await fetch(a.url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(a.body ?? {}),
    });
    setBusy(null);
    const body = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
    if (!res.ok) toast(body.error ?? "That didn't work. Try again.", "critical");
    else toast(body.message ?? a.done);
    router.refresh();
  };
  return (
    <div className={styles.testButtons}>
      {actions.map((a) => (
        <Button
          key={a.label}
          size={size}
          variant={a.variant ?? "secondary"}
          icon={a.icon}
          loading={busy === a.label}
          disabled={busy !== null}
          onClick={() => void run(a)}
        >
          {a.label}
        </Button>
      ))}
    </div>
  );
}

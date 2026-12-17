"use client";
import Link from "next/link";
import { useEffect, useState, type ComponentProps } from "react";
import { Button, buttonClass, Dialog, DialogClose, Notice } from "@/components/ui";
import styles from "./board.module.css";

export type NoDataItem = { ref: string; clientId: string; clientName: string; label: string; accountManager: string | null; detail: string };

const SEEN_KEY = "ap-no-data-seen";

/**
 * The No data pop-up on the board (F-14, AC-03; Austin's QA on PR 34). A failed load is
 * urgent, so it opens in the middle of the screen as well as the banner. Each
 * person sees each new alert once: "Got it" remembers its reference on this computer, and
 * it only opens again when a new one appears. The banner stays until the data is back.
 * Amber on the alert's first day, red once one has been open over a day (alert colours, 17 Dec).
 */
export function NoDataModal({ alerts, tone = "warn" }: { alerts: NoDataItem[]; tone?: ComponentProps<typeof Notice>["tone"] }) {
  const [open, setOpen] = useState(false);
  const refs = alerts.map((a) => a.ref);

  useEffect(() => {
    let seen: string[] = [];
    try {
      seen = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]");
    } catch {
      seen = [];
    }
    if (refs.some((r) => !seen.includes(r))) setOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refs.join(",")]);

  const acknowledge = (next: boolean) => {
    setOpen(next);
    if (!next) localStorage.setItem(SEEN_KEY, JSON.stringify(refs));
  };

  if (alerts.length === 0) return null;
  const first = alerts[0];
  return (
    <Dialog
      open={open}
      onOpenChange={acknowledge}
      title={alerts.length === 1 ? `No data: ${first.label}` : `No data for ${alerts.length} client channels`}
      description="Windsor's figures failed a check, so they weren't loaded. The numbers you see for these are out of date and nothing is paced on them until the data is back."
      footer={
        <>
          <DialogClose asChild>
            <Button>Got it</Button>
          </DialogClose>
          <Link href={`/clients/${first.clientId}`} className={buttonClass("primary")} onClick={() => acknowledge(false)}>
            Open {first.clientName}
          </Link>
        </>
      }
    >
      <Notice tone={tone} role="alert">
        <ul className={styles.modalList}>
          {alerts.map((a) => (
            <li key={a.ref}>
              <strong>
                {a.ref} · {a.label}
              </strong>{" "}
              · {a.accountManager ? `${a.accountManager} tagged in Slack` : "no AM set"}
              <span className={styles.modalDetail}>{a.detail}</span>
            </li>
          ))}
        </ul>
      </Notice>
      <p className={styles.modalNext}>
        What to do: open the client to see what Windsor sent, then check the account&apos;s connection in Windsor. The alert closes on its own at the next good load.
      </p>
    </Dialog>
  );
}

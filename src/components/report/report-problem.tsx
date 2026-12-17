"use client";
import { LifeBuoy } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button, DetailList, Dialog, DialogClose, Field, Input, Notice } from "@/components/ui";
import { formatWhen } from "@/lib/format";
import { REPORT_MAX_LENGTH, RECENT_ERROR_MINUTES, type RecentError } from "@/lib/problem-report";
import { readRecentErrors } from "./recent-errors";
import styles from "./report.module.css";

type Props = { name: string; version: string; fromSlack?: boolean };

/** Where the person is: the page's heading and its path. */
function currentPage() {
  // The heading's own words, without the status pills inside it (e.g. "Aussie Buckets", not "Aussie Buckets Active 2 open alerts").
  const ownText = (el: Element | null | undefined): string => {
    if (!el) return "";
    const own = [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent ?? "").join(" ").trim();
    return own || ownText(el.firstElementChild) || (el.textContent ?? "");
  };
  const heading = ownText(document.querySelector("main h1")).replace(/\s+/g, " ").trim() || document.title || null;
  return { url: window.location.href, title: heading, path: `${window.location.pathname}${window.location.search}` };
}

function errorsLine(errors: RecentError[]) {
  const recent = errors.filter((e) => Date.now() - Date.parse(e.at) < RECENT_ERROR_MINUTES * 60_000);
  if (!recent.length) return "None on this page";
  return `${recent.length}: ${recent.map((e) => e.message).join("; ")}`;
}

/** The form itself: one line, the details it adds, and the REQ reference once sent. */
export function ReportForm({ name, version, fromSlack, onDone, actions }: Props & { onDone?: () => void; actions?: (send: ReactNode) => ReactNode }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [page] = useState(() => (typeof window === "undefined" ? { url: "", title: null, path: "" } : currentPage()));
  const [errors] = useState(() => (typeof window === "undefined" ? [] : readRecentErrors()));
  const [now] = useState(() => new Date().toISOString());

  const send = async () => {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/problems", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message, pageUrl: page.url, pageTitle: fromSlack ? null : page.title, recentErrors: fromSlack ? [] : errors, fromSlack: !!fromSlack }),
    }).catch(() => null);
    const body = (await res?.json().catch(() => ({}))) as { error?: string; message?: string; ref?: string } | undefined;
    setBusy(false);
    if (!res || !res.ok) return setError(body?.error ?? "That didn't send. Try again.");
    setSent(body?.message ?? `Thanks. Your reference is ${body?.ref}.`);
  };

  if (sent)
    return (
      <div className={styles.form}>
        <Notice tone="success" role="status">{sent} The team has it in the alerts channel.</Notice>
        {onDone && (
          <div className={styles.foot}>
            <Button variant="primary" onClick={onDone}>Done</Button>
          </div>
        )}
      </div>
    );

  const sendButton = (
    <Button variant="primary" loading={busy} disabled={!message.trim()} onClick={() => void send()}>
      Send report
    </Button>
  );
  return (
    <form className={styles.form} onSubmit={(e) => { e.preventDefault(); if (message.trim()) void send(); }}>
      <Field label="What went wrong?" hint="One line is enough." error={error}>
        {(id, describedBy) => (
          <Input id={id} aria-describedby={describedBy} autoFocus maxLength={REPORT_MAX_LENGTH} placeholder="e.g. numbers look off" value={message} onChange={(e) => setMessage(e.target.value)} />
        )}
      </Field>
      <div>
        <p className={styles.addsTitle}>We add these for you</p>
        <DetailList
          items={[
            { label: "You", value: name },
            { label: "Page", value: fromSlack ? "From the Slack link" : page.title ? `${page.title} (${page.path})` : page.path },
            { label: "Time", value: formatWhen(now) },
            { label: "Version", value: version },
            { label: "Recent errors", value: fromSlack ? "None (not on a page)" : errorsLine(errors) },
          ]}
        />
      </div>
      {actions ? actions(sendButton) : <div className={styles.foot}>{sendButton}</div>}
    </form>
  );
}

/** "Report a problem" in the top bar of every page (F-26). */
export function ReportProblem(props: Props) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(0);
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => { setOpen(o); if (o) setKey((k) => k + 1); }}
      size="wide"
      title="Report a problem"
      description="Tell us in one line. You'll get a reference straight away."
      trigger={
        <Button variant="ghost" size="sm" icon={<LifeBuoy size={16} />} aria-label="Report a problem">
          <span className={styles.label}>Report a problem</span>
        </Button>
      }
    >
      <ReportForm
        key={key}
        {...props}
        onDone={() => setOpen(false)}
        actions={(send) => (
          <div className={styles.foot}>
            <DialogClose asChild><Button>Cancel</Button></DialogClose>
            {send}
          </div>
        )}
      />
    </Dialog>
  );
}

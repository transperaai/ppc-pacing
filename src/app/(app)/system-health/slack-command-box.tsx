"use client";
import { useState, type FormEvent } from "react";
import { Send } from "lucide-react";
import { Button, Input, useToast } from "@/components/ui";
import { SlackText } from "./slack-text";
import styles from "./health.module.css";

/** The prototype's suggestions under its Slack command box, on the seeded clients. */
const TRY = ["/pacing", "/pacing aussie bukets", "/pacing wendlley", "/performance leaselab", "/pacing refresh MUJI", "/pacing ask which of Shrishti's clients are overspending?", "/pacing set muji budget 6000"];

type Exchange = { id: number; command: string; reply: string };

/**
 * Ticket #20, test mode: type a Slack command as you would in Slack and see the answer Slack would
 * show you (only you see it). Runs the same code as Slack's own; the answer also lands in the Slack test log.
 */
export function SlackCommandBox() {
  const toast = useToast();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<Exchange[]>([]);
  const run = async (typed: string) => {
    const t = typed.trim();
    if (!t) return;
    setText(t);
    setBusy(true);
    const res = await fetch("/api/test-mode/slack-command", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: t }) });
    setBusy(false);
    const body = (await res.json().catch(() => ({}))) as { error?: string; command?: string; reply?: string };
    if (!res.ok || !body.reply) return toast(body.error ?? "That didn't work. Try again.", "critical");
    setLog((l) => [...l, { id: Date.now(), command: body.command ?? t, reply: body.reply! }]);
    setText("");
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(text);
  };
  return (
    <div className={styles.slackList}>
      {log.map((x) => (
        <div key={x.id} className={styles.slackList}>
          <div>
            <div className={styles.slackMeta}>You typed</div>
            <pre className={styles.slack}>
              <code>{x.command}</code>
            </pre>
          </div>
          <div className={styles.slackReply}>
            <div className={styles.slackMeta}>PPC Pacing · only you can see this</div>
            <pre className={styles.slack}>
              <SlackText text={x.reply} />
            </pre>
          </div>
        </div>
      ))}
      <form className={styles.commandForm} onSubmit={submit} autoComplete="off">
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Message #ppc-pacing-test, try /pacing" aria-label="Slack command" maxLength={300} />
        <Button type="submit" variant="primary" icon={<Send size={14} />} loading={busy} disabled={!text.trim()}>
          Send
        </Button>
      </form>
      <div className={styles.testButtons}>
        {TRY.map((c) => (
          <Button key={c} size="sm" variant="ghost" disabled={busy} onClick={() => void run(c)}>
            {c}
          </Button>
        ))}
      </div>
    </div>
  );
}

"use client";
import { useState } from "react";
import { Button, Field, Input } from "@/components/ui";
import { normaliseSlackId, SLACK_MEMBER_ID, SLACK_PROMPT_SKIP_COOKIE, SLACK_PROMPT_SKIP_DAYS } from "@/lib/slack-link";
import styles from "./welcome.module.css";

/** Paste the member ID and link it, or skip for a week. Either way they go on to the pacing board. */
export function LinkSlackForm({ initial }: { initial: string }) {
  const [value, setValue] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = normaliseSlackId(value);
    if (!SLACK_MEMBER_ID.test(id)) return setError("That doesn't look like a Slack member ID. It starts with U and is about 11 letters and numbers, like U04ABCDE123.");
    setBusy(true);
    setError(null);
    const res = await fetch("/api/me/slack", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ slackUserId: id }) });
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setBusy(false);
      return setError(body.error ?? "That didn't save. Try again.");
    }
    window.location.href = "/";
  };

  const skip = () => {
    document.cookie = `${SLACK_PROMPT_SKIP_COOKIE}=1; path=/; max-age=${SLACK_PROMPT_SKIP_DAYS * 86400}; samesite=lax`;
    window.location.href = "/";
  };

  return (
    <form className={styles.form} onSubmit={(e) => void submit(e)} noValidate>
      <Field label="Slack member ID" hint="Starts with U, like U04ABCDE123." error={error ?? undefined}>
        {(id, noteId) => (
          <Input
            id={id}
            aria-describedby={noteId}
            aria-invalid={!!error || undefined}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="U04ABCDE123"
            autoComplete="off"
            spellCheck={false}
            autoFocus
          />
        )}
      </Field>
      <div className={styles.actions}>
        <Button variant="primary" type="submit" full loading={busy}>Link Slack</Button>
        <Button variant="ghost" full onClick={skip} disabled={busy}>Skip for now</Button>
      </div>
    </form>
  );
}

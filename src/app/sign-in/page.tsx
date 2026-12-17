import { REFUSAL_MESSAGES, type RefusalReason } from "@/lib/auth/sign-in-policy";
import { Button, Notice } from "@/components/ui";
import { TestModeBanner } from "@/components/test-mode-banner";
import { supabaseDeps } from "@/server/supabase-deps";
import styles from "./sign-in.module.css";

export const dynamic = "force-dynamic";

const MESSAGES: Record<string, string> = {
  ...REFUSAL_MESSAGES,
  signed_out: "You have been signed out.",
  failed: "Sign-in did not finish. Try again.",
  cut_off: "Everyone was signed out by the emergency cut-off. Sign in again.",
};

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const message = error ? (MESSAGES[error as RefusalReason] ?? MESSAGES.failed) : null;
  const testMode = await (await supabaseDeps()).testMode();
  return (
    <>
      {testMode && <TestModeBanner />}
      <div className={styles.page}>
        <main className={styles.card}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/aperitif-logo.svg" alt="Aperitif" className={styles.logo} />
          <h1 className={styles.title}>Sign in to Pacing</h1>
          <p className={styles.text}>Use your Aperitif Google account.</p>
          {message && (
            <Notice tone={error === "signed_out" ? "neutral" : "critical"} role="alert">
              {message}
            </Notice>
          )}
          <form action="/auth/google" method="post" className={styles.form}>
            <Button variant="primary" type="submit" full icon={<span className={styles.gWrap}><GoogleMark /></span>}>
              Sign in with Google
            </Button>
          </form>
        </main>
        <p className={styles.foot}>PPC pacing for the Aperitif team</p>
      </div>
    </>
  );
}

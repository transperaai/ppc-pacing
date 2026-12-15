import { REFUSAL_MESSAGES, type RefusalReason } from "@/lib/auth/sign-in-policy";

const MESSAGES: Record<string, string> = {
  ...REFUSAL_MESSAGES,
  signed_out: "You have been signed out.",
  failed: "Sign-in did not finish. Try again.",
};

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const message = error ? (MESSAGES[error as RefusalReason] ?? MESSAGES.failed) : null;
  return (
    <div className="center">
      <div className="card" style={{ width: 360, textAlign: "center" }}>
        <h1 style={{ fontSize: 22 }}>PPC Pacing</h1>
        <p className="empty">Sign in with your Aperitif Google account.</p>
        {message && <p className={error === "signed_out" ? "empty" : "error"} role="alert">{message}</p>}
        <form action="/auth/google" method="post">
          <button className="primary" type="submit">Sign in with Google</button>
        </form>
      </div>
    </div>
  );
}

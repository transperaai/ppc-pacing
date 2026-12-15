import type { Role } from "./permissions";

export type ExistingUser = { role: Role; active: boolean };

export type SignInDecision =
  | { outcome: "allowed"; provision: { role: Role } | null }
  | { outcome: "refused"; reason: RefusalReason };

export type RefusalReason = "not_invited" | "deactivated" | "no_email";

export const REFUSAL_MESSAGES: Record<RefusalReason, string> = {
  not_invited: "Ask an Admin to invite you.",
  deactivated: "Your access has been switched off. Ask an Admin if you need it back.",
  no_email: "Google did not share an email address. Try again with your work account.",
};

/**
 * Decide whether a Google account may sign in.
 * - A known user (invited, or signed in before) gets in only while active.
 * - An unknown user gets in only on an allowed domain, and is created as a Viewer.
 * The domain match is exact: subdomains and look-alikes are refused.
 */
export function decideSignIn(input: {
  email: string;
  allowedDomains: readonly string[];
  existing: ExistingUser | null;
}): SignInDecision {
  const email = input.email.trim().toLowerCase();
  if (!email) return { outcome: "refused", reason: "no_email" };

  if (input.existing) {
    return input.existing.active
      ? { outcome: "allowed", provision: null }
      : { outcome: "refused", reason: "deactivated" };
  }

  const domain = email.slice(email.lastIndexOf("@") + 1);
  const onAllowedDomain = input.allowedDomains.some((d) => d.trim().toLowerCase() === domain);
  return onAllowedDomain
    ? { outcome: "allowed", provision: { role: "viewer" } }
    : { outcome: "refused", reason: "not_invited" };
}

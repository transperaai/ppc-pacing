import { decideSignIn, type RefusalReason } from "@/lib/auth/sign-in-policy";
import type { Deps } from "../deps";

export type GoogleIdentity = { id: string; email: string; name?: string | null };

/**
 * Run after Supabase finishes the Google OAuth exchange.
 * Allowed: links or creates the Team row and logs "sign_in".
 * Refused: ends the Supabase session at once (bans or removes the auth user) and logs "refused" with the reason.
 * bootstrapAdmins (env BOOTSTRAP_ADMIN_EMAILS) lets the first Admin in before anyone can invite.
 */
export async function completeSignIn(
  deps: Deps,
  identity: GoogleIdentity,
  opts: { bootstrapAdmins?: readonly string[] } = {},
): Promise<{ outcome: "allowed" } | { outcome: "refused"; reason: RefusalReason }> {
  const email = (identity.email ?? "").trim().toLowerCase();
  const existing = email ? await deps.users.findByEmail(email) : null;
  const isBootstrapAdmin = (opts.bootstrapAdmins ?? []).some((e) => e.trim().toLowerCase() === email);

  const decision =
    !existing && isBootstrapAdmin && email
      ? ({ outcome: "allowed", provision: { role: "admin" } } as const)
      : decideSignIn({ email, allowedDomains: await deps.settings.allowedDomains(), existing });

  if (decision.outcome === "refused") {
    // A known-but-deactivated person keeps their auth user (it is already banned);
    // anyone else's auth user is removed so a later invite starts clean.
    if (existing?.authUserId === identity.id) await deps.authAdmin.revokeSessions(identity.id);
    else await deps.authAdmin.discardAuthUser(identity.id);
    await deps.signInLog.write({ userId: existing?.id ?? null, email, event: "refused", reason: decision.reason });
    return { outcome: "refused", reason: decision.reason };
  }

  let user = existing;
  if (!user) {
    user = await deps.users.insert({ email, role: decision.provision!.role, name: identity.name ?? null, authUserId: identity.id });
  } else if (user.authUserId !== identity.id || (!user.name && identity.name)) {
    user = await deps.users.update(user.id, { authUserId: identity.id, name: user.name ?? identity.name ?? null });
  }
  await deps.signInLog.write({ userId: user.id, email, event: "sign_in" });
  return { outcome: "allowed" };
}

export async function recordSignOut(deps: Deps, authUserId: string): Promise<void> {
  const user = await deps.users.findByAuthUserId(authUserId);
  if (!user) return;
  await deps.signInLog.write({ userId: user.id, email: user.email, event: "sign_out" });
}

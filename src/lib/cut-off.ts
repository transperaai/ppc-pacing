// The emergency cut-off (F-28, maintenance kit A17, AC-13). An Admin types CUT OFF on
// System health: the app is paused (src/proxy.ts checks the flag on every request),
// everyone is signed out, and every key a program can disable is disabled. Keys no
// program can disable are listed here with the manual steps, and in the runbook.
// Only the named approver (env CUTOFF_APPROVER_EMAILS, default Joe Romeo) switches it back on.

export const CUT_OFF_PHRASE = "CUT OFF";

/** Exactly "CUT OFF": capitals, one space, nothing else (surrounding spaces are forgiven). */
export const isCutOffPhrase = (typed: unknown) => typeof typed === "string" && typed.trim() === CUT_OFF_PHRASE;

export const isApprover = (email: string | null | undefined, approvers: readonly string[]) =>
  !!email && approvers.some((a) => a.trim().toLowerCase() === email.trim().toLowerCase());

export type KeyResult = "disabled" | "enabled" | "manual" | "not_set_up" | "failed";

/** What happened to one key at a cut-off or switch-on. */
export type KeyOutcome = { key: string; vendor: string; result: KeyResult; detail: string };

export type KeyPlan = { key: string; vendor: string; how: "program" | "manual"; steps: string };

/**
 * The keys the cut-off covers (maintenance/registers/keys.md). Only OpenRouter can be
 * disabled by a program: Windsor.ai and HubSpot have no API that turns their keys off,
 * so they are done by hand from the runbook (RUNBOOK.md, "Emergency cut-off").
 */
export const CUT_OFF_KEYS: readonly KeyPlan[] = [
  { key: "OpenRouter key (ppc-pacing)", vendor: "OpenRouter", how: "program", steps: "Disabled through OpenRouter's management API; switching back on enables it again." },
  { key: "Windsor.ai API key", vendor: "Windsor.ai", how: "manual", steps: "Windsor.ai → Settings → API key: regenerate it, then put the new key in Vercel (WINDSOR_API_KEY) before switching back on." },
  { key: "HubSpot app token", vendor: "HubSpot", how: "manual", steps: "HubSpot → Settings → Integrations → Private apps → PPC Pacing → Rotate token, then put the new token in Vercel (HUBSPOT_ACCESS_TOKEN)." },
  { key: "Slack bot token", vendor: "Slack", how: "manual", steps: "api.slack.com → Your apps → PPC Pacing → OAuth: revoke and reinstall, then put the new token in Vercel (SLACK_BOT_TOKEN)." },
  { key: "Alert router secret", vendor: "Cloudflare", how: "manual", steps: "Only if it may have leaked: set a new BUILD_SECRET_PPC_PACING in Cloudflare and the same value as ALERT_ROUTER_SECRET in Vercel." },
];

export const KEY_RESULT_LABELS: Record<KeyResult, string> = {
  disabled: "Disabled",
  enabled: "Enabled again",
  manual: "Do by hand",
  not_set_up: "Not set up yet",
  failed: "Couldn't disable",
};

/** The router reference for a cut-off or switch-on, e.g. CUT-1217-0941 (Melbourne time). */
export function cutOffRef(prefix: "CUT" | "ON", at: Date): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Melbourne", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  );
  return `${prefix}-${parts.month}${parts.day}-${parts.hour === "24" ? "00" : parts.hour}${parts.minute}`;
}

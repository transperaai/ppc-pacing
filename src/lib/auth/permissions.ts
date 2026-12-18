// Role table (AC-12, A18). The single source of truth for what each role may
// do. Every write endpoint checks it on the server; hiding buttons is cosmetic.
export const ROLES = ["viewer", "editor", "admin"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  viewer: "Viewer",
  editor: "Editor",
  admin: "Admin",
};

const EDITOR_ACTIONS = [
  "budgets.write",
  "flights.write",
  "clients.write",
  "links.write",
  "kpiTargets.write",
  "alerts.write",
  // Client and channel exceptions on a client's Settings tab (inventory: "Admin (G/B), Editor (C/CC)").
  "clientSettings.write",
  // Settings is read-only for Editors (ticket #22, scenario 2).
  "settings.view",
] as const;

const ADMIN_ONLY_ACTIONS = [
  "settings.write",
  "users.write",
  "systemHealth.view",
  "team.view",
  "jobs.runTest",
  "hubspot.reconcile",
  // Ticket #23: the emergency cut-off. Switching back on also needs the named approver.
  "system.cutOff",
  "system.resume",
] as const;

// Report a problem (F-26): anyone signed in, from any page.
// Link your own Slack member ID (onboarding prompt, 18 Dec): anyone, for themselves only.
const EVERYONE_ACTIONS = ["board.view", "changeLog.view", "problems.report", "profile.slack"] as const;

export type Action =
  | (typeof EDITOR_ACTIONS)[number]
  | (typeof ADMIN_ONLY_ACTIONS)[number]
  | (typeof EVERYONE_ACTIONS)[number];

const ALLOWED: Record<Role, ReadonlySet<Action>> = {
  viewer: new Set<Action>(EVERYONE_ACTIONS),
  editor: new Set<Action>([...EVERYONE_ACTIONS, ...EDITOR_ACTIONS]),
  admin: new Set<Action>([...EVERYONE_ACTIONS, ...EDITOR_ACTIONS, ...ADMIN_ONLY_ACTIONS]),
};

export function can(role: Role, action: Action): boolean {
  return ALLOWED[role].has(action);
}

/** Normal values (global) and size-band values are Admin only; client and channel exceptions are Editor and up. */
export function canSetAt(role: Role, scope: "global" | "size_band" | "client" | "client_channel"): boolean {
  return scope === "client" || scope === "client_channel" ? can(role, "clientSettings.write") : can(role, "settings.write");
}

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

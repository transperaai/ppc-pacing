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
] as const;

const ADMIN_ONLY_ACTIONS = [
  "settings.write",
  "users.write",
  "settings.view",
  "systemHealth.view",
  "team.view",
  "jobs.runTest",
  "hubspot.reconcile",
] as const;

const EVERYONE_ACTIONS = ["board.view", "changeLog.view"] as const;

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

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

import { can, type Action, type Role } from "./permissions";

/** `group` places the item in the sidebar: day-to-day work, or the Admin section. */
export type MenuItem = { href: string; label: string; needs: Action; group: "workspace" | "admin" };

/** Screens built so far. Later tickets add theirs here with the action that gates them. */
export const MENU: MenuItem[] = [
  { href: "/", label: "Pacing board", needs: "board.view", group: "workspace" },
  { href: "/budget-changes", label: "Budget changes", needs: "board.view", group: "workspace" },
  { href: "/winners", label: "Winners", needs: "board.view", group: "workspace" },
  { href: "/clients", label: "Clients & accounts", needs: "board.view", group: "workspace" },
  { href: "/kpi-targets", label: "KPI targets", needs: "board.view", group: "workspace" },
  { href: "/alerts", label: "Alerts log", needs: "board.view", group: "workspace" },
  { href: "/change-log", label: "Change log", needs: "changeLog.view", group: "workspace" },
  { href: "/settings", label: "Settings", needs: "settings.view", group: "admin" },
  { href: "/system-health", label: "System health", needs: "systemHealth.view", group: "admin" },
  { href: "/team", label: "Team", needs: "team.view", group: "admin" },
];

export const menuFor = (role: Role) => MENU.filter((item) => can(role, item.needs));

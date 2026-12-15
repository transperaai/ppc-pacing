import { can, type Action, type Role } from "./permissions";

export type MenuItem = { href: string; label: string; needs: Action };

/** Screens built so far. Later tickets add theirs here with the action that gates them. */
export const MENU: MenuItem[] = [
  { href: "/", label: "Pacing board", needs: "board.view" },
  { href: "/change-log", label: "Change log", needs: "changeLog.view" },
  { href: "/settings", label: "Settings", needs: "settings.view" },
  { href: "/system-health", label: "System health", needs: "systemHealth.view" },
  { href: "/team", label: "Team", needs: "team.view" },
];

export const menuFor = (role: Role) => MENU.filter((item) => can(role, item.needs));

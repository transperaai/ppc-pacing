// AC-12 (roles part): a Viewer, an Editor and an Admin each try to change
// budgets, links, targets, settings and users. Each role can do only what A3
// allows. Expected values come from the agreed role table
// (docs/reference/prototype/docs/PPC-Pacing-Settings-and-Channels.md §13), not
// from the code.
import { describe, expect, it } from "vitest";
import { can } from "@/lib/auth/permissions";

const table = [
  // action                 Viewer  Editor  Admin
  ["budgets.write",          false,  true,   true],
  ["flights.write",          false,  true,   true],
  ["clients.write",          false,  true,   true],
  ["links.write",            false,  true,   true],
  ["kpiTargets.write",       false,  true,   true],
  ["alerts.write",           false,  true,   true],
  ["settings.write",         false,  false,  true],
  ["users.write",            false,  false,  true],
  ["clientSettings.write",   false,  true,   true],
  // Editors open Settings read-only (ticket #22 scenario 2); the inventory gives them C/CC values.
  ["settings.view",          false,  true,   true],
  ["systemHealth.view",      false,  false,  true],
  ["team.view",              false,  false,  true],
  ["board.view",             true,   true,   true],
] as const;

describe("AC-12 role table", () => {
  for (const [action, viewer, editor, admin] of table) {
    it(`${action}: Viewer ${viewer}, Editor ${editor}, Admin ${admin}`, () => {
      expect(can("viewer", action)).toBe(viewer);
      expect(can("editor", action)).toBe(editor);
      expect(can("admin", action)).toBe(admin);
    });
  }
});

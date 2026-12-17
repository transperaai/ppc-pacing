// Ticket #1 QA: "switch a test user Viewer → Editor → Admin and confirm the
// menu changes". Viewers don't see Settings, System health or Team. Editors see
// Settings (read-only, ticket #22 scenario 2) but not System health or Team.
import { describe, expect, it } from "vitest";
import { menuFor } from "@/lib/auth/menu";

const labels = (role: Parameters<typeof menuFor>[0]) => menuFor(role).map((m) => m.label);

describe("menu by role", () => {
  it("Viewer sees the board, Budget changes, Winners, Clients & accounts, KPI targets, Alerts log and Change log but not Settings, System health or Team", () => {
    expect(labels("viewer")).toEqual(["Pacing board", "Budget changes", "Winners", "Clients & accounts", "KPI targets", "Alerts log", "Change log"]);
  });
  it("Editor also sees Settings (read-only), but not System health or Team", () => {
    expect(labels("editor")).toEqual(["Pacing board", "Budget changes", "Winners", "Clients & accounts", "KPI targets", "Alerts log", "Change log", "Settings"]);
  });
  it("Admin sees everything", () => {
    expect(labels("admin")).toEqual(["Pacing board", "Budget changes", "Winners", "Clients & accounts", "KPI targets", "Alerts log", "Change log", "Settings", "System health", "Team"]);
  });
});

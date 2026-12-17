// Ticket #1 QA: "switch a test user Viewer → Editor → Admin and confirm the
// menu changes". Viewers and Editors don't see Settings, System health or Team.
import { describe, expect, it } from "vitest";
import { menuFor } from "@/lib/auth/menu";

const labels = (role: Parameters<typeof menuFor>[0]) => menuFor(role).map((m) => m.label);

describe("menu by role", () => {
  it("Viewer and Editor see the board, Budget changes, Clients & accounts, KPI targets, Alerts log and Change log but not Settings, System health or Team", () => {
    expect(labels("viewer")).toEqual(["Pacing board", "Budget changes", "Clients & accounts", "KPI targets", "Alerts log", "Change log"]);
    expect(labels("editor")).toEqual(["Pacing board", "Budget changes", "Clients & accounts", "KPI targets", "Alerts log", "Change log"]);
  });
  it("Admin sees everything", () => {
    expect(labels("admin")).toEqual(["Pacing board", "Budget changes", "Clients & accounts", "KPI targets", "Alerts log", "Change log", "Settings", "System health", "Team"]);
  });
});

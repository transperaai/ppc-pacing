// Ticket #1: "A deactivated user's session ends within 1 minute." Open pages
// check in every 30 seconds; a deactivated user's check-in is refused, so the
// page signs them out. Every page load and API call checks too.
import { describe, expect, it } from "vitest";
import { sessionStatus } from "@/server/auth/session";
import { SESSION_CHECK_INTERVAL_MS } from "@/lib/auth/session-check";
import { memoryDeps } from "../support/memory-deps";

describe("session check-in", () => {
  it("runs often enough to end a session within 1 minute", () => {
    expect(SESSION_CHECK_INTERVAL_MS).toBeLessThanOrEqual(30_000);
  });

  it("says an active user is signed in, with their role", async () => {
    const deps = memoryDeps();
    const u = deps.seed({ email: "ed@aperitif.agency", role: "editor" });
    deps.signInAs(u);
    const res = await sessionStatus(deps);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ role: "editor" });
  });

  it("refuses a user deactivated after they signed in", async () => {
    const deps = memoryDeps();
    const u = deps.seed({ email: "ed@aperitif.agency", role: "editor" });
    deps.signInAs(u);
    await deps.users.update(u.id, { active: false });
    expect((await sessionStatus(deps)).status).toBe(401);
  });

  it("refuses a Supabase session with no Team row", async () => {
    const deps = memoryDeps();
    const u = deps.seed({ email: "ed@aperitif.agency", role: "editor" });
    deps.signInAs({ ...u, authUserId: "someone-else" });
    expect((await sessionStatus(deps)).status).toBe(401);
  });
});

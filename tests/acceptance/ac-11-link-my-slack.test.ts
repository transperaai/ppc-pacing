// Onboarding prompt (18 Dec, F-23 and AC-11): someone with no Slack member ID is asked for it
// before the app, and can link their own (any role), so the Slack commands answer them.
import { describe, expect, it } from "vitest";
import { needsSlackPrompt } from "@/lib/slack-link";
import { linkMySlack } from "@/server/team/my-slack";
import { memoryDeps } from "../support/memory-deps";

const put = (body: unknown) => new Request("http://test/api/me/slack", { method: "PUT", body: JSON.stringify(body), headers: { "content-type": "application/json" } });

function world() {
  const deps = memoryDeps();
  const admin = deps.seed({ email: "joe@aperitif.agency", role: "admin" });
  void deps.users.update(admin.id, { slackUserId: "U0JOE00001" });
  const viewer = deps.seed({ email: "vi@aperitif.agency", role: "viewer" });
  const other = deps.seed({ email: "ed@aperitif.agency", role: "editor" });
  return { deps, admin, viewer, other };
}

describe("who gets the prompt", () => {
  it("asks only people with no Slack member ID who haven't skipped this week", () => {
    expect(needsSlackPrompt({ slackUserId: null }, undefined)).toBe(true);
    expect(needsSlackPrompt({ slackUserId: null }, "1")).toBe(false);
    expect(needsSlackPrompt({ slackUserId: "U0JOE00001" }, undefined)).toBe(false);
  });
});

describe("PUT /api/me/slack (profile.slack)", () => {
  it("lets a Viewer link their own member ID, tidied to capitals", async () => {
    const w = world();
    w.deps.signInAs(w.viewer);
    const res = await linkMySlack(put({ slackUserId: " u04abcde123 " }), w.deps);
    expect(res.status).toBe(200);
    expect((await w.deps.users.findById(w.viewer.id))?.slackUserId).toBe("U04ABCDE123");
    expect((await w.deps.users.findById(w.other.id))?.slackUserId).toBeNull();
  });

  it("refuses an anonymous caller with 401", async () => {
    const w = world();
    expect((await linkMySlack(put({ slackUserId: "U04ABCDE123" }), w.deps)).status).toBe(401);
  });

  it("refuses something that isn't a member ID, or a name pasted instead", async () => {
    const w = world();
    w.deps.signInAs(w.viewer);
    for (const bad of ["", "@austin", "austin smith", "C0CHANNEL01"]) {
      expect((await linkMySlack(put({ slackUserId: bad }), w.deps)).status).toBe(400);
    }
  });

  it("refuses a member ID already linked to someone else", async () => {
    const w = world();
    w.deps.signInAs(w.viewer);
    const res = await linkMySlack(put({ slackUserId: "U0JOE00001" }), w.deps);
    expect(res.status).toBe(409);
    expect((await w.deps.users.findById(w.viewer.id))?.slackUserId).toBeNull();
  });

  it("can't change anything else, such as their own role", async () => {
    const w = world();
    w.deps.signInAs(w.viewer);
    expect((await linkMySlack(put({ slackUserId: "U04ABCDE123", role: "admin" }), w.deps)).status).toBe(400);
    expect((await w.deps.users.findById(w.viewer.id))?.role).toBe("viewer");
  });
});

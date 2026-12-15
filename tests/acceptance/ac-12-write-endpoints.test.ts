// AC-12 (roles part), checked on the server: a Viewer, an Editor and an Admin
// calling each write endpoint directly get allowed or denied per the role
// table. Hiding a button is cosmetic; these calls skip the UI entirely.
import { describe, expect, it } from "vitest";
import { inviteUser, updateUser } from "@/server/team/handlers";
import { memoryDeps } from "../support/memory-deps";

const json = (body: unknown, method = "POST") =>
  new Request("http://test/api", { method, body: JSON.stringify(body), headers: { "content-type": "application/json" } });

function world() {
  const deps = memoryDeps();
  const admin = deps.seed({ email: "joe@aperitif.agency", role: "admin" });
  const editor = deps.seed({ email: "ed@aperitif.agency", role: "editor" });
  const viewer = deps.seed({ email: "vi@aperitif.agency", role: "viewer" });
  const target = deps.seed({ email: "test@aperitif.agency", role: "viewer" });
  return { deps, admin, editor, viewer, target };
}

describe("POST /api/team/invite (users.write)", () => {
  it.each([
    ["viewer", 403],
    ["editor", 403],
    ["admin", 201],
  ] as const)("%s gets %i", async (who, status) => {
    const w = world();
    w.deps.signInAs(w[who]);
    const res = await inviteUser(json({ email: "new@gmail.com" }), w.deps);
    expect(res.status).toBe(status);
  });

  it("refuses an anonymous caller with 401", async () => {
    const w = world();
    const res = await inviteUser(json({ email: "new@gmail.com" }), w.deps);
    expect(res.status).toBe(401);
  });

  it("creates the invited person as a Viewer, who can then sign in", async () => {
    const w = world();
    w.deps.signInAs(w.admin);
    await inviteUser(json({ email: "New@Gmail.com" }), w.deps);
    expect(await w.deps.users.findByEmail("new@gmail.com")).toMatchObject({ role: "viewer", active: true });
  });

  it("rejects a bad email with 400 and a duplicate with 409", async () => {
    const w = world();
    w.deps.signInAs(w.admin);
    expect((await inviteUser(json({ email: "nope" }), w.deps)).status).toBe(400);
    expect((await inviteUser(json({ email: "ed@aperitif.agency" }), w.deps)).status).toBe(409);
  });
});

describe("PATCH /api/team/:id (users.write)", () => {
  it.each([
    ["viewer", 403],
    ["editor", 403],
    ["admin", 200],
  ] as const)("%s changing a role gets %i", async (who, status) => {
    const w = world();
    w.deps.signInAs(w[who]);
    const res = await updateUser(json({ role: "editor" }, "PATCH"), w.deps, { id: w.target.id });
    expect(res.status).toBe(status);
  });

  it("an Admin moves a user Viewer → Editor → Admin", async () => {
    const w = world();
    w.deps.signInAs(w.admin);
    await updateUser(json({ role: "editor" }, "PATCH"), w.deps, { id: w.target.id });
    expect((await w.deps.users.findById(w.target.id))?.role).toBe("editor");
    await updateUser(json({ role: "admin" }, "PATCH"), w.deps, { id: w.target.id });
    expect((await w.deps.users.findById(w.target.id))?.role).toBe("admin");
  });

  it("a deactivated caller is refused even if they were an Admin", async () => {
    const w = world();
    await w.deps.users.update(w.admin.id, { active: false });
    w.deps.signInAs(w.admin);
    const res = await updateUser(json({ role: "editor" }, "PATCH"), w.deps, { id: w.target.id });
    expect(res.status).toBe(401);
  });

  it("deactivating a user ends their sessions and writes the sign-in log", async () => {
    const w = world();
    w.deps.signInAs(w.admin);
    const res = await updateUser(json({ active: false }, "PATCH"), w.deps, { id: w.target.id });
    expect(res.status).toBe(200);
    expect(w.deps.revokedSessions).toContain(w.target.authUserId);
    expect(w.deps.log.at(-1)).toMatchObject({ email: "test@aperitif.agency", event: "forced_sign_out" });
  });

  it("will not remove the last active Admin", async () => {
    const w = world();
    w.deps.signInAs(w.admin);
    const demote = await updateUser(json({ role: "editor" }, "PATCH"), w.deps, { id: w.admin.id });
    const deactivate = await updateUser(json({ active: false }, "PATCH"), w.deps, { id: w.admin.id });
    expect(demote.status).toBe(409);
    expect(deactivate.status).toBe(409);
  });

  it("returns 404 for an unknown user and 400 for an unknown role", async () => {
    const w = world();
    w.deps.signInAs(w.admin);
    expect((await updateUser(json({ role: "editor" }, "PATCH"), w.deps, { id: "missing" })).status).toBe(404);
    expect((await updateUser(json({ role: "owner" }, "PATCH"), w.deps, { id: w.target.id })).status).toBe(400);
  });
});

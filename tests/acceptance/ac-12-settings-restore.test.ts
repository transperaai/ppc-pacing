// AC-12: "an Admin changes and restores a setting at global, size-band, client and
// client-channel level ... restore puts the old value back". F-22: every change is
// logged with who, when, old, new and why, and restore is itself logged.
import { describe, expect, it } from "vitest";
import type { Target } from "@/lib/settings/resolve";
import { resolveSetting } from "@/lib/settings/resolve";
import { restoreChange, saveSetting } from "@/server/settings/handlers";
import { memoryDeps } from "../support/memory-deps";

const KEY = "pacing.criticalOverspend";
const post = (body: unknown) =>
  new Request("http://test/api/settings", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
const restoreReq = () => new Request("http://test/api/change-log/1/restore", { method: "POST" });

function world() {
  const deps = memoryDeps();
  const joe = deps.seed({ email: "joe@aperitif.agency", role: "admin" });
  deps.users.update(joe.id, { name: "Joe" });
  const editor = deps.seed({ email: "ed@aperitif.agency", role: "editor" });
  const viewer = deps.seed({ email: "vi@aperitif.agency", role: "viewer" });
  const ab = deps.records.addClient({ name: "Aussie Buckets", sizeBand: "medium", channels: ["google_ads", "meta", "microsoft"] });
  const muji = deps.records.addClient({ name: "MUJI", sizeBand: "medium", channels: ["meta", "tiktok", "google_ads"] });
  deps.signInAs(joe);
  const save = async (target: Target, value: unknown, reason = "Testing") => saveSetting(post({ key: KEY, target, value, reason }), deps);
  const restore = async (id: number) => restoreChange(restoreReq(), deps, { id: String(id) });
  const effective = async (subject?: Parameters<typeof resolveSetting>[2]) => resolveSetting(KEY, await deps.settingsStore.list(), subject);
  return { deps, joe, editor, viewer, ab, muji, save, restore, effective };
}

describe("every setting change is traceable (done scenario 1)", () => {
  it("logs Joe, the time, +15% → +20% and the reason; the normal value is now +20%", async () => {
    const w = world();
    await w.save({ scope: "global" }, 15, "Starting value");
    const res = await w.save({ scope: "global" }, 20, "Testing");
    expect(res.status).toBe(201);
    const [latest] = await w.deps.changeLog.list();
    expect(latest).toMatchObject({ actorName: "Joe", before: 15, after: 20, reason: "Testing", action: "changed", subject: "Critical overspend above" });
    expect(latest.at).toBeTruthy();
    expect(await w.effective()).toEqual({ value: 20, from: "global" });
  });

  it("needs a reason", async () => {
    const w = world();
    expect((await w.save({ scope: "global" }, 20, "   ")).status).toBe(400);
    expect(w.deps.records.log).toHaveLength(0);
  });

  it("rejects a value that isn't a number, a scope the setting can't use and an unchanged value", async () => {
    const w = world();
    expect((await w.save({ scope: "global" }, "lots")).status).toBe(400);
    expect((await saveSetting(post({ key: "signIn.allowedDomains", target: { scope: "client", clientId: w.ab.id }, value: ["x.com"], reason: "r" }), w.deps)).status).toBe(400);
    await w.save({ scope: "global" }, 20);
    expect((await w.save({ scope: "global" }, 20)).status).toBe(409);
  });

  it("rejects a channel the client doesn't run", async () => {
    const w = world();
    expect((await w.save({ scope: "client_channel", clientId: w.ab.id, channel: "tiktok" }, 9)).status).toBe(400);
  });
});

describe("one click puts it back (done scenario 2)", () => {
  const targets = (w: ReturnType<typeof world>): [string, Target, Parameters<typeof resolveSetting>[2]][] => [
    ["global", { scope: "global" }, undefined],
    ["size band", { scope: "size_band", sizeBand: "medium" }, { clientId: w.muji.id, sizeBand: "medium" }],
    ["client", { scope: "client", clientId: w.ab.id }, { clientId: w.ab.id, sizeBand: "medium" }],
    ["client + channel", { scope: "client_channel", clientId: w.ab.id, channel: "meta" }, { clientId: w.ab.id, sizeBand: "medium", channel: "meta" }],
  ];

  for (const name of ["global", "size band", "client", "client + channel"]) {
    it(`restores the old value at ${name} level and logs "Restored" by Joe`, async () => {
      const w = world();
      const [, target, subject] = targets(w).find(([n]) => n === name)!;
      await w.save(target, 15, "Start");
      await w.save(target, 20, "Testing");
      const changed = (await w.deps.changeLog.list())[0];

      const res = await w.restore(changed.id);
      expect(res.status).toBe(201);
      expect((await w.effective(subject)).value).toBe(15);
      const [latest] = await w.deps.changeLog.list();
      expect(latest).toMatchObject({ action: "restored", actorName: "Joe", before: 20, after: 15, restoresId: changed.id });
      expect((await w.deps.changeLog.get(changed.id))!.restoredById).toBe(latest.id);
    });
  }

  it("restoring the change that first set a client exception removes it, so the size band applies again", async () => {
    const w = world();
    await w.save({ scope: "size_band", sizeBand: "medium" }, 12);
    await w.save({ scope: "client", clientId: w.ab.id }, 10);
    const [added] = await w.deps.changeLog.list();
    await w.restore(added.id);
    expect(await w.effective({ clientId: w.ab.id, sizeBand: "medium" })).toEqual({ value: 12, from: "size_band" });
  });

  it("after three changes, restoring the first gets back to the very first value", async () => {
    const w = world();
    await w.save({ scope: "global" }, 15, "a");
    await w.save({ scope: "global" }, 18, "b");
    await w.save({ scope: "global" }, 20, "c");
    await w.save({ scope: "global" }, 25, "d");
    const second = w.deps.records.log[1];
    await w.restore(second.id);
    expect((await w.effective()).value).toBe(15);
  });

  it("can't restore the same change twice", async () => {
    const w = world();
    await w.save({ scope: "global" }, 20);
    await w.restore(1);
    expect((await w.restore(1)).status).toBe(409);
  });

  it("a restore can itself be restored", async () => {
    const w = world();
    await w.save({ scope: "global" }, 15);
    await w.save({ scope: "global" }, 20);
    await w.restore(2);
    await w.restore(3);
    expect((await w.effective()).value).toBe(20);
  });
});

describe("only an Admin changes or restores settings (checked on the server)", () => {
  it.each([
    ["viewer", 403],
    ["editor", 403],
  ] as const)("%s gets %i on save and restore", async (who, status) => {
    const w = world();
    await w.save({ scope: "global" }, 20);
    w.deps.signInAs(w[who]);
    expect((await w.save({ scope: "global" }, 25)).status).toBe(status);
    expect((await w.restore(1)).status).toBe(status);
    expect(w.deps.records.log).toHaveLength(1);
  });

  it("refuses an anonymous caller with 401", async () => {
    const w = world();
    w.deps.signOut();
    expect((await w.save({ scope: "global" }, 25)).status).toBe(401);
  });
});

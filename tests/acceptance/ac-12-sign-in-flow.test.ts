// Sign-in and sign-out after Google returns (F-23, A18): who gets in, what is
// created, and that every attempt lands in the sign-in log.
import { describe, expect, it } from "vitest";
import { completeSignIn, recordSignOut } from "@/server/auth/sign-in";
import { memoryDeps } from "../support/memory-deps";

describe("completing a Google sign-in", () => {
  it("creates a new aperitif.agency person as a Viewer and logs the sign-in", async () => {
    const deps = memoryDeps();
    const result = await completeSignIn(deps, { id: "auth-1", email: "Sam@aperitif.agency", name: "Sam" });
    expect(result).toEqual({ outcome: "allowed" });
    expect(await deps.users.findByAuthUserId("auth-1")).toMatchObject({ email: "sam@aperitif.agency", role: "viewer", name: "Sam" });
    expect(deps.log).toEqual([expect.objectContaining({ email: "sam@aperitif.agency", event: "sign_in" })]);
  });

  it("links an invited person's first sign-in to their invite and keeps the role", async () => {
    const deps = memoryDeps();
    await deps.users.insert({ email: "contractor@gmail.com", role: "editor" });
    expect(await completeSignIn(deps, { id: "auth-2", email: "contractor@gmail.com" })).toEqual({ outcome: "allowed" });
    expect(await deps.users.findByAuthUserId("auth-2")).toMatchObject({ role: "editor" });
  });

  it("refuses a personal Gmail, ends the Supabase session and logs the refusal", async () => {
    const deps = memoryDeps();
    expect(await completeSignIn(deps, { id: "auth-3", email: "someone@gmail.com" })).toEqual({
      outcome: "refused",
      reason: "not_invited",
    });
    expect(await deps.users.findByEmail("someone@gmail.com")).toBeNull();
    expect(deps.discardedAuthUsers).toContain("auth-3");
    expect(deps.log).toEqual([expect.objectContaining({ email: "someone@gmail.com", event: "refused", reason: "not_invited" })]);
  });

  it("refuses a deactivated person", async () => {
    const deps = memoryDeps();
    deps.seed({ email: "gone@aperitif.agency", role: "editor", active: false });
    const result = await completeSignIn(deps, { id: "auth-x", email: "gone@aperitif.agency" });
    expect(result).toEqual({ outcome: "refused", reason: "deactivated" });
  });

  it("uses the allowed-domains setting, not a fixed domain", async () => {
    const deps = memoryDeps({ allowedDomains: ["aperitif.agency", "aperitif.com.au"] });
    expect(await completeSignIn(deps, { id: "auth-4", email: "a@aperitif.com.au" })).toEqual({ outcome: "allowed" });
  });

  it("makes a bootstrap Admin email an Admin on first sign-in", async () => {
    const deps = memoryDeps();
    await completeSignIn(deps, { id: "auth-5", email: "joe@aperitif.agency" }, { bootstrapAdmins: ["joe@aperitif.agency"] });
    expect(await deps.users.findByAuthUserId("auth-5")).toMatchObject({ role: "admin" });
  });

  it("writes sign-outs to the log", async () => {
    const deps = memoryDeps();
    const u = deps.seed({ email: "vi@aperitif.agency", role: "viewer" });
    await recordSignOut(deps, u.authUserId!);
    expect(deps.log).toEqual([expect.objectContaining({ userId: u.id, event: "sign_out" })]);
  });
});

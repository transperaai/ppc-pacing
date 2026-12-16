// AC-12: "the effective value and where it comes from are shown".
// Most specific wins: client + channel over client over size band over global.
import { describe, expect, it } from "vitest";
import { resolveSetting, type StoredSetting } from "@/lib/settings/resolve";

const KEY = "pacing.criticalOverspend";
const AB = "aussie-buckets";
const MUJI = "muji";

// Done scenario 3: global +15%, Medium band +12%, Aussie Buckets exception +10%.
const stored: StoredSetting[] = [
  { key: KEY, target: { scope: "global" }, value: 15 },
  { key: KEY, target: { scope: "size_band", sizeBand: "medium" }, value: 12 },
  { key: KEY, target: { scope: "client", clientId: AB }, value: 10 },
];

describe("effective setting value", () => {
  it("client exception wins over size band and global (Aussie Buckets +10% from client)", () => {
    expect(resolveSetting(KEY, stored, { clientId: AB, sizeBand: "medium" })).toEqual({ value: 10, from: "client" });
  });

  it("size band wins over global when the client has no exception (MUJI +12% from size band)", () => {
    expect(resolveSetting(KEY, stored, { clientId: MUJI, sizeBand: "medium" })).toEqual({ value: 12, from: "size_band" });
  });

  it("a client in another band uses the global value", () => {
    expect(resolveSetting(KEY, stored, { clientId: "x", sizeBand: "large" })).toEqual({ value: 15, from: "global" });
  });

  it("client + channel wins over client, and only for that channel", () => {
    const withCC: StoredSetting[] = [...stored, { key: KEY, target: { scope: "client_channel", clientId: AB, channel: "meta" }, value: 8 }];
    expect(resolveSetting(KEY, withCC, { clientId: AB, sizeBand: "medium", channel: "meta" })).toEqual({ value: 8, from: "client_channel" });
    expect(resolveSetting(KEY, withCC, { clientId: AB, sizeBand: "medium", channel: "google_ads" })).toEqual({ value: 10, from: "client" });
  });

  it("falls back to the built-in default when nothing is saved", () => {
    expect(resolveSetting(KEY, [], { clientId: AB, sizeBand: "medium" })).toEqual({ value: 15, from: "default" });
  });

  it("the normal value (no client asked about) is the global one", () => {
    expect(resolveSetting(KEY, stored)).toEqual({ value: 15, from: "global" });
  });

  it("ignores a value saved at a scope the setting doesn't allow", () => {
    const bad: StoredSetting[] = [{ key: "signIn.allowedDomains", target: { scope: "client", clientId: AB }, value: ["x.com"] }];
    expect(resolveSetting("signIn.allowedDomains", bad, { clientId: AB, sizeBand: null }).from).toBe("default");
  });
});

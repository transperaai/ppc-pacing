// Ticket #1: "A non-allowed Google account can't sign in." Only emails on the
// allowed domain(s) and invited users get in; deactivated users never do.
import { describe, expect, it } from "vitest";
import { decideSignIn } from "@/lib/auth/sign-in-policy";

const allowedDomains = ["aperitif.agency"];

describe("sign-in policy", () => {
  it("lets in a new person on the allowed domain as a Viewer", () => {
    expect(decideSignIn({ email: "sam@aperitif.agency", allowedDomains, existing: null })).toEqual({
      outcome: "allowed",
      provision: { role: "viewer" },
    });
  });

  it("matches the domain regardless of case", () => {
    expect(decideSignIn({ email: "Sam@Aperitif.Agency", allowedDomains, existing: null }).outcome).toBe("allowed");
  });

  it("refuses a personal Gmail that was not invited", () => {
    expect(decideSignIn({ email: "someone@gmail.com", allowedDomains, existing: null })).toEqual({
      outcome: "refused",
      reason: "not_invited",
    });
  });

  it("refuses look-alike domains", () => {
    for (const email of ["x@notaperitif.agency", "x@aperitif.agency.evil.com", "x@sub.aperitif.agency"]) {
      expect(decideSignIn({ email, allowedDomains, existing: null }).outcome).toBe("refused");
    }
  });

  it("lets in an invited person from another domain with their existing role", () => {
    expect(
      decideSignIn({
        email: "contractor@gmail.com",
        allowedDomains,
        existing: { role: "editor", active: true },
      }),
    ).toEqual({ outcome: "allowed", provision: null });
  });

  it("refuses a deactivated user, even on the allowed domain", () => {
    expect(
      decideSignIn({ email: "sam@aperitif.agency", allowedDomains, existing: { role: "admin", active: false } }),
    ).toEqual({ outcome: "refused", reason: "deactivated" });
  });

  it("refuses when Google gives no email", () => {
    expect(decideSignIn({ email: "", allowedDomains, existing: null })).toEqual({
      outcome: "refused",
      reason: "no_email",
    });
  });
});

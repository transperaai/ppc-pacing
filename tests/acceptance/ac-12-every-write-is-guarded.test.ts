// AC-12: "Every write endpoint checks the role on the server." This test finds
// every API route file and fails if any POST, PUT, PATCH or DELETE is not a
// role-guarded handler, so a future ticket can't add an unchecked write.
import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { GUARDED, SIGNED } from "@/server/guard";

const apiDir = path.resolve(__dirname, "../../src/app/api");
const routeFiles = (readdirSync(apiDir, { recursive: true }) as string[])
  .filter((f) => path.basename(f) === "route.ts")
  .map((f) => path.join(apiDir, f));

describe("every write endpoint is guarded", () => {
  it("finds the API routes", () => {
    expect(routeFiles.length).toBeGreaterThan(0);
  });

  for (const file of routeFiles) {
    it(path.relative(apiDir, file), async () => {
      const mod = await import(file);
      for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
        // A write is either role-guarded, or (only for calls from another system, such as
        // HubSpot's webhook) checks a signature on every request, marked SIGNED.
        if (mod[method]) expect(mod[method][GUARDED] ?? mod[method][SIGNED], `${method} is not guarded`).toBeTruthy();
      }
    });
  }
});

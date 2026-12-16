// The Design kit is a build reference: previews and local dev only, Admins only.
// Theme follows the computer unless the person picks Light or Dark.
import { describe, expect, it } from "vitest";
import { designKitAvailable } from "@/lib/design-kit";
import { parseTheme, themeAttribute } from "@/lib/theme";

describe("Design kit visibility", () => {
  it("never shows in production, whoever you are", () => {
    expect(designKitAvailable("production", "admin")).toBe(false);
  });
  it("shows to Admins on previews and local dev", () => {
    expect(designKitAvailable("preview", "admin")).toBe(true);
    expect(designKitAvailable(undefined, "admin")).toBe(true);
  });
  it("is hidden from Viewers and Editors everywhere", () => {
    expect(designKitAvailable("preview", "viewer")).toBe(false);
    expect(designKitAvailable("preview", "editor")).toBe(false);
  });
});

describe("theme", () => {
  it("defaults to following the computer", () => {
    expect(parseTheme(undefined)).toBe("system");
    expect(parseTheme("purple")).toBe("system");
    expect(themeAttribute("system")).toBeUndefined();
  });
  it("keeps a chosen light or dark theme", () => {
    expect(parseTheme("dark")).toBe("dark");
    expect(themeAttribute("light")).toBe("light");
  });
});

import { initials } from "@/components/ui/display";
describe("avatar initials", () => {
  it("uses the first letters of the first two words, skipping symbols", () => {
    expect(initials("Joe (QA)")).toBe("JQ");
    expect(initials("Austin Smith")).toBe("AS");
    expect(initials("priya.nair@aperitif.agency")).toBe("PN");
  });
});

import { isSidebarCollapsed } from "@/lib/theme";
describe("collapsible sidebar", () => {
  it("is expanded unless the person collapsed it", () => {
    expect(isSidebarCollapsed(undefined)).toBe(false);
    expect(isSidebarCollapsed("expanded")).toBe(false);
    expect(isSidebarCollapsed("collapsed")).toBe(true);
  });
});

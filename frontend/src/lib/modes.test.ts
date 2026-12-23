import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { MODE_ROUTES, isBettingRoute, modeForPathname, routeForPathname } from "@/lib/modes";

describe("product modes", () => {
  it("classifies nested paths, trailing slashes and unknown paths", () => {
    expect(modeForPathname("/player/Luka%20Doncic")).toBe("analysis");
    expect(modeForPathname("/paper/")).toBe("betting");
    expect(modeForPathname("/")).toBe("betting");
    expect(routeForPathname("/paperwork")).toBeNull();
    expect(modeForPathname(null)).toBeNull();
  });

  it("treats every betting route as a betting surface, /week included", () => {
    for (const route of MODE_ROUTES) expect(isBettingRoute(route.href), route.href).toBe(route.mode === "betting");
  });

  it("registers every page folder of the app", () => {
    const folders = readdirSync("src/app", { withFileTypes: true }).filter((entry) => entry.isDirectory());
    const missing = folders.map((entry) => `/${entry.name}`).filter((path) => routeForPathname(path) === null);
    expect(missing).toEqual([]);
  });
});

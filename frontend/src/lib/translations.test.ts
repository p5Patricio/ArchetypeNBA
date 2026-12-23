import { describe, expect, it } from "vitest";

import { translations } from "@/lib/translations";
import { contrastTextClassForBg } from "@/lib/utils";

describe("translations", () => {
  it("defines the same keys in both languages", () => {
    expect(Object.keys(translations.en).sort()).toEqual(Object.keys(translations.es).sort());
  });
});

describe("contrastTextClassForBg", () => {
  const darkInk = "dark:text-text-inverse text-text-primary";
  const lightInk = "dark:text-text-primary text-text-inverse";

  it("picks ink by luminance and accepts short hex", () => {
    expect(contrastTextClassForBg("#ffffff")).toBe(darkInk);
    expect(contrastTextClassForBg("#000")).toBe(lightInk);
  });

  it("uses the default for a missing or invalid color", () => {
    expect(contrastTextClassForBg(null)).toBe(darkInk);
    expect(contrastTextClassForBg("not-a-color")).toBe(darkInk);
  });
});

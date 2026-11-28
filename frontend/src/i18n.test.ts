import { describe, expect, it } from "vitest";

import { copyFor } from "./i18n";
import { SAMPLES } from "./samples";

const DEVANAGARI = /[\u0900-\u097F]/;

/**
 * Hindi used to spread the English object and override only some keys, so the
 * screen showed "Language", "Samples", "Visit" and the English banner in Hindi
 * mode. Every visible string must now carry Devanagari.
 */
describe("Hindi copy", () => {
  it("has no visible English left over", () => {
    const leftovers = Object.entries(copyFor("hi")).filter(
      ([, value]) => !DEVANAGARI.test(value),
    );

    expect(leftovers).toEqual([]);
  });

  it("translates the labels that were leaking", () => {
    const hi = copyFor("hi");

    expect(hi.language).toBe("भाषा");
    expect(hi.samples).toBe("सैंपल");
    expect(hi.tabVisit).toBe("विज़िट");
    expect(hi.banner).toBe("डेमो केवल। चिकित्सकीय सलाह नहीं।");
    expect(hi.assists).toBe("यह सहायता करता है, निदान नहीं।");
  });

  it("keeps the sample labels in Devanagari too", () => {
    for (const sample of SAMPLES) {
      expect(sample.labelHi).toMatch(DEVANAGARI);
    }
  });

  it("leaves the English copy in English", () => {
    const en = copyFor("en");

    expect(en.language).toBe("Language");
    expect(en.tabVisit).toBe("Visit");
  });

  it("keeps Hinglish as Hinglish, not Hindi", () => {
    expect(copyFor("hinglish").language).toBe("Bhasha");
  });
});

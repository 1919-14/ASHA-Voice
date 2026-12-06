import { describe, expect, it } from "vitest";

import type { FieldOut } from "../api/types";
import type { FieldState } from "../state/visitMachine";
import {
  EMPTY_LEARNING,
  forgetLearning,
  hintsFor,
  learnFrom,
  loadLearning,
  rememberVisit,
} from "./learning";

function field(name: string, display: string, spoken = display): FieldState {
  const base: FieldOut = {
    name,
    value: display,
    display: spoken,
    confidence: 0.7,
    status: "amber",
    reasons: [],
    needs_readback: true,
  };
  return { field: base, status: "green", value: display, display, resolved: true, corrected: true };
}

describe("learning from corrections", () => {
  it("keeps an alias and the confirmed name", () => {
    const next = learnFrom([field("name", "Sunita", "sunitha")]);
    expect(next.aliases).toEqual({ sunitha: "Sunita" });
    expect(next.names).toContain("Sunita");
    expect(next.corrections.name).toBe(1);
  });

  it("counts a correction that is not a name without inventing an alias", () => {
    const next = learnFrom([field("blood_sugar", "250", "150")]);
    expect(next.corrections.blood_sugar).toBe(1);
    expect(Object.keys(next.aliases)).toHaveLength(0);
    expect(next.names).toHaveLength(0);
  });

  it("does not duplicate a confirmed village", () => {
    const first = learnFrom([field("village", "Rampur", "rampoor")]);
    const second = learnFrom([field("village", "Rampur", "rampoor")], first);
    expect(second.villages).toEqual(["Rampur"]);
  });
});

describe("hints", () => {
  it("are omitted when nothing was learned", () => {
    expect(hintsFor(EMPTY_LEARNING)).toBeUndefined();
    expect(hintsFor(null)).toBeUndefined();
  });

  it("carry aliases, confirmed words and correction counts", () => {
    const hints = hintsFor(learnFrom([field("name", "Sunita", "sunitha")]));
    expect(hints).toMatchObject({
      aliases: { sunitha: "Sunita" },
      names: ["Sunita"],
      corrections: { name: 1 },
    });
  });
});

describe("the local store", () => {
  it("remembers across calls and can be forgotten", async () => {
    await forgetLearning();
    const saved = await rememberVisit([field("name", "Khusbu", "khusboo")]);
    expect(saved.names).toContain("Khusbu");
    expect((await loadLearning()).aliases.khusboo).toBe("Khusbu");
    await forgetLearning();
    expect((await loadLearning()).names).toHaveLength(0);
  });
});

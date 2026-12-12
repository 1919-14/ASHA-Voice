import { describe, expect, it } from "vitest";

import type { RecordField, VisitRecord } from "../api/types";
import {
  activeDeadlines,
  nextVisitDate,
  patientKey,
  normalizeName,
  normalizeVillage,
  surveysInRange,
  surveyBounds,
  untrackedInRange,
} from "./tracker";

const TODAY = "2026-12-07";

function textField(name: string, value: string): RecordField {
  return {
    name,
    value,
    display: value,
    status: "green",
    corrected: false,
  };
}

/**
 * A visit saved at local noon, so its calendar day is the same in every test
 * timezone. Pass `null` to omit a name or village deliberately.
 */
function visit(
  id: string,
  date: string,
  name: string | null,
  village: string | null,
  next?: string | null,
): VisitRecord {
  const fields: RecordField[] = [];
  if (name !== null) fields.push(textField("name", name));
  if (village !== null) fields.push(textField("village", village));
  if (next !== null && next !== undefined) fields.push(textField("next_visit", next));
  return {
    id,
    saved_at: `${date}T12:00:00`,
    visit_kind: "general",
    transcript: "",
    lang: "hinglish",
    noise_level: "low",
    asr_confidence: 0.9,
    fields,
    corrections: 0,
    readbacks: 0,
    alerts: [],
    duration_ms: null,
    pending: false,
    sync_error: null,
  };
}

describe("patient identity", () => {
  it("normalises case, spacing, honorifics and the village prefix", () => {
    const a = visit("a", "2026-12-01", "Sunita ji", "Gaon Rampur");
    const b = visit("b", "2026-12-02", "  sunita  ", "rampur");
    expect(patientKey(a)).toBe(patientKey(b));
    expect(normalizeName("Sunita ji")).toBe("sunita");
    expect(normalizeVillage("Gaon Rampur")).toBe("rampur");
  });

  it("keeps the same name in a different village apart", () => {
    const a = visit("a", "2026-12-01", "Sunita", "Rampur");
    const b = visit("b", "2026-12-02", "Sunita", "Sitapur");
    expect(patientKey(a)).not.toBe(patientKey(b));
  });

  it("keeps a similar first name with a different last name apart", () => {
    const a = visit("a", "2026-12-01", "Sunita Sharma", "Rampur");
    const b = visit("b", "2026-12-02", "Sunita Verma", "Rampur");
    expect(patientKey(a)).not.toBe(patientKey(b));
  });

  it("does not merge a bare first name with a full name", () => {
    const a = visit("a", "2026-12-01", "Sunita", "Rampur");
    const b = visit("b", "2026-12-02", "Sunita Sharma", "Rampur");
    expect(patientKey(a)).not.toBe(patientKey(b));
  });

  it("refuses to identify a patient without both name and village", () => {
    expect(patientKey(visit("a", "2026-12-01", "Sunita", null))).toBeNull();
    expect(patientKey(visit("b", "2026-12-01", null, "Rampur"))).toBeNull();
    expect(patientKey(visit("c", "2026-12-01", "   ", "Rampur"))).toBeNull();
  });
});

describe("deadline supersession", () => {
  it("uses the newest next date on the latest visit", () => {
    const deadlines = activeDeadlines(
      [
        visit("a", "2026-12-05", "Sunita", "Rampur", "2026-12-10"),
        visit("b", "2026-12-06", "Sunita", "Rampur", "2026-12-12"),
      ],
      TODAY,
    );
    expect(deadlines).toHaveLength(1);
    expect(deadlines[0]).toMatchObject({
      due: "2026-12-12",
      lastVisit: "2026-12-06",
    });
  });

  it("clears an upcoming deadline when a newer visit gives no new date", () => {
    const deadlines = activeDeadlines(
      [
        visit("a", "2026-12-05", "Sunita", "Rampur", "2026-12-10"),
        visit("b", "2026-12-08", "Sunita", "Rampur", null),
      ],
      TODAY,
    );
    expect(deadlines).toEqual([]);
  });

  it("does not show the 9 Dec plan after a same-day repeat visit", () => {
    const deadlines = activeDeadlines(
      [
        {
          ...visit("scheduled", "2026-12-08", "Sunita", "Rampur", "2026-12-09"),
          saved_at: "2026-12-08T20:23:00",
        },
        {
          ...visit("repeat", "2026-12-08", "Sunita", "Rampur", null),
          saved_at: "2026-12-08T21:06:00",
        },
      ],
      TODAY,
    );
    expect(deadlines).toEqual([]);
  });

  it("clears the old deadline when the deadline visit gives no new date", () => {
    const deadlines = activeDeadlines(
      [
        visit("a", "2026-12-05", "Sunita", "Rampur", "2026-12-10"),
        visit("b", "2026-12-10", "Sunita", "Rampur", null),
      ],
      TODAY,
    );
    expect(deadlines).toEqual([]);
  });

  it("clears a missed deadline on a later visit", () => {
    const deadlines = activeDeadlines(
      [
        visit("a", "2026-12-01", "Sunita", "Rampur", "2026-12-04"),
        visit("b", "2026-12-06", "Sunita", "Rampur", null),
      ],
      TODAY,
    );
    expect(deadlines).toEqual([]);
  });

  it("takes the newer date given on the deadline visit", () => {
    const deadlines = activeDeadlines(
      [
        visit("a", "2026-12-05", "Sunita", "Rampur", "2026-12-10"),
        visit("b", "2026-12-10", "Sunita", "Rampur", "2026-12-20"),
      ],
      TODAY,
    );
    expect(deadlines[0]?.due).toBe("2026-12-20");
  });

  it("ignores a record whose next date is not a real date", () => {
    const deadlines = activeDeadlines(
      [visit("a", "2026-12-05", "Sunita", "Rampur", "agle hafte")],
      TODAY,
    );
    expect(deadlines).toEqual([]);
  });
});

describe("deadline buckets and ordering", () => {
  it("labels overdue, today, soon and later, oldest first", () => {
    const deadlines = activeDeadlines(
      [
        visit("a", "2026-12-01", "Asha", "Rampur", "2026-12-20"),
        visit("b", "2026-12-01", "Bina", "Rampur", "2026-12-10"),
        visit("c", "2026-12-01", "Champa", "Rampur", "2026-12-07"),
        visit("d", "2026-12-01", "Durga", "Rampur", "2026-12-06"),
      ],
      TODAY,
    );
    expect(deadlines.map((entry) => entry.name)).toEqual([
      "Durga",
      "Champa",
      "Bina",
      "Asha",
    ]);
    expect(deadlines.map((entry) => entry.bucket)).toEqual([
      "overdue",
      "today",
      "soon",
      "later",
    ]);
    expect(deadlines[0]?.daysUntil).toBe(-1);
    expect(deadlines[3]?.daysUntil).toBe(13);
  });

  it("lists two different patients who share a first name", () => {
    const deadlines = activeDeadlines(
      [
        visit("a", "2026-12-01", "Sunita Sharma", "Rampur", "2026-12-10"),
        visit("b", "2026-12-01", "Sunita Verma", "Rampur", "2026-12-12"),
      ],
      TODAY,
    );
    expect(deadlines.map((entry) => entry.name)).toEqual([
      "Sunita Sharma",
      "Sunita Verma",
    ]);
  });

  it("lists the same name in two villages", () => {
    const deadlines = activeDeadlines(
      [
        visit("a", "2026-12-01", "Sunita", "Rampur", "2026-12-10"),
        visit("b", "2026-12-01", "Sunita", "Sitapur", "2026-12-12"),
      ],
      TODAY,
    );
    expect(deadlines).toHaveLength(2);
    expect(deadlines.map((entry) => entry.village)).toEqual(["Rampur", "Sitapur"]);
  });

  it("does not invent a patient from a record with no name", () => {
    const deadlines = activeDeadlines(
      [visit("a", "2026-12-01", null, "Rampur", "2026-12-10")],
      TODAY,
    );
    expect(deadlines).toEqual([]);
  });

  it("keeps a booked date from a visit that recorded no village", () => {
    // The date is real; only the identity is incomplete. Dropping the row would
    // lose an appointment the worker made on purpose.
    const deadlines = activeDeadlines(
      [visit("a", "2026-12-01", "Reshma", null, "2026-12-10")],
      TODAY,
    );
    expect(deadlines).toHaveLength(1);
    expect(deadlines[0]).toMatchObject({ name: "Reshma", village: "", due: "2026-12-10" });
  });
});

describe("survey totals", () => {
  const records = [
    visit("a", "2026-11-29", "Sunita", "Rampur"),
    visit("b", "2026-12-01", "Mohan", "Rampur"),
    visit("c", "2026-12-07", "Asha", null),
  ];

  it("counts an inclusive range", () => {
    expect(surveysInRange(records, { from: "2026-12-01", to: "2026-12-07" })).toBe(2);
    expect(surveysInRange(records, { from: "2026-11-01", to: "2026-11-30" })).toBe(1);
  });

  it("returns zero for an invalid or reversed range", () => {
    expect(surveysInRange(records, { from: "2026-12-07", to: "2026-12-01" })).toBe(0);
    expect(surveysInRange(records, { from: "", to: "2026-12-07" })).toBe(0);
  });

  it("counts surveys it cannot attribute to a patient", () => {
    expect(untrackedInRange(records, { from: "2026-12-01", to: "2026-12-07" })).toBe(1);
  });

  it("finds the first and last survey for the all-time preset", () => {
    expect(surveyBounds(records)).toEqual({ from: "2026-11-29", to: "2026-12-07" });
    expect(surveyBounds([])).toBeNull();
  });

  it("reads the next-visit date only when it is valid", () => {
    expect(nextVisitDate(visit("a", "2026-12-01", "Sunita", "Rampur", "2026-12-10"))).toBe(
      "2026-12-10",
    );
    expect(nextVisitDate(visit("b", "2026-12-01", "Sunita", "Rampur", "kal"))).toBeNull();
  });
});

import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { RecordField, VisitRecord } from "../api/types";
import { isoToday } from "../api/types";
import { copyFor } from "../i18n";
import { addDays } from "../lib/dates";
import Tracker from "./Tracker";

const copy = copyFor("hinglish");
const TODAY = isoToday();

function textField(name: string, value: string): RecordField {
  return { name, value, display: value, status: "green", corrected: false };
}

function visit(
  id: string,
  day: string,
  name: string | null,
  village: string | null,
  next?: string,
): VisitRecord {
  const fields: RecordField[] = [];
  if (name !== null) fields.push(textField("name", name));
  if (village !== null) fields.push(textField("village", village));
  if (next) fields.push(textField("next_visit", next));
  return {
    id,
    saved_at: `${day}T12:00:00`,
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

function tile(label: string): HTMLElement {
  const element = screen.getByText(label).closest(".tile");
  if (!element) throw new Error(`no tile for ${label}`);
  return element as HTMLElement;
}

describe("Tracker", () => {
  it("counts surveys inside the range and those it cannot attribute", () => {
    const records = [
      visit("a", TODAY, "Sunita", "Rampur"),
      visit("b", addDays(TODAY, -1), "Mohan", null),
      visit("c", addDays(TODAY, -40), "Asha", "Rampur"),
    ];

    render(<Tracker records={records} copy={copy} onStartVisit={() => undefined} />);

    expect(within(tile(copy.surveysLabel)).getByText("2")).toBeInTheDocument();
    expect(within(tile(copy.untrackedLabel)).getByText("1")).toBeInTheDocument();
  });

  it("narrows the count when the worker picks the 7-day preset and presses Check", async () => {
    const user = userEvent.setup();
    const records = [
      visit("a", TODAY, "Sunita", "Rampur"),
      visit("b", addDays(TODAY, -10), "Mohan", "Rampur"),
    ];

    render(<Tracker records={records} copy={copy} onStartVisit={() => undefined} />);
    expect(within(tile(copy.surveysLabel)).getByText("2")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: copy.range7 }));
    // Choosing alone must not move the totals; Check is the commit.
    expect(within(tile(copy.surveysLabel)).getByText("2")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: copy.trackerCheck }));

    expect(within(tile(copy.surveysLabel)).getByText("1")).toBeInTheDocument();
  });

  it("lists each patient's deadline with its bucket", () => {
    const records = [
      visit("a", addDays(TODAY, -2), "Sunita", "Rampur", addDays(TODAY, -1)),
      visit("b", addDays(TODAY, -2), "Mohan", "Rampur", addDays(TODAY, 2)),
    ];

    render(<Tracker records={records} copy={copy} onStartVisit={() => undefined} />);

    expect(screen.getByText("Sunita")).toBeInTheDocument();
    expect(screen.getByText("Mohan")).toBeInTheDocument();
    expect(screen.getByText(copy.statusOverdue)).toBeInTheDocument();
    expect(screen.getByText(copy.statusSoon)).toBeInTheDocument();
  });

  it("explains an empty deadline list instead of looking broken", () => {
    render(
      <Tracker
        records={[visit("a", TODAY, "Sunita", "Rampur")]}
        copy={copy}
        onStartVisit={() => undefined}
      />,
    );

    expect(screen.getByText(copy.deadlineEmpty)).toBeInTheDocument();
  });

  it("refuses a reversed range and shows dashes instead of a wrong count", () => {
    render(
      <Tracker
        records={[visit("a", TODAY, "Sunita", "Rampur")]}
        copy={copy}
        onStartVisit={() => undefined}
      />,
    );

    fireEvent.change(screen.getByLabelText(copy.fromLabel), {
      target: { value: addDays(TODAY, 1) },
    });

    expect(screen.getByText(copy.rangeInvalid)).toBeInTheDocument();
    expect(within(tile(copy.surveysLabel)).getByText("—")).toBeInTheDocument();
  });

  it("starts a new visit from a deadline row", async () => {
    const user = userEvent.setup();
    const onStartVisit = vi.fn();
    const records = [visit("a", TODAY, "Sunita", "Rampur", addDays(TODAY, 3))];

    render(<Tracker records={records} copy={copy} onStartVisit={onStartVisit} />);
    await user.click(screen.getByRole("button", { name: copy.startVisit }));

    expect(onStartVisit).toHaveBeenCalledOnce();
  });
});

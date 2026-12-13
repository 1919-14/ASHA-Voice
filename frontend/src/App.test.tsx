import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { ExtractResponse } from "./api/types";
import App from "./App";

const EXTRACT_RESPONSE: ExtractResponse = {
  normalized_transcript: "sunita 7 mahine bp 150/100 headache hai gaon rampur",
  fields: [
    {
      name: "name",
      value: "Sunita",
      display: "Sunita",
      confidence: 0.933,
      status: "green",
      reasons: ["single_asr_alternative"],
      needs_readback: false,
    },
    {
      name: "bp",
      value: { sys: 150, dia: 100 },
      display: "150/100",
      confidence: 0.84,
      status: "amber",
      reasons: ["numeral_penalty"],
      needs_readback: true,
    },
  ],
  readback_plan: [
    {
      field: "bp",
      prompt_hinglish: "BP 150 by 100, sahi hai?",
      prompt_en: "Was the blood pressure 150 over 100?",
      priority: 1,
      why_hinglish: "Ginti wali value hai, isliye dobara pooch rahe hain.",
      why_en: "This is a number, so it is being checked again.",
    },
  ],
  trend_notices: [
    {
      field: "bp",
      reason_code: "trend_bp_change",
      previous: "130/85",
      current: "150/100",
      message_hinglish: "Pichhli visit se BP 130/85 se 150/100 hua hai. Confirm karein.",
      message_en: "Blood pressure changed from 130/85 to 150/100 since the last visit.",
    },
  ],
  danger_alerts: [
    {
      rule_id: "preg_high_bp_headache",
      message_hinglish: "Khatre ka sanket ho sakta hai.",
      message_en: "Possible danger sign.",
      matched_fields: ["bp"],
      reviewed_by_clinician: false,
    },
  ],
  meta: { visit_kind: "antenatal", readback_cap: 4, thresholds: { green: 0.85, amber: 0.6 } },
};

function json(body: unknown, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  });
}

function mockApi(extractBody: unknown = EXTRACT_RESPONSE, dangerBody?: unknown) {
  const fetchMock = vi.fn((input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/api/health")) {
      return json({ status: "ok", version: "0.1.0" });
    }
    if (url.includes("/api/danger")) {
      // Default: the rules agree with extraction, so the flow is unchanged.
      const alerts = dangerBody ?? {
        danger_alerts: (extractBody as ExtractResponse).danger_alerts ?? [],
      };
      return json(alerts);
    }
    if (url.includes("/api/extract")) {
      return json(extractBody);
    }
    if (url.includes("/api/answer")) {
      return json({ intent: "confirm", value: null, display: null });
    }
    return json({}, 404);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe("Home", () => {
  it("does not show a demo-only line", async () => {
    mockApi();
    render(<App />);

    await screen.findByText(/Online/);
    expect(screen.queryByText("Demo only. Not medical advice.")).not.toBeInTheDocument();
  });

  it("shows the headline and the three samples", async () => {
    mockApi();
    render(<App />);

    expect(screen.getByRole("heading", { level: 1, name: "Bolo. Hum sunenge." })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Sunita/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Meena/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Kavita/ })).toBeInTheDocument();
    await screen.findByText(/Online/);
  });

  it("explains that this browser has no voice support and keeps the fallbacks", async () => {
    mockApi();
    render(<App />);

    // jsdom has no SpeechRecognition, so this is the unsupported path.
    expect(
      await screen.findByText(/Is browser mein awaaz support nahi hai/),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Bolo \/ Speak/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Sunita/ })).toBeEnabled();
    expect(screen.getByLabelText("Likhkar dein")).toBeInTheDocument();
  });

  it("says the server is unreachable but leaves the samples usable", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("network down"))));
    render(<App />);

    expect(await screen.findByText(/Server se connection nahi bana/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Kavita/ })).toBeEnabled();
  });

  it("takes the language chosen in the single account-bar switch", () => {
    mockApi();
    render(<App />);

    // Home no longer carries its own toggle; the account bar announces the
    // choice and the whole app follows it.
    act(() => {
      window.dispatchEvent(new CustomEvent("asha-language", { detail: "en" }));
    });
    expect(screen.getByRole("heading", { level: 1, name: "Speak. We listen." })).toBeInTheDocument();
  });
});

describe("sample flow against a mocked backend", () => {
  it("extracts, reviews, and asks only the field that is not green", async () => {
    mockApi();
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: /Sunita/ }));

    expect(await screen.findByText("Aapne kya kaha")).toBeInTheDocument();
    expect(screen.getByText("150/100")).toBeInTheDocument();
    // Green field is listed but will not be asked about.
    expect(screen.getByText("Sunita")).toBeInTheDocument();
    // PROD-2: a cross-visit change is shown as a notice, not a danger banner.
    expect(
      screen.getByText("Pichhli visit se BP 130/85 se 150/100 hua hai. Confirm karein."),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Aage badhein" }));

    expect(await screen.findByText("BP 150 by 100, sahi hai?")).toBeInTheDocument();
    expect(screen.queryByText("Name sahi hai?")).toBeNull();
    // PROD-1: the reason is on screen, and asking why is a separate action.
    expect(
      screen.getByText("Ginti wali value hai, isliye dobara pooch rahe hain."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Kyun?" })).toBeInTheDocument();
  });

  it("confirms, shows the danger banner, and saves", async () => {
    mockApi();
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: /Sunita/ }));
    await screen.findByText("Aapne kya kaha");
    await user.click(screen.getByRole("button", { name: "Aage badhein" }));
    await screen.findByText("BP 150 by 100, sahi hai?");

    await user.click(screen.getByRole("button", { name: "Haan" }));

    expect(await screen.findByText("Dhyan dein")).toBeInTheDocument();
    expect(screen.getByText("This assists and does not diagnose.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Aage badhein" }));

    expect(await screen.findByText("Record save ho gaya.")).toBeInTheDocument();
  });

  it("raises the danger screen when the confirmed value became dangerous", async () => {
    // Extraction saw a safe value and raised nothing; the rules re-run on the
    // confirmed value and find a danger sign. This is the #116 fix end to end.
    const safe = { ...EXTRACT_RESPONSE, danger_alerts: [] };
    mockApi(safe, { danger_alerts: EXTRACT_RESPONSE.danger_alerts });
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: /Sunita/ }));
    await screen.findByText("Aapne kya kaha");
    await user.click(screen.getByRole("button", { name: "Aage badhein" }));
    await screen.findByText("BP 150 by 100, sahi hai?");
    await user.click(screen.getByRole("button", { name: "Haan" }));

    expect(await screen.findByText("Dhyan dein")).toBeInTheDocument();
  });

  it("never fabricates a result when extraction fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/health")) return json({ status: "ok", version: "0.1.0" });
        return json({ detail: "boom" }, 500);
      }),
    );
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: /Sunita/ }));

    expect(await screen.findByText(/Server se jawab nahi aaya/)).toBeInTheDocument();
    expect(screen.queryByText("Aapne kya kaha")).toBeNull();
    expect(screen.getByRole("button", { name: /Kavita/ })).toBeEnabled();
  });

  it("explains an empty result instead of showing a blank review", async () => {
    mockApi({
      normalized_transcript: "",
      fields: [],
      readback_plan: [],
      danger_alerts: [],
      meta: { visit_kind: "general", readback_cap: 4, thresholds: { green: 0.85, amber: 0.6 } },
    });
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: /Sunita/ }));

    expect(
      await screen.findByText(/koi field samajh nahi aaya/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Aage badhein" })).toBeNull();
  });

  it("offers the keypad after two unclear answers", async () => {
    mockApi();
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: /Sunita/ }));
    await screen.findByText("Aapne kya kaha");
    await user.click(screen.getByRole("button", { name: "Aage badhein" }));
    await screen.findByText("BP 150 by 100, sahi hai?");

    // "Nahi" asks for the right value; the keypad button is always available.
    await user.click(screen.getByRole("button", { name: "Nahi" }));
    expect(await screen.findByText("Sahi value bolein.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Number likhein" }));
    expect(await screen.findByText("Bade button dabayein.", { exact: false })).toBeInTheDocument();
  });
});

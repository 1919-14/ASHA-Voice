import { afterEach, describe, expect, it, vi } from "vitest";

import {
  asrConfidenceForRequest,
  combineCaptures,
  getRecognitionConstructor,
  isSpeechRecognitionSupported,
  mapSpeechError,
  parseFinalResult,
  pickVoice,
  recognitionLang,
  synthesisLang,
} from "./speech";

function voice(lang: string, name = `voice-${lang}`): SpeechSynthesisVoice {
  return { lang, name, default: false, localService: true, voiceURI: name } as SpeechSynthesisVoice;
}

function resultEvent(
  entries: { text: string; final: boolean; alternatives?: { text: string; confidence: number }[] }[],
  resultIndex = 0,
): SpeechRecognitionEventLike {
  const results = entries.map((entry) => {
    const alternatives = entry.alternatives ?? [{ text: entry.text, confidence: 0.8 }];
    const result = {
      isFinal: entry.final,
      length: alternatives.length,
    } as SpeechRecognitionResultLike;
    alternatives.forEach((alternative, index) => {
      result[index] = {
        transcript: alternative.text,
        confidence: alternative.confidence,
      };
    });
    return result;
  });

  const list = { length: results.length } as SpeechRecognitionResultListLike;
  results.forEach((result, index) => {
    list[index] = result;
  });

  return { resultIndex, results: list } as SpeechRecognitionEventLike;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("support detection", () => {
  it("reports unsupported when the API is absent", () => {
    expect(getRecognitionConstructor()).toBeNull();
    expect(isSpeechRecognitionSupported()).toBe(false);
  });

  it("finds the prefixed constructor Chrome also exposes", () => {
    const Stub = function Stub() {} as unknown as SpeechRecognitionConstructorLike;
    const target = window as unknown as { webkitSpeechRecognition?: unknown };
    target.webkitSpeechRecognition = Stub;
    try {
      expect(getRecognitionConstructor()).toBe(Stub);
      expect(isSpeechRecognitionSupported()).toBe(true);
    } finally {
      delete target.webkitSpeechRecognition;
    }
  });
});

describe("error mapping", () => {
  it.each([
    ["not-allowed", "denied"],
    ["service-not-allowed", "denied"],
    ["no-speech", "no-speech"],
    ["network", "network"],
    ["weird-code", "other"],
  ])("%s maps to %s", (code, expected) => {
    expect(mapSpeechError(code)).toBe(expected);
  });
});

describe("parseFinalResult", () => {
  it("returns null while only interim results exist", () => {
    expect(parseFinalResult(resultEvent([{ text: "sunita", final: false }]))).toBeNull();
  });

  it("returns the final transcript and its confidence", () => {
    const parsed = parseFinalResult(
      resultEvent([{ text: " Sunita saat mahine ", final: true, alternatives: [{ text: "Sunita saat mahine", confidence: 0.82 }] }]),
    );
    expect(parsed).not.toBeNull();
    expect(parsed?.transcript).toBe("Sunita saat mahine");
    expect(parsed?.confidence).toBeCloseTo(0.82);
  });

  it("keeps at most three alternatives", () => {
    const parsed = parseFinalResult(
      resultEvent([
        {
          text: "bp",
          final: true,
          alternatives: [
            { text: "a", confidence: 0.8 },
            { text: "b", confidence: 0.7 },
            { text: "c", confidence: 0.6 },
            { text: "d", confidence: 0.5 },
          ],
        },
      ]),
    );
    expect(parsed?.alternatives).toHaveLength(3);
  });

  it("joins several final results in order", () => {
    const parsed = parseFinalResult(
      resultEvent([
        { text: "Sunita", final: true },
        { text: "saat mahine", final: true },
      ]),
    );
    expect(parsed?.transcript).toBe("Sunita saat mahine");
  });
});

describe("pickVoice", () => {
  it("prefers an exact language match", () => {
    const voices = [voice("en-IN"), voice("hi-IN")];
    expect(pickVoice(voices, "hi-IN")?.lang).toBe("hi-IN");
  });

  it("falls back to the same primary subtag", () => {
    const voices = [voice("en-US"), voice("hi")];
    expect(pickVoice(voices, "hi-IN")?.lang).toBe("hi");
  });

  it("returns null when nothing matches", () => {
    expect(pickVoice([voice("en-US")], "hi-IN")).toBeNull();
  });

  it("returns null for an empty or missing list", () => {
    expect(pickVoice([], "hi-IN")).toBeNull();
    expect(pickVoice(null, "hi-IN")).toBeNull();
  });
});

describe("language mapping", () => {
  it("uses the Hindi model for Hinglish", () => {
    expect(recognitionLang("hinglish")).toBe("hi-IN");
    expect(recognitionLang("hi")).toBe("hi-IN");
    expect(recognitionLang("en")).toBe("en-IN");
  });

  it("maps synthesis the same way", () => {
    expect(synthesisLang("hinglish")).toBe("hi-IN");
    expect(synthesisLang("en")).toBe("en-IN");
  });
});

describe("combineCaptures", () => {
  it("joins phrases in order and keeps the unfinished tail", () => {
    const combined = combineCaptures(
      [
        { transcript: "Sunita, Rampur", alternatives: [], confidence: 0.8 },
        { transcript: "BP 150 by 100", alternatives: [], confidence: 0.6 },
      ],
      "saat mahine",
    );

    expect(combined.transcript).toBe("Sunita, Rampur BP 150 by 100 saat mahine");
  });

  it("averages utterance confidences rather than inventing a word score", () => {
    const combined = combineCaptures([
      { transcript: "ek", alternatives: [], confidence: 0.8 },
      { transcript: "do", alternatives: [], confidence: 0.4 },
    ]);

    expect(combined.confidence).toBeCloseTo(0.6);
    expect(combined.alternatives).toHaveLength(1);
    expect(combined.alternatives[0]?.text).toBe("ek do");
    expect(combined.alternatives[0]?.confidence).toBeCloseTo(0.6);
  });

  it("returns an empty capture when nothing was heard", () => {
    expect(combineCaptures([], "  ")).toEqual({
      transcript: "",
      alternatives: [],
      confidence: 0,
    });
  });
});

describe("asrConfidenceForRequest", () => {
  it("treats a browser zero as missing", () => {
    expect(asrConfidenceForRequest(0)).toBeUndefined();
  });

  it("drops NaN and negative values", () => {
    expect(asrConfidenceForRequest(Number.NaN)).toBeUndefined();
    expect(asrConfidenceForRequest(-0.2)).toBeUndefined();
  });

  it("passes a real utterance confidence through", () => {
    expect(asrConfidenceForRequest(0.87)).toBe(0.87);
  });

  it("clamps a value above one", () => {
    expect(asrConfidenceForRequest(1.4)).toBe(1);
  });
});

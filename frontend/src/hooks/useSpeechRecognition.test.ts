import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useSpeechRecognition } from "./useSpeechRecognition";

class FakeRecognition {
  static all: FakeRecognition[] = [];

  lang = "";
  continuous = false;
  interimResults = false;
  maxAlternatives = 0;
  started = 0;

  onstart: (() => void) | null = null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;

  constructor() {
    FakeRecognition.all.push(this);
  }

  start() {
    this.started += 1;
    this.onstart?.();
  }

  stop() {
    this.onend?.();
  }

  abort() {}

  final(text: string) {
    const result = {
      isFinal: true,
      length: 1,
      0: { transcript: text, confidence: 0.9 },
    };
    const results = { length: 1, 0: result };
    this.onresult?.({
      resultIndex: 0,
      results,
    } as unknown as SpeechRecognitionEventLike);
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeRecognition.all = [];
  const target = window as unknown as { webkitSpeechRecognition?: unknown };
  target.webkitSpeechRecognition = FakeRecognition;
});

afterEach(() => {
  vi.useRealTimers();
  const target = window as unknown as { webkitSpeechRecognition?: unknown };
  delete target.webkitSpeechRecognition;
});

describe("useSpeechRecognition with keepListening", () => {
  it("reports a phrase without ending, then reopens the microphone after the pause", () => {
    const onResult = vi.fn();
    const { result } = renderHook(() => useSpeechRecognition({ lang: "hinglish", onResult }));

    act(() => result.current.start({ keepListening: true }));
    const recognition = FakeRecognition.all[0];
    expect(recognition).toBeDefined();
    expect(result.current.listening).toBe(true);

    act(() => recognition?.final("Sunita, Rampur"));
    expect(onResult).toHaveBeenCalledTimes(1);
    // The browser would end the session here; the screen must not move on.
    expect(result.current.listening).toBe(true);

    act(() => recognition?.stop()); // the browser's session end
    act(() => {
      vi.advanceTimersByTime(400);
    });

    expect(recognition?.started).toBe(2);
    expect(onResult).toHaveBeenCalledTimes(1);
  });

  it("stops cleanly when the worker finishes, with no restart afterwards", () => {
    const onResult = vi.fn();
    const onFailure = vi.fn();
    const { result } = renderHook(() =>
      useSpeechRecognition({ lang: "hinglish", onResult, onFailure }),
    );

    act(() => result.current.start({ keepListening: true }));
    const recognition = FakeRecognition.all[0];
    act(() => recognition?.final("Sunita"));
    act(() => result.current.stop());
    act(() => {
      vi.advanceTimersByTime(1000);
    });

    expect(recognition?.started).toBe(1);
    expect(onFailure).not.toHaveBeenCalled();
    expect(result.current.listening).toBe(false);
  });
});

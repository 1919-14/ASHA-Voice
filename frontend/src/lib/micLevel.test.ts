import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getMicStream,
  isMicReserved,
  publishMicStream,
  reserveMic,
  resetMicLevel,
  subscribeMicStream,
} from "./micLevel";

const fakeStream = { id: "stream" } as unknown as MediaStream;

describe("micLevel", () => {
  beforeEach(() => {
    resetMicLevel();
  });

  it("starts empty and unreserved", () => {
    expect(getMicStream()).toBeNull();
    expect(isMicReserved()).toBe(false);
  });

  it("marks the microphone reserved before a capture opens", () => {
    reserveMic();
    expect(isMicReserved()).toBe(true);
  });

  it("gives a late subscriber the current stream", () => {
    publishMicStream(fakeStream);
    const seen = vi.fn();
    subscribeMicStream(seen);
    expect(seen).toHaveBeenCalledWith(fakeStream);
    expect(getMicStream()).toBe(fakeStream);
  });

  it("tells every subscriber when the stream is released", () => {
    const first = vi.fn();
    const second = vi.fn();
    subscribeMicStream(first);
    subscribeMicStream(second);
    publishMicStream(fakeStream);
    publishMicStream(null);
    expect(first).toHaveBeenLastCalledWith(null);
    expect(second).toHaveBeenLastCalledWith(null);
  });

  it("stops calling a listener after unsubscribe", () => {
    const seen = vi.fn();
    const unsubscribe = subscribeMicStream(seen);
    unsubscribe();
    publishMicStream(fakeStream);
    expect(seen).toHaveBeenCalledTimes(1);
    expect(seen).toHaveBeenCalledWith(null);
  });
});

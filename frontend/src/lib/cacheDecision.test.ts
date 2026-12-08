import { describe, expect, it } from "vitest";

import { cacheDecision } from "./cacheDecision";

describe("service worker cache decisions", () => {
  it("sends navigations to the network first so a deploy cannot strand the shell", () => {
    expect(cacheDecision("/", "navigate")).toBe("network-first");
    expect(cacheDecision("/tracker", "navigate")).toBe("network-first");
    expect(cacheDecision("/index.html")).toBe("network-first");
  });

  it("never answers an API call from the cache", () => {
    expect(cacheDecision("/api/health")).toBe("network-only");
    expect(cacheDecision("/api/records/sync")).toBe("network-only");
    expect(cacheDecision("/api/extract", "navigate")).toBe("network-first");
  });

  it("keeps hashed assets cache-first", () => {
    expect(cacheDecision("/assets/index-abc123.js")).toBe("cache-first");
    expect(cacheDecision("/assets/index-abc123.css")).toBe("cache-first");
    expect(cacheDecision("/assets/noto-sans-devanagari.woff2")).toBe("cache-first");
  });

  it("does not cache patient, queue or audio paths", () => {
    expect(cacheDecision("/audio/visit-1.webm")).toBe("network-only");
    expect(cacheDecision("/transcripts/today.json")).toBe("network-only");
    expect(cacheDecision("/records/visit-1")).toBe("network-only");
  });

  it("always checks the worker and manifest with the network", () => {
    expect(cacheDecision("/sw.js")).toBe("network-first");
    expect(cacheDecision("/manifest.webmanifest")).toBe("network-first");
  });
});

/**
 * What the service worker is allowed to keep (WF-D2).
 *
 * The rule is narrow on purpose. The app shell and hashed assets are safe to
 * cache; anything that could hold a patient's voice, transcript or visit is not.
 * A stale shell must never win either, so navigation goes to the network first.
 */

export type CacheDecision = "network-first" | "cache-first" | "network-only";

/** Hash to route through the shell's network-first path. */
const NAVIGATION_SHELL = "navigation-shell";

export function cacheDecision(url: string, mode: "navigate" | "fetch" = "fetch"): CacheDecision {
  let parsed: URL;
  try {
    parsed = new URL(url, "https://device.local");
  } catch {
    return "network-only";
  }

  if (mode === "navigate" || parsed.pathname === "/" || parsed.pathname.endsWith(".html")) {
    return "network-first";
  }

  const path = parsed.pathname;
  // No API call is ever answered from the cache, including error bodies.
  if (path.startsWith("/api/")) return "network-only";
  // The worker and its manifest must always be checked with the network.
  if (path === "/sw.js" || path === "/manifest.webmanifest" || path === "/registerSW.js") {
    return "network-first";
  }
  // Audio and anything that could be a person's data is never cached.
  if (/\.(webm|mp3|wav|m4a|ogg|json)$/i.test(path)) return "network-only";
  if (/^\/(records?|patients?|queue|audio|transcripts?)(\/|$)/.test(path)) {
    return "network-only";
  }
  // Vite emits content-hashed assets, so a cached copy cannot go stale.
  if (path.startsWith("/assets/")) return "cache-first";

  return "network-first";
}

/** The route name used by the Workbox navigation fallback. */
export const NAVIGATION_CACHE_ROUTE = NAVIGATION_SHELL;

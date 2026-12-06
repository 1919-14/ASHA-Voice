/**
 * FED-2: the opt-in, simulated federated-analytics report.
 *
 * The worker's correction counts stay clipped, are perturbed on this device with
 * Laplacian noise (epsilon 1), and are then posted. The server publishes a key only
 * when at least three devices reported it. This is analytics, not federated
 * learning, and there is no secure aggregation.
 */

import type { FedReport } from "../api/types";

const SHARE_KEY = "asha-voice-share";
const DEVICE_KEY = "asha-voice-device";

export function isSharing(): boolean {
  try {
    return localStorage.getItem(SHARE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setSharing(enabled: boolean): void {
  try {
    if (enabled) localStorage.setItem(SHARE_KEY, "1");
    else localStorage.removeItem(SHARE_KEY);
  } catch {
    // A blocked storage means sharing stays off.
  }
}

function deviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_KEY);
    if (existing) return existing;
    const fresh =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : Math.random().toString(36).slice(2);
    localStorage.setItem(DEVICE_KEY, fresh);
    return fresh;
  } catch {
    return "anonymous-device";
  }
}

/** Pure apart from `Math.random`, so the shape can be unit tested. */
export function reportFor(
  corrections: Record<string, number>,
  epsilon = 1,
  random: () => number = Math.random,
): FedReport {
  const entries = Object.entries(corrections)
    .map(([key, count]) => ({
      key,
      kind: "field",
      // Clip before noise: one device cannot dominate the published sum.
      count: Math.min(10, Math.max(0, count)),
    }))
    .filter((entry) => entry.count > 0)
    .map((entry) => {
      const noise =
        -Math.log(1 - 2 * Math.abs(random() - 0.5)) *
        (1 / epsilon) *
        Math.sign(random() - 0.5);
      return { ...entry, count: Math.max(0, Math.round(entry.count + noise)) };
    })
    .filter((entry) => entry.count > 0);
  return { device_id: deviceId(), epsilon, entries };
}

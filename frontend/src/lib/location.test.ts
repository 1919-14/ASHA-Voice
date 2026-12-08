import { describe, expect, it, vi } from "vitest";

import type { LocalLocation, VisitRecord } from "../api/types";
import {
  accuracyLabel,
  LocationError,
  mapsUrl,
  requestCurrentLocation,
  withoutLocalLocation,
} from "./location";

const location: LocalLocation = {
  lat: 28.613939,
  lng: 77.209021,
  accuracy_m: 12.4,
  captured_at: "2026-12-08T10:00:00.000Z",
};

describe("local location", () => {
  it("builds a plain Google Maps URL without an API key", () => {
    expect(mapsUrl(location)).toBe("https://www.google.com/maps?q=28.613939,77.209021");
  });

  it("formats accuracy honestly", () => {
    expect(accuracyLabel(location)).toBe("±12 m");
    expect(accuracyLabel({ ...location, accuracy_m: null })).toBe("accuracy unknown");
  });

  it("strips the local field from the record sent to the server", () => {
    const record = {
      id: "visit-1",
      local_location: location,
    } as VisitRecord;
    const remote = withoutLocalLocation(record);
    expect(remote).not.toHaveProperty("local_location");
    expect(record.local_location).toEqual(location);
  });

  it("returns coordinates only after an explicit request", async () => {
    const getCurrentPosition = vi.fn((success: PositionCallback) =>
      success({
        coords: { latitude: 26.8, longitude: 80.9, accuracy: 20 },
        timestamp: Date.parse("2026-12-08T10:00:00Z"),
      } as GeolocationPosition),
    );
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: { getCurrentPosition },
    });

    await expect(requestCurrentLocation()).resolves.toEqual({
      lat: 26.8,
      lng: 80.9,
      accuracy_m: 20,
      captured_at: "2026-12-08T10:00:00.000Z",
    });
    expect(getCurrentPosition).toHaveBeenCalledWith(
      expect.any(Function),
      expect.any(Function),
      expect.objectContaining({ enableHighAccuracy: true }),
    );
  });

  it("maps a permission denial to an honest failure", async () => {
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: {
        getCurrentPosition: (_ok: unknown, fail: PositionErrorCallback) =>
          fail({ code: 1, PERMISSION_DENIED: 1, TIMEOUT: 2 } as unknown as GeolocationPositionError),
      },
    });

    await expect(requestCurrentLocation()).rejects.toMatchObject({
      reason: "denied",
    });
    await expect(requestCurrentLocation()).rejects.toBeInstanceOf(LocationError);
  });
});

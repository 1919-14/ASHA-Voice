/**
 * WF-C4: an explicit, local-only location capture.
 *
 * Browser geolocation is the phone's position at the moment the worker taps the
 * button, not the patient's verified address. Coordinates never enter an API
 * payload, a summary or a federated report; they stay in the device record.
 */

import type { LocalLocation, VisitRecord } from "../api/types";

export type LocationFailure = "unsupported" | "denied" | "timeout" | "unavailable";

export class LocationError extends Error {
  readonly reason: LocationFailure;

  constructor(reason: LocationFailure) {
    super(reason);
    this.name = "LocationError";
    this.reason = reason;
  }
}

export function mapsUrl(location: LocalLocation): string {
  const compact = (value: number) => value.toFixed(6).replace(/\.?0+$/, "");
  return `https://www.google.com/maps?q=${compact(location.lat)},${compact(location.lng)}`;
}

export function accuracyLabel(location: LocalLocation): string {
  return location.accuracy_m === null
    ? "accuracy unknown"
    : `±${Math.round(location.accuracy_m)} m`;
}

/** A deliberate device-local copy; the server never sees this field. */
export function withoutLocalLocation(record: VisitRecord): VisitRecord {
  const copy = { ...record };
  delete copy.local_location;
  delete copy.worker_id;
  return copy;
}

export function requestCurrentLocation(): Promise<LocalLocation> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return Promise.reject(new LocationError("unsupported"));
  }
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy_m: Number.isFinite(position.coords.accuracy)
            ? position.coords.accuracy
            : null,
          captured_at: new Date(position.timestamp || Date.now()).toISOString(),
        });
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          reject(new LocationError("denied"));
        } else if (error.code === error.TIMEOUT) {
          reject(new LocationError("timeout"));
        } else {
          reject(new LocationError("unavailable"));
        }
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    );
  });
}

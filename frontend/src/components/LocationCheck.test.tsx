import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { LocalLocation } from "../api/types";
import LocationCheck from "./LocationCheck";

function mockPosition(ok: boolean) {
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: {
      getCurrentPosition: (success: PositionCallback, fail: PositionErrorCallback) => {
        if (ok) {
          success({
            coords: { latitude: 28.6139, longitude: 77.209, accuracy: 15 },
            timestamp: Date.parse("2026-12-08T10:00:00Z"),
          } as GeolocationPosition);
        } else {
          fail({ code: 1, PERMISSION_DENIED: 1, TIMEOUT: 2 } as unknown as GeolocationPositionError);
        }
      },
    },
  });
}

const location: LocalLocation = {
  lat: 28.6139,
  lng: 77.209,
  accuracy_m: 15,
  captured_at: "2026-12-08T10:00:00.000Z",
};

describe("LocationCheck", () => {
  it("captures only when ticked and shows a local map link", async () => {
    mockPosition(true);
    const onChange = vi.fn();
    function Host() {
      return <LocationCheck location={null} lang="en" onChange={onChange} />;
    }
    render(<Host />);

    const checkbox = screen.getByRole("checkbox", { name: /Use my phone's current location/ });
    expect(checkbox).not.toBeChecked();
    fireEvent.click(checkbox);

    await waitFor(() => expect(onChange).toHaveBeenCalled());
    expect(onChange.mock.calls[0]?.[0]).toMatchObject({ lat: 28.6139, lng: 77.209 });
  });

  it("renders the map for an existing location and clears it", () => {
    const onChange = vi.fn();
    render(<LocationCheck location={location} lang="en" onChange={onChange} />);

    expect(screen.getByRole("checkbox")).toBeChecked();
    const map = screen.getByRole("link", { name: /Open in Google Maps/ });
    expect(map).toHaveAttribute("href", "https://www.google.com/maps?q=28.6139,77.209");
    expect(map).toHaveAttribute("rel", "noopener noreferrer");

    fireEvent.click(screen.getByRole("checkbox"));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("keeps the address path usable when permission is denied", async () => {
    mockPosition(false);
    render(<LocationCheck location={null} lang="en" onChange={() => undefined} />);
    fireEvent.click(screen.getByRole("checkbox"));

    expect(await screen.findByText(/Location permission is off/)).toBeInTheDocument();
    expect(screen.getByRole("checkbox")).not.toBeChecked();
  });
});

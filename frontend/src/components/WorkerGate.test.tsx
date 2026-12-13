import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import WorkerGate from "./WorkerGate";
import { createProfile, loadProfile } from "../lib/profile";

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("fetch", vi.fn(() => Promise.resolve({ ok: true })));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const input = {
  name: "Sunita Devi",
  mobile: "9876543210",
  village: "Rampur",
  subcentre: "Rampur SC",
};

describe("WorkerGate", () => {
  it("creates the first local profile and then opens the app", async () => {
    render(
      <WorkerGate>
        <div>APP CONTENT</div>
      </WorkerGate>,
    );

    expect(await screen.findByText(/Is phone ka worker profile/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Naam"), { target: { value: input.name } });
    fireEvent.change(screen.getByLabelText("Mobile (10 ank)"), {
      target: { value: input.mobile },
    });
    fireEvent.change(screen.getByLabelText("Gaon"), { target: { value: input.village } });
    fireEvent.change(screen.getByLabelText("Sub-centre"), {
      target: { value: input.subcentre },
    });
    fireEvent.change(screen.getByLabelText("4-digit PIN"), { target: { value: "1234" } });
    fireEvent.change(screen.getByLabelText("PIN dobara"), { target: { value: "1234" } });
    fireEvent.click(screen.getByRole("button", { name: /Profile bana kar shuru karein/ }));

    expect(await screen.findByText("APP CONTENT")).toBeInTheDocument();
    expect(loadProfile()?.name).toBe(input.name);
  });

  it("takes only Indian 10-digit mobiles and trims a pasted +91", async () => {
    render(
      <WorkerGate>
        <div>APP CONTENT</div>
      </WorkerGate>,
    );
    await screen.findByText(/Is phone ka worker profile/);
    fireEvent.change(screen.getByLabelText("Naam"), { target: { value: input.name } });
    fireEvent.change(screen.getByLabelText("Gaon"), { target: { value: input.village } });
    fireEvent.change(screen.getByLabelText("Sub-centre"), {
      target: { value: input.subcentre },
    });
    fireEvent.change(screen.getByLabelText("4-digit PIN"), { target: { value: "1234" } });
    fireEvent.change(screen.getByLabelText("PIN dobara"), { target: { value: "1234" } });

    const mobile = screen.getByLabelText("Mobile (10 ank)");
    fireEvent.change(mobile, { target: { value: "1234567890" } });
    fireEvent.click(screen.getByRole("button", { name: /Profile bana kar shuru karein/ }));
    expect(await screen.findByText(/6, 7, 8 ya 9 se shuru hota hai/)).toBeInTheDocument();
    expect(loadProfile()).toBeNull();

    fireEvent.change(mobile, { target: { value: "+91 98765 43210" } });
    expect(mobile).toHaveValue("9876543210");
    expect(screen.getByText("+91")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Profile bana kar shuru karein/ }));
    expect(await screen.findByText("APP CONTENT")).toBeInTheDocument();
    expect(loadProfile()?.mobile).toBe("9876543210");
  });

  it("requires the correct PIN on a later visit", async () => {
    await createProfile(input, "1234");
    render(
      <WorkerGate>
        <div>APP CONTENT</div>
      </WorkerGate>,
    );

    expect(await screen.findByText(/Namaste, Sunita Devi/)).toBeInTheDocument();
    await waitFor(() =>
      expect(vi.mocked(fetch)).toHaveBeenCalledWith(
        "/api/health",
        expect.objectContaining({ cache: "no-store" }),
      ),
    );
    fireEvent.change(screen.getByLabelText("4-digit PIN"), { target: { value: "0000" } });
    fireEvent.click(screen.getByRole("button", { name: "Khulein" }));
    expect(await screen.findByText(/Galat PIN/)).toBeInTheDocument();
    expect(screen.queryByText("APP CONTENT")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("4-digit PIN"), { target: { value: "1234" } });
    fireEvent.click(screen.getByRole("button", { name: "Khulein" }));
    expect(await screen.findByText("APP CONTENT")).toBeInTheDocument();
  });

  it("does not wipe until the confirmation word is typed", async () => {
    await createProfile(input, "1234");
    render(
      <WorkerGate>
        <div>APP CONTENT</div>
      </WorkerGate>,
    );
    await screen.findByText(/Namaste, Sunita Devi/);

    fireEvent.click(screen.getByRole("button", { name: "PIN bhool gaye?" }));
    const wipe = screen.getByRole("button", { name: "Sab local data mitao" });
    expect(wipe).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/Confirm karne ke liye MITAO likhein/), {
      target: { value: "MITAO" },
    });
    expect(wipe).toBeEnabled();
    fireEvent.click(wipe);

    await waitFor(() => expect(loadProfile()).toBeNull());
    expect(await screen.findByText(/Is phone ka worker profile/)).toBeInTheDocument();
  });
});

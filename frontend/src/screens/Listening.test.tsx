import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { copyFor } from "../i18n";
import Listening from "./Listening";

describe("Listening", () => {
  it("shows every phrase heard so far while the microphone stays open", () => {
    render(
      <Listening
        copy={copyFor("hinglish")}
        heard="Sunita, Rampur"
        interim="BP 150"
        onDone={() => {}}
        onCancel={() => {}}
      />,
    );

    expect(screen.getByText(/Sunita, Rampur/)).toBeInTheDocument();
    expect(screen.getByText(/BP 150/)).toBeInTheDocument();
    expect(screen.getByText(/Ab tak suna/)).toBeInTheDocument();
  });

  it("explains that a pause is allowed and Done finishes the note", () => {
    render(
      <Listening copy={copyFor("en")} heard="" interim="" onDone={() => {}} onCancel={() => {}} />,
    );

    expect(screen.getByText(/pause to think/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Done" })).toBeInTheDocument();
  });

  it("only finishes when Done is pressed, never on its own", async () => {
    const onDone = vi.fn();
    render(
      <Listening copy={copyFor("hinglish")} heard="Sunita" interim="" onDone={onDone} onCancel={() => {}} />,
    );

    expect(onDone).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Ho gaya" }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});

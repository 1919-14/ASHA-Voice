import type { ComponentProps } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { copyFor } from "../i18n";
import { buildAudioClip, type AudioClip } from "../lib/audioQueue";
import AudioQueue from "./AudioQueue";

const copy = copyFor("en");
const clip: AudioClip = buildAudioClip({
  blob: new Blob(["voice"], { type: "audio/webm" }),
  durationMs: 2000,
  lang: "en",
  workerId: "worker-1",
  now: 1000,
});

function setup(overrides: Partial<ComponentProps<typeof AudioQueue>> = {}) {
  return render(
    <AudioQueue
      copy={copy}
      lang="en"
      clips={[clip]}
      hasKey={false}
      onSave={() => undefined}
      onTranscribe={() => undefined}
      onDelete={() => undefined}
      {...overrides}
    />,
  );
}

describe("AudioQueue", () => {
  it("keeps a clip for manual review when no cloud key exists", () => {
    setup();
    expect(screen.getAllByText(copy.audioQueueNoKey).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: copy.audioQueueTranscribe })).toBeNull();
    expect(screen.getByRole("button", { name: copy.audioQueueDelete })).toBeInTheDocument();
  });

  it("requires explicit per-clip consent before cloud transcription", async () => {
    const user = userEvent.setup();
    const onTranscribe = vi.fn();
    setup({ hasKey: true, onTranscribe });

    const button = screen.getByRole("button", { name: copy.audioQueueTranscribe });
    expect(button).toBeDisabled();

    await user.click(screen.getByRole("checkbox"));
    expect(button).toBeEnabled();
    await user.click(button);
    expect(onTranscribe).toHaveBeenCalledWith(clip);
  });

  it("deletes a clip only through the explicit action", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    setup({ onDelete });

    await user.click(screen.getByRole("button", { name: copy.audioQueueDelete }));
    expect(onDelete).toHaveBeenCalledWith(clip);
  });

  it("states the local storage and retention boundary", () => {
    setup();
    expect(screen.getByText(copy.audioQueueLocalOnly)).toBeInTheDocument();
    expect(screen.getByText(copy.audioQueueDeleteHint)).toBeInTheDocument();
  });
});

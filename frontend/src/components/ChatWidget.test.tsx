import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ChatWidget from "./ChatWidget";

const reply = {
  reply: "Records screen par pending records dikhte hain.",
  engine: "groq-chat",
  llm_status: "ok",
};

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal(
    "fetch",
    vi.fn(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve(reply) } as Response),
    ),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ChatWidget", () => {
  it("opens from the round face button, greets, and closes again", async () => {
    render(<ChatWidget lang="hinglish" screen="records" phase="saved" />);

    fireEvent.click(screen.getByRole("button", { name: "Madad bot kholen" }));

    expect(screen.getByRole("dialog", { name: "ASHA Sahayak" })).toBeInTheDocument();
    expect(screen.getByText(/Namaste! Main ASHA Sahayak hoon/)).toBeInTheDocument();
    expect(screen.getByText("Purana record kahan milega?")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Band karein" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("sends the screen context and shows the reply", async () => {
    render(<ChatWidget lang="hinglish" screen="records" phase="saved" focus="" />);
    fireEvent.click(screen.getByRole("button", { name: "Madad bot kholen" }));
    fireEvent.click(screen.getByText("Purana record kahan milega?"));

    expect(await screen.findByText(reply.reply)).toBeInTheDocument();

    const call = vi.mocked(fetch).mock.calls[0];
    expect(call?.[0]).toBe("/api/chat");
    const body = JSON.parse(String(call?.[1]?.body));
    expect(body.screen).toBe("records");
    expect(body.phase).toBe("saved");
    expect(body.lang).toBe("hinglish");
    expect(body.messages.at(-1)).toEqual({
      role: "user",
      content: "Purana record kahan milega?",
    });
    // The greeting is local; the server never sees it.
    expect(body.messages).toHaveLength(1);
  });

  it("keeps the input in the question's language and only sends the field name", async () => {
    render(<ChatWidget lang="hi" screen="verifying" phase="verifying" focus="bp" />);
    fireEvent.click(screen.getByRole("button", { name: "सहायक बॉट खोलें" }));

    const input = screen.getByLabelText("सवाल लिखें…");
    fireEvent.change(input, { target: { value: "संख्या कैसे सुधारें?" } });
    fireEvent.click(screen.getByRole("button", { name: "भेजें" }));

    await waitFor(() => expect(vi.mocked(fetch)).toHaveBeenCalled());
    const body = JSON.parse(String(vi.mocked(fetch).mock.calls[0]?.[1]?.body));
    expect(body.focus).toBe("bp");
    expect(body.lang).toBe("hi");
    expect(body.messages.at(-1).content).toBe("संख्या कैसे सुधारें?");
  });
});

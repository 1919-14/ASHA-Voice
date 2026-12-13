/**
 * The in-app helper: a round face button on every screen, and a panel that opens
 * and closes on top of it.
 *
 * What it sends is deliberately small: the conversation, the current screen name
 * and the field being asked. No transcript, no patient name, no phone number and
 * no RCH ID ever leave the app here.
 *
 * Speech in both directions follows the app language: the mic records a clip and
 * sends it to the same cloud transcriber the visit flow uses, and a reply is read
 * out with the browser voice when one exists for the language.
 */

import { useCallback, useEffect, useRef, useState } from "react";

import { sendChat, transcribeAudio } from "../api/client";
import type { Lang } from "../api/types";
import { chatCopyFor, suggestionsFor } from "../chat";
import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";
import ChatIcon from "./ChatIcon";

interface Line {
  role: "user" | "assistant";
  text: string;
  /** Written on this device (the greeting) and never sent to the server. */
  local?: boolean;
}

interface ChatWidgetProps {
  lang: Lang;
  /** The screen or flow step the worker is looking at. */
  screen: string;
  /** The visit machine phase, for the panel's context line. */
  phase: string;
  /** The field on the Verify screen, if one is being asked. */
  focus?: string;
}

const MAX_INPUT = 600;
const MAX_KEPT = 24;
const MAX_HISTORY = 8;
const MAX_RECORD_MS = 20_000;

export default function ChatWidget({ lang, screen, phase, focus = "" }: ChatWidgetProps) {
  const copy = chatCopyFor(lang);
  const speech = useSpeechSynthesis(lang);
  const { speak, cancel: cancelSpeech, available: voiceAvailable } = speech;

  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [voice, setVoice] = useState(true);
  const [recording, setRecording] = useState(false);

  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<BlobPart[]>([]);
  const timer = useRef<number | null>(null);
  const askRef = useRef<(text: string) => void>(() => undefined);

  const ask = useCallback(
    async (raw: string) => {
      const text = raw.trim().slice(0, MAX_INPUT);
      if (!text) return;

      setError("");
      setBusy(true);
      setInput("");

      const withQuestion: Line[] = [...lines, { role: "user", text }];
      setLines(withQuestion.slice(-MAX_KEPT));

      try {
        const response = await sendChat(
          withQuestion
            .filter((line) => !line.local)
            .slice(-MAX_HISTORY)
            .map((line) => ({ role: line.role, content: line.text })),
          lang,
          screen,
          phase,
          focus,
        );
        setLines((previous) =>
          [...previous, { role: "assistant" as const, text: response.reply }].slice(-MAX_KEPT),
        );
        if (voice && voiceAvailable) speak(response.reply);
      } catch {
        setError(copy.error);
      } finally {
        setBusy(false);
      }
    },
    [lines, lang, screen, phase, focus, voice, voiceAvailable, speak, copy.error],
  );

  askRef.current = (text: string) => void ask(text);

  const stopRecording = useCallback(() => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    recorder.current?.stop();
    recorder.current = null;
    setRecording(false);
  }, []);

  // A closed panel must not keep speaking or holding the microphone.
  useEffect(() => {
    if (open) return;
    cancelSpeech();
    stopRecording();
  }, [open, cancelSpeech, stopRecording]);

  useEffect(() => () => stopRecording(), [stopRecording]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [lines, open, busy]);

  const openPanel = () => {
    setOpen(true);
    setError("");
    // The greeting is local: it costs no call and says what the helper is for.
    setLines((previous) =>
      previous.length > 0 ? previous : [{ role: "assistant", text: copy.greeting, local: true }],
    );
    if (typeof window !== "undefined" && window.matchMedia?.("(pointer: fine)").matches) {
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  };

  const send = () => {
    if (busy) return;
    void ask(input);
  };

  const record = async () => {
    if (recording) {
      stopRecording();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(copy.micDenied);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const media = new MediaRecorder(stream);
      chunks.current = [];
      media.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.current.push(event.data);
      };
      media.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        if (chunks.current.length === 0) return;
        const blob = new Blob(chunks.current, { type: media.mimeType || "audio/webm" });
        setBusy(true);
        setError("");
        transcribeAudio(blob, lang)
          .then((result) => {
            setBusy(false);
            askRef.current(result.text);
          })
          .catch(() => {
            setBusy(false);
            setError(copy.error);
          });
      };
      recorder.current = media;
      setRecording(true);
      media.start();
      timer.current = window.setTimeout(stopRecording, MAX_RECORD_MS);
    } catch {
      setRecording(false);
      setError(copy.micDenied);
    }
  };

  const chips = suggestionsFor(lang, screen);
  const showChips = lines.filter((line) => line.role === "user").length === 0;

  return (
    <>
      {open ? (
        <section className="chat__panel" role="dialog" aria-label={copy.title}>
          <header className="chat__head">
            <span className="chat__badge" aria-hidden="true">
              <ChatIcon name="chat" size={18} />
            </span>
            <div className="chat__heading">
              <h2 className="chat__title">{copy.title}</h2>
              <p className="chat__sub">{copy.hint}</p>
            </div>
            <div className="chat__tools">
              {voiceAvailable ? (
                <button
                  type="button"
                  className="chat__tool"
                  aria-pressed={voice}
                  aria-label={voice ? copy.voiceOn : copy.voiceOff}
                  title={voice ? copy.voiceOn : copy.voiceOff}
                  onClick={() => {
                    if (voice) cancelSpeech();
                    setVoice((value) => !value);
                  }}
                >
                  <ChatIcon name={voice ? "volume" : "mute"} size={17} />
                </button>
              ) : null}
              <button
                type="button"
                className="chat__tool chat__tool--close"
                aria-label={copy.close}
                onClick={() => setOpen(false)}
              >
                <ChatIcon name="close" size={18} />
              </button>
            </div>
          </header>

          <div className="chat__lines" ref={listRef} aria-live="polite">
            {lines.map((line, index) => (
              <div
                className={`chat__line chat__line--${line.role}`}
                key={`${index}-${line.text.slice(0, 12)}`}
              >
                <span className="chat__who">
                  {line.role === "assistant" ? copy.title : copy.you}
                </span>
                <p className="chat__bubble">{line.text}</p>
                {line.role === "assistant" && voiceAvailable ? (
                  <button
                    type="button"
                    className="chat__replay"
                    onClick={() => speak(line.text)}
                  >
                    {copy.replay}
                  </button>
                ) : null}
              </div>
            ))}

            {busy ? (
              <p className="chat__status" role="status">
                <span className="working__dot" aria-hidden="true" />
                {recording ? copy.listening : copy.thinking}
              </p>
            ) : null}

            {showChips ? (
              <div className="chat__chips">
                {chips.map((chip) => (
                  <button
                    type="button"
                    className="chat__chip"
                    key={chip}
                    onClick={() => void ask(chip)}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {error ? (
            <p className="chat__status chat__status--error" role="alert">
              {error}
            </p>
          ) : null}

          <form
            className="chat__form"
            onSubmit={(event) => {
              event.preventDefault();
              send();
            }}
          >
            <button
              type="button"
              className={recording ? "chat__mic chat__mic--on" : "chat__mic"}
              aria-pressed={recording}
              aria-label={recording ? copy.listening : copy.listen}
              title={recording ? copy.listening : copy.listen}
              onClick={() => void record()}
            >
              <ChatIcon name={recording ? "stop" : "mic"} size={18} />
            </button>
            <input
              ref={inputRef}
              className="chat__input"
              aria-label={copy.placeholder}
              placeholder={copy.placeholder}
              maxLength={MAX_INPUT}
              value={recording ? copy.listening : input}
              readOnly={recording}
              onChange={(event) => setInput(event.target.value)}
            />
            <button
              type="submit"
              className="chat__send"
              disabled={busy || recording || input.trim().length === 0}
            >
              {copy.send}
            </button>
          </form>

          <p className="chat__note">{copy.note}</p>
        </section>
      ) : null}

      <div className="chat">
        <button
          type="button"
          className="chat__fab"
          aria-label={copy.open}
          aria-expanded={open}
          title={copy.open}
          onClick={() => (open ? setOpen(false) : openPanel())}
        >
          <span className="chat__fabIcon" aria-hidden="true">
            <ChatIcon name="chat" size={19} />
          </span>
          <span className="chat__fabText">{copy.launcher}</span>
        </button>
      </div>
    </>
  );
}

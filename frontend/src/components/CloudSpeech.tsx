import { useEffect, useRef, useState } from "react";

import type { Copy } from "../i18n";

export interface CloudSpeechProps {
  copy: Copy;
  disabled: boolean;
  onAudio: (blob: Blob) => void;
}

const MAX_MS = 30_000;

/** Hold-to-talk is unreliable on phones; tap start, tap stop, hard stop at 30 s. */
export default function CloudSpeech({ copy, disabled, onAudio }: CloudSpeechProps) {
  const [recording, setRecording] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<BlobPart[]>([]);
  const timer = useRef<number | null>(null);

  const stop = () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    recorder.current?.stop();
    recorder.current = null;
    setRecording(false);
  };

  useEffect(() => () => stop(), []);

  const start = async () => {
    if (recording || disabled) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const media = new MediaRecorder(stream);
      chunks.current = [];

      media.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.current.push(event.data);
      };
      media.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        if (chunks.current.length > 0) {
          onAudio(new Blob(chunks.current, { type: media.mimeType || "audio/webm" }));
        }
      };

      recorder.current = media;
      media.start();
      setRecording(true);
      timer.current = window.setTimeout(stop, MAX_MS);
    } catch {
      setRecording(false);
    }
  };

  return (
    <div className="cloudspeech">
      <button
        type="button"
        className={recording ? "pill pill--solid" : "pill pill--outline"}
        onClick={() => (recording ? stop() : void start())}
        disabled={disabled && !recording}
        aria-pressed={recording}
      >
        {recording ? copy.stopRecording : copy.startRecording}
      </button>
      {recording ? (
        <p className="screen__hint" role="status" aria-live="polite">
          {copy.recording}
        </p>
      ) : null}
    </div>
  );
}

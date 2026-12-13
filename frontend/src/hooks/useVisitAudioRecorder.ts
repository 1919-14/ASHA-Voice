import { useCallback, useEffect, useRef } from "react";
import { publishMicStream, reserveMic } from "../lib/micLevel";

export interface VisitAudioRecorder {
  supported: boolean;
  /** Best effort: a refused microphone leaves the browser recogniser running. */
  start: () => void;
  /** Resolves with the clip, or null when nothing was captured. */
  stop: () => Promise<Blob | null>;
  cancel: () => void;
}

/**
 * A second, silent capture of the visit, so the same clip can be sent to the
 * cloud engine and both name readings compared.
 *
 * Every failure here is swallowed on purpose. The visible microphone is the
 * browser recogniser; this recording is an extra, and it must never stop a visit.
 */
export function useVisitAudioRecorder(): VisitAudioRecorder {
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<BlobPart[]>([]);
  const waiters = useRef<((blob: Blob | null) => void)[]>([]);
  // True while a capture is wanted: also covers the permission prompt window.
  const active = useRef(false);

  const supported =
    typeof navigator !== "undefined" &&
    typeof navigator.mediaDevices?.getUserMedia === "function" &&
    typeof MediaRecorder !== "undefined";

  const release = useCallback(() => {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    // The level meter reads this stream, so tell it the audio is gone.
    publishMicStream(null);
  }, []);

  const settle = useCallback((blob: Blob | null) => {
    active.current = false;
    const pending = waiters.current;
    waiters.current = [];
    for (const resolve of pending) resolve(blob);
  }, []);

  const start = useCallback(() => {
    if (!supported || active.current) return;
    active.current = true;
    chunks.current = [];
    // Claim the microphone before the prompt opens, so the level meter waits
    // for this stream instead of asking for a second capture.
    reserveMic();

    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((captured) => {
        // The worker may have tapped Done or Cancel while the prompt was open.
        if (!active.current) {
          captured.getTracks().forEach((track) => track.stop());
          return;
        }

        let media: MediaRecorder;
        try {
          media = new MediaRecorder(captured);
        } catch {
          captured.getTracks().forEach((track) => track.stop());
          settle(null);
          return;
        }

        stream.current = captured;
        // Share the one capture with the level meter.
        publishMicStream(captured);
        media.ondataavailable = (event) => {
          if (event.data.size > 0) chunks.current.push(event.data);
        };
        media.onstop = () => {
          const blob =
            chunks.current.length > 0
              ? new Blob(chunks.current, { type: media.mimeType || "audio/webm" })
              : null;
          chunks.current = [];
          release();
          settle(blob);
        };

        recorder.current = media;
        try {
          media.start();
        } catch {
          recorder.current = null;
          release();
          settle(null);
        }
      })
      .catch(() => settle(null));
  }, [release, settle, supported]);

  const stop = useCallback(() => {
    return new Promise<Blob | null>((resolve) => {
      if (!active.current) {
        resolve(null);
        return;
      }
      waiters.current.push(resolve);
      const media = recorder.current;
      recorder.current = null;
      if (media && media.state !== "inactive") {
        media.stop();
        return;
      }
      // Still waiting for permission, or already stopped: nothing to send.
      release();
      settle(null);
    });
  }, [release, settle]);

  const cancel = useCallback(() => {
    active.current = false;
    waiters.current = [];
    const media = recorder.current;
    recorder.current = null;
    if (media && media.state !== "inactive") {
      media.onstop = null;
      media.stop();
    }
    chunks.current = [];
    release();
  }, [release]);

  useEffect(() => () => cancel(), [cancel]);

  return { supported, start, stop, cancel };
}

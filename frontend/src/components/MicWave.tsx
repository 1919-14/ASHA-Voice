import { useEffect, useRef } from "react";
import { isMicReserved, subscribeMicStream } from "../lib/micLevel";

const BARS = 5;
/** Share of the gap to the target that each frame closes: quick rise, calm fall. */
const RISE = 0.35;
const FALL = 0.12;
const BAR_MIN = 8;
const BAR_MAX = 56;
/** Below this RMS the room is quiet; above it speech grows to full bars. */
const FLOOR = 0.015;
const RANGE = 0.1;

type AudioWindow = {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
};

/**
 * Live microphone level: five blue bars that rise while the worker speaks and
 * settle when the room is quiet.
 *
 * The bars never open a second microphone capture when the visit recorder holds
 * one. They read the recorder's stream through `lib/micLevel`, because a second
 * capture can take the audio away from the recogniser on some phones. Only when
 * no recorder is running do they open their own capture.
 *
 * Every failure is silent: no permission, no Web Audio or no media devices just
 * leaves the bars at rest.
 */
export default function MicWave() {
  const bars = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    const media = navigator.mediaDevices;
    const audioWindow = window as unknown as AudioWindow;
    const Context = audioWindow.AudioContext ?? audioWindow.webkitAudioContext;
    const canRead = typeof media?.getUserMedia === "function" && Context;

    let cancelled = false;
    let own: MediaStream | null = null;
    let context: AudioContext | null = null;
    let frame = 0;
    let phase = 0;
    const levels = Array.from({ length: BARS }, () => 0);

    const paint = () => {
      bars.current.forEach((bar, index) => {
        if (bar) bar.style.height = `${BAR_MIN + (levels[index] ?? 0) * (BAR_MAX - BAR_MIN)}px`;
      });
    };

    const detach = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      levels.fill(0);
      paint();
      void context?.close().catch(() => {});
      context = null;
    };

    const attach = (source: MediaStream | null) => {
      if (cancelled) return;
      detach();
      // A shared stream wins: drop our own capture as soon as one arrives.
      if (source && own) {
        own.getTracks().forEach((track) => track.stop());
        own = null;
      }
      if (!source || !Context) return;

      const audio = new Context();
      context = audio;
      const analyser = audio.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.5;
      audio.createMediaStreamSource(source).connect(analyser);
      const data = new Uint8Array(analyser.fftSize);

      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let index = 0; index < data.length; index += 1) {
          // Samples are unsigned bytes around 128.
          const value = ((data[index] ?? 128) - 128) / 128;
          sum += value * value;
        }
        const rms = Math.sqrt(sum / data.length);
        const level = Math.min(1, Math.max(0, (rms - FLOOR) / RANGE));

        phase += 0.25;
        levels.forEach((current, index) => {
          // Each bar gets a slightly different share, so the row looks like a wave.
          const spread = 0.55 + 0.45 * Math.sin(phase + index * 0.9);
          const target = level * spread;
          levels[index] =
            current + (target - current) * (target > current ? RISE : FALL);
        });

        paint();
        frame = requestAnimationFrame(tick);
      };

      tick();
    };

    const unsubscribe = subscribeMicStream(attach);

    // No recorder is running, so nobody else needs the microphone: use our own.
    if (canRead && !isMicReserved() && media) {
      media
        .getUserMedia({ audio: true })
        .then((captured) => {
          if (cancelled) {
            captured.getTracks().forEach((track) => track.stop());
            return;
          }
          own = captured;
          if (!context) attach(captured);
        })
        .catch(() => {
          // No meter without a microphone; the recogniser reports the real failure.
        });
    }

    return () => {
      cancelled = true;
      unsubscribe();
      detach();
      own?.getTracks().forEach((track) => track.stop());
      own = null;
    };
  }, []);

  return (
    <div className="mic-wave" aria-hidden="true">
      {Array.from({ length: BARS }, (_, index) => (
        <span
          key={index}
          className="mic-wave__bar"
          ref={(node) => {
            bars.current[index] = node;
          }}
        />
      ))}
    </div>
  );
}

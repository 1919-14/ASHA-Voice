import { useEffect, useRef } from "react";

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
 * The bars are decoration for the Listening screen, so every failure is silent:
 * no permission, no Web Audio or no media devices just leaves them at rest.
 */
export default function MicWave() {
  const bars = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    const media = navigator.mediaDevices;
    const audioWindow = window as unknown as AudioWindow;
    const Context = audioWindow.AudioContext ?? audioWindow.webkitAudioContext;
    if (!media?.getUserMedia || !Context) return;

    let cancelled = false;
    let stream: MediaStream | null = null;
    let context: AudioContext | null = null;
    let frame = 0;
    let phase = 0;
    const levels = Array.from({ length: BARS }, () => 0);

    const paint = () => {
      bars.current.forEach((bar, index) => {
        if (bar) bar.style.height = `${BAR_MIN + (levels[index] ?? 0) * (BAR_MAX - BAR_MIN)}px`;
      });
    };

    media
      .getUserMedia({ audio: true })
      .then((captured) => {
        // The worker may have tapped Done while the permission prompt was open.
        if (cancelled) {
          captured.getTracks().forEach((track) => track.stop());
          return;
        }

        stream = captured;
        const audio = new Context();
        context = audio;
        const analyser = audio.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.5;
        audio.createMediaStreamSource(captured).connect(analyser);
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
      })
      .catch(() => {
        // No meter without a microphone; the recogniser reports the real failure.
      });

    return () => {
      cancelled = true;
      if (frame) cancelAnimationFrame(frame);
      stream?.getTracks().forEach((track) => track.stop());
      void context?.close().catch(() => {});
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

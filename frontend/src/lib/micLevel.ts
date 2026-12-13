/**
 * One microphone, shared.
 *
 * The visit recorder already captures the room so the same clip can be checked
 * against the cloud engine. The level meter must not ask for a second capture:
 * on some phones a second `getUserMedia` takes the audio away from the first
 * one, and the recogniser or the recorder then hears silence.
 *
 * So the recorder publishes its stream here, and the meter only reads it.
 */

let current: MediaStream | null = null;
let reserved = false;

const listeners = new Set<(stream: MediaStream | null) => void>();

/**
 * Called synchronously when the recorder starts asking for the microphone, so
 * the meter does not open a second stream while the permission prompt is open.
 */
export function reserveMic(): void {
  reserved = true;
}

/** True while a recorder owns, or is about to own, the microphone. */
export function isMicReserved(): boolean {
  return reserved;
}

/** The recorder hands over its stream, or `null` once it releases it. */
export function publishMicStream(stream: MediaStream | null): void {
  current = stream;
  for (const listener of listeners) listener(stream);
}

/** Current shared stream, or `null`. */
export function getMicStream(): MediaStream | null {
  return current;
}

/** Subscribe for the current and every later stream. Returns an unsubscribe. */
export function subscribeMicStream(listener: (stream: MediaStream | null) => void): () => void {
  listeners.add(listener);
  listener(current);
  return () => {
    listeners.delete(listener);
  };
}

/** Test hook: forget the shared state. */
export function resetMicLevel(): void {
  current = null;
  reserved = false;
  listeners.clear();
}

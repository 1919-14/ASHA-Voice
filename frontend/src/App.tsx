import { useEffect, useState } from "react";

import { fetchHealth } from "./api/client";
import MicIcon from "./components/MicIcon";

type HealthState = "checking" | "connected" | "unreachable";

const HEALTH_LABEL: Record<HealthState, string> = {
  checking: "Checking server...",
  connected: "Server connected",
  unreachable: "Server not reachable",
};

export default function App() {
  const [health, setHealth] = useState<HealthState>("checking");

  useEffect(() => {
    let cancelled = false;

    fetchHealth()
      .then(() => {
        if (!cancelled) setHealth("connected");
      })
      .catch(() => {
        if (!cancelled) setHealth("unreachable");
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="app">
      <section className="hero">
        <p className="banner pill pill--outline">Demo only. Not medical advice.</p>

        <h1 className="hero__title">ASHA-Voice</h1>
        <p className="hero__tagline" lang="hi">
          Bolo. Hum sunenge.
        </p>

        <button className="mic" type="button" disabled aria-describedby="mic-hint">
          <MicIcon />
          <span className="mic__label">Bolo / Speak</span>
        </button>
      </section>

      <section className="void">
        <p id="mic-hint" className="hint">
          Voice capture arrives in the next phase. Until then this button is disabled.
        </p>

        <p className="chip glass" role="status" aria-live="polite">
          {HEALTH_LABEL[health]}
        </p>
      </section>
    </main>
  );
}

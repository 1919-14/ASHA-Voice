import { useEffect, useState } from "react";

import { fetchHealth } from "./api/client";
import "./App.css";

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
      <p className="app__banner">Demo only. Not medical advice.</p>

      <h1 className="app__title">ASHA-Voice</h1>
      <p className="app__tagline" lang="hi">
        Bolo. Hum sunenge.
      </p>

      <button className="app__mic" type="button" disabled aria-describedby="mic-hint">
        <span aria-hidden="true">&#127908;</span>
        <span>Bolo / Speak</span>
      </button>

      <p id="mic-hint" className="app__hint">
        Voice capture arrives in the next phase. Until then this button is disabled.
      </p>

      <p className="app__health" role="status" aria-live="polite">
        {HEALTH_LABEL[health]}
      </p>
    </main>
  );
}

/**
 * A short, visual "how to use it" page.
 *
 * Every step shows a real screenshot with numbered markers drawn on top; the same
 * numbers head the points beside it, so a first-time user can match the words to
 * the control without reading a manual.
 */

import type { Lang } from "../api/types";
import SupportCall from "../components/SupportCall";
import { helpFor } from "../help";

interface Marker {
  n: number;
  /** Position over the screenshot, in percent, so it scales with the image. */
  x: number;
  y: number;
}

interface Shot {
  image: string;
  markers: Marker[];
}

/** Markers are numbered across the whole page, not per screenshot. */
const SHOTS: Shot[] = [
  {
    image: "/help/home.png",
    markers: [
      { n: 1, x: 29.5, y: 60.9 },
      { n: 2, x: 71, y: 47.9 },
      { n: 3, x: 80, y: 63.7 },
    ],
  },
  {
    image: "/help/verify.png",
    markers: [
      { n: 4, x: 92, y: 18 },
      { n: 5, x: 92, y: 35.7 },
      { n: 6, x: 69, y: 64.2 },
    ],
  },
  { image: "/help/saved.png", markers: [{ n: 7, x: 50, y: 30.6 }] },
  {
    image: "/help/records.png",
    markers: [
      { n: 8, x: 5, y: 41.2 },
      { n: 9, x: 5, y: 51.2 },
    ],
  },
  { image: "/help/metrics.png", markers: [{ n: 10, x: 5, y: 54 }] },
];

export default function Help({ lang }: { lang: Lang }) {
  const copy = helpFor(lang);

  return (
    <div className="screen screen--help">
      <header className="screen__head">
        <h1 className="screen__title">{copy.title}</h1>
        <p className="screen__hint">{copy.hint}</p>
      </header>

      <SupportCall lang={lang} />

      <ol className="help">
        {copy.steps.map((step, index) => {
          const shot = SHOTS[index];
          // The two lists are written together; the guard keeps the types honest.
          if (!shot) return null;

          return (
            <li
              className={index === 0 ? "helpstep helpstep--wide" : "helpstep"}
              key={step.title}
            >
              <div className="helpstep__shot">
                <img src={shot.image} alt={step.title} />
                {shot.markers.map((marker) => (
                  <span
                    key={marker.n}
                    className="helpstep__marker"
                    style={{ left: `${marker.x}%`, top: `${marker.y}%` }}
                    aria-hidden="true"
                  >
                    {marker.n}
                  </span>
                ))}
              </div>

              <div className="helpstep__text">
                <h2 className="helpstep__title">{step.title}</h2>
                <ul className="helpstep__points">
                  {step.points.map((point, pointIndex) => (
                    <li key={point}>
                      <span className="helpstep__num" aria-hidden="true">
                        {shot.markers[pointIndex]?.n ?? pointIndex + 1}
                      </span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

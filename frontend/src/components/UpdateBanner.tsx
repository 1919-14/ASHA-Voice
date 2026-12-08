import { useRegisterSW } from "virtual:pwa-register/react";

/**
 * Announces a new deployed build and lets the worker activate it (WF-D2).
 * Depending on the plugin means a build without the service worker is untouched.
 */
export default function UpdateBanner() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // Check for a new deploy when the app returns to the foreground.
      if (!registration) return;
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") void registration.update();
      });
    },
  });

  if (!needRefresh) return null;

  return (
    <div className="updatebar" role="status">
      <p className="updatebar__text">Naya version aa gaya hai.</p>
      <button
        type="button"
        className="pill pill--solid pill--tight"
        onClick={() => void updateServiceWorker(true)}
      >
        Update karein
      </button>
      <button type="button" className="linkbtn" onClick={() => setNeedRefresh(false)}>
        Baad mein
      </button>
    </div>
  );
}

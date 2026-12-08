/**
 * Test stand-in for `virtual:pwa-register/react`. jsdom has no service worker,
 * so the banner stays hidden and registration is a no-op.
 */

export function useRegisterSW() {
  return {
    offlineReady: [false, () => undefined],
    needRefresh: [false, () => undefined],
    updateServiceWorker: () => Promise.resolve(),
  };
}

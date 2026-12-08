import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "prompt",
      injectRegister: false,
      includeAssets: ["icon.svg", "icons/*.png", "icons/favicon.ico"],
      manifest: {
        name: "ASHA-Voice",
        short_name: "ASHA-Voice",
        description:
          "Speak a home visit, hear back only the uncertain fields, confirm or correct them. Demo only.",
        lang: "hi-IN",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "portrait",
        background_color: "#E0E5EC",
        theme_color: "#5750d8",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "/icons/icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff,woff2}"],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: false,
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            // Never answer an API call, not even an error, from a cache.
            urlPattern: ({ url }) => url.pathname.startsWith("/api/"),
            handler: "NetworkOnly",
          },
          {
            // The shell goes to the network first; after 3s the last shell wins.
            urlPattern: ({ request }) => request.mode === "navigate",
            handler: "NetworkFirst",
            options: {
              cacheName: "asha-pages",
              networkTimeoutSeconds: 3,
              expiration: { maxEntries: 4, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
          {
            // Hashed Vite output is immutable and safe to keep.
            urlPattern: /\/assets\/.*\.(?:js|css|woff2?|png|svg)$/i,
            handler: "CacheFirst",
            options: {
              cacheName: "asha-assets",
              expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  server: {
    // Local development only: in production nginx serves the build and proxies /api.
    proxy: {
      "/api": "http://localhost:8000",
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    css: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    // The service worker itself is not exercised in jsdom.
    alias: {
      "virtual:pwa-register/react": new URL("./src/test/pwaRegisterMock.ts", import.meta.url)
        .pathname,
    },
  },
});

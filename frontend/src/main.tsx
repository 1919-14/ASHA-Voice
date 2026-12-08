import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

// Fonts are bundled by Vite at build time, so nothing is fetched at runtime.
// Only the three weights the design uses, and only the subsets we need:
// Latin for English/Hinglish, Devanagari for Hindi.
import "@fontsource/plus-jakarta-sans/latin-600.css";
import "@fontsource/plus-jakarta-sans/latin-700.css";
import "@fontsource/plus-jakarta-sans/latin-800.css";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/dm-sans/latin-700.css";
import "@fontsource/noto-sans-devanagari/devanagari-400.css";
import "@fontsource/noto-sans-devanagari/devanagari-500.css";
import "@fontsource/noto-sans-devanagari/devanagari-700.css";

import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/components.css";

import App from "./App";
import AdminApp from "./components/AdminApp";
import AuthGate from "./components/AuthGate";
import UpdateBanner from "./components/UpdateBanner";
import WorkerGate from "./components/WorkerGate";

const container = document.getElementById("root");

if (!container) {
  throw new Error("Root element #root is missing from index.html");
}

// /admin is the owner console; every other path is the worker app. Both are
// served by the same SPA fallback, so no extra server route is needed.
const isAdminPath = /^\/admin\/?$/.test(window.location.pathname);

createRoot(container).render(
  <StrictMode>
    {isAdminPath ? (
      <AdminApp />
    ) : (
      <AuthGate>
        <WorkerGate>
          <UpdateBanner />
          <App />
        </WorkerGate>
      </AuthGate>
    )}
  </StrictMode>,
);

// Must be the first import: decides whether the login survives closing the browser.
import "./lib/browserSessionGuard";
import { createRoot } from "react-dom/client";


import App from "./App.tsx";
import "./index.css";
import { BUILD_TAG } from "./buildTag";
import { installChunkErrorHandler } from "./components/ChunkErrorBoundary";
import { installFastAuth } from "./lib/fastAuth";
import { installDbHealthWatch } from "./lib/dbHealth";
import { installAccountScope } from "./lib/accountScope";
import { installErrorReporting } from "./lib/errorReport";
import { supabase } from "./integrations/supabase/client";
// Dec 28 2026: "Sign me in" link from a sign-in code email (#nl2step=123456) — keep the code for the two-step screen
// and take it out of the address bar right away.
try {
  const m = /[#&]nl2step=(\d{6})/.exec(window.location.hash);
  if (m) { sessionStorage.setItem("nl2step-code", m[1]); history.replaceState(null, "", window.location.pathname + window.location.search); }
} catch { /* ignore */ }


// "Who is logged in" from the saved session instead of a server round trip (see lib/fastAuth).
installFastAuth();

// Notice when the database stops answering so pages can say so (see lib/dbHealth).
installDbHealthWatch();

// Firm accounts run the admin pages limited to one firm's data (see lib/accountScope). Inert elsewhere.
installAccountScope(supabase);

// Recover from stale lazy-chunk requests after a deploy (outside React render).
installChunkErrorHandler();

// Report real crashes to NewLight (see lib/errorReport).
installErrorReporting();


// Expose build tag for cache-vs-deployment diagnostics.
// Type `window.__NL_BUILD__` in the browser console to see which build is running.
(window as unknown as { __NL_BUILD__: string }).__NL_BUILD__ = BUILD_TAG;

createRoot(document.getElementById("root")!).render(<App />);

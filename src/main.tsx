// Must be the first import: decides whether the login survives closing the browser.
import "./lib/browserSessionGuard";
import { createRoot } from "react-dom/client";


import App from "./App.tsx";
import "./index.css";
import { BUILD_TAG } from "./buildTag";
import { installChunkErrorHandler } from "./components/ChunkErrorBoundary";
import { installFastAuth } from "./lib/fastAuth";
import { installDbHealthWatch } from "./lib/dbHealth";

// "Who is logged in" from the saved session instead of a server round trip (see lib/fastAuth).
installFastAuth();

// Notice when the database stops answering so pages can say so (see lib/dbHealth).
installDbHealthWatch();

// Recover from stale lazy-chunk requests after a deploy (outside React render).
installChunkErrorHandler();


// Expose build tag for cache-vs-deployment diagnostics.
// Type `window.__NL_BUILD__` in the browser console to see which build is running.
(window as unknown as { __NL_BUILD__: string }).__NL_BUILD__ = BUILD_TAG;

createRoot(document.getElementById("root")!).render(<App />);

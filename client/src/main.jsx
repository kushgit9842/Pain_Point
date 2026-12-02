import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import Dashboard from "./pages/Dashboard.jsx";
import AuthProvider from "./auth/AuthProvider.jsx";
import CookieNotice from "./components/CookieNotice.jsx";
import OfflineBanner from "./components/OfflineBanner.jsx";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import { initAnalytics } from "./utils/analytics";
import "./index.css";
import "./output.css";
import "./styles/tokens.css";
import "./auth/auth.css";

// The landing page loads first. Every other page is fetched only when someone opens it,
// so a phone does not download the map app just to see the front page.
const App = lazy(() => import("./App.jsx"));
const Pricing = lazy(() => import("./pages/Pricing.jsx"));
const Account = lazy(() => import("./pages/Account.jsx"));
const PrivacyPolicy = lazy(() => import("./pages/Legal.jsx").then((m) => ({ default: m.PrivacyPolicy })));
const TermsOfService = lazy(() => import("./pages/Legal.jsx").then((m) => ({ default: m.TermsOfService })));
const RefundPolicy = lazy(() => import("./pages/Legal.jsx").then((m) => ({ default: m.RefundPolicy })));

initAnalytics();

// After an update, a tab that was already open asks for page files that no longer exist.
// Reload once to get the new ones (once only, so a real problem cannot loop).
window.addEventListener("vite:preloadError", (event) => {
  event.preventDefault();
  try {
    if (sessionStorage.getItem("midway-reloaded") === "1") return;
    sessionStorage.setItem("midway-reloaded", "1");
  } catch { /* private mode: reload anyway */ }
  window.location.reload();
});
// The reload worked if the page stays up for a while, so a later update can reload again
window.addEventListener("load", () => {
  setTimeout(() => { try { sessionStorage.removeItem("midway-reloaded"); } catch { /* ignore */ } }, 10000);
});

// /venues needs two starting points, from the address or from the landing page.
// Opened with neither (a bookmark, or a refresh after the history was cleared), it would
// show an empty map, so send the person to the search page instead.
function VenuesRoute() {
  const loc = useLocation();
  const q = new URLSearchParams(loc.search);
  const hasSearch = (loc.state?.loc1 && loc.state?.loc2) || (q.get("loc1") && q.get("loc2"));
  return hasSearch ? <App /> : <Navigate to="/dashboard" replace />;
}

function PageLoading() {
  return (
    <div role="status" aria-live="polite" style={{ minHeight: "60vh", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-muted, #64748b)", fontSize: 14 }}>
      Loading…
    </div>
  );
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ErrorBoundary>
        <Suspense fallback={<PageLoading />}>
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/venues" element={<VenuesRoute />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/privacy" element={<PrivacyPolicy />} />
            <Route path="/terms" element={<TermsOfService />} />
            <Route path="/refunds" element={<RefundPolicy />} />
            <Route path="/pricing" element={<Pricing />} />
            <Route path="/account" element={<Account />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </Suspense>
        </ErrorBoundary>
        <OfflineBanner />
        <CookieNotice />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
);

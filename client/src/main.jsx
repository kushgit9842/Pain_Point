import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { MantineProvider } from "@mantine/core";
import App from "./App.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import EditorsRecommendation from "./pages/EditorsRecommendation.jsx";
import { PrivacyPolicy, TermsOfService, RefundPolicy } from "./pages/Legal.jsx";
import Pricing from "./pages/Pricing.jsx";
import Account from "./pages/Account.jsx";
import AuthProvider from "./auth/AuthProvider.jsx";
import CookieNotice from "./components/CookieNotice.jsx";
import OfflineBanner from "./components/OfflineBanner.jsx";
import { initAnalytics } from "./utils/analytics";
import "./index.css";
import "./output.css";
import "./styles/tokens.css";
import "./auth/auth.css";

initAnalytics();

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <MantineProvider withGlobalStyles withNormalizeCSS>
      <BrowserRouter>
       <AuthProvider>
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/venues" element={<App />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/editors-recommendation" element={<EditorsRecommendation />} />
          <Route path="/privacy" element={<PrivacyPolicy />} />
          <Route path="/terms" element={<TermsOfService />} />
          <Route path="/refunds" element={<RefundPolicy />} />
          <Route path="/pricing" element={<Pricing />} />
          <Route path="/account" element={<Account />} />
        </Routes>
        <OfflineBanner />
        <CookieNotice />
       </AuthProvider>
      </BrowserRouter>
    </MantineProvider>
  </StrictMode>
);

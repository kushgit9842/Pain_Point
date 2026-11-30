import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { MantineProvider } from "@mantine/core";
import App from "./App.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import EditorsRecommendation from "./pages/EditorsRecommendation.jsx";
import { PrivacyPolicy, TermsOfService } from "./pages/Legal.jsx";
import CookieNotice from "./components/CookieNotice.jsx";
import OfflineBanner from "./components/OfflineBanner.jsx";
import { initAnalytics } from "./utils/analytics";
import "./index.css";
import "./output.css";
import "./styles/tokens.css";

initAnalytics();

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <MantineProvider withGlobalStyles withNormalizeCSS>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/venues" element={<App />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/editors-recommendation" element={<EditorsRecommendation />} />
          <Route path="/privacy" element={<PrivacyPolicy />} />
          <Route path="/terms" element={<TermsOfService />} />
        </Routes>
        <OfflineBanner />
        <CookieNotice />
      </BrowserRouter>
    </MantineProvider>
  </StrictMode>
);

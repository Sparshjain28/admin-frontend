import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { clearAuthStorage, createCookiePortalFetch, WEB_COOKIE_AUTH_ENABLED } from "./lib/api";
import axios from "axios";

if (WEB_COOKIE_AUTH_ENABLED) {
  window.fetch = createCookiePortalFetch(window.fetch.bind(window));
} else {
  const clearSessionAndRedirect = () =>
    clearAuthStorage({ redirectOnUnauthorized: true });

  // Legacy direct callers rely on these global Bearer expiry handlers.
  // Cookie bootstrap handles its own failures through the API client.
  const originalFetch = window.fetch.bind(window);
  window.fetch = async (...args) => {
    const response = await originalFetch(...args);
    if (response.status === 401) clearSessionAndRedirect();
    return response;
  };

  axios.interceptors.response.use(
    (response) => response,
    (error) => {
      if (error.response?.status === 401) clearSessionAndRedirect();
      return Promise.reject(error);
    }
  );
}

if (typeof window !== "undefined" && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  });
}

createRoot(document.getElementById("root")!).render(<App />);

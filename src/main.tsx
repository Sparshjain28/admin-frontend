import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { api, clearAuthStorage, getAuthToken } from "./lib/api";
import axios from "axios";

const clearSessionAndRedirect = () =>
  clearAuthStorage({ redirectOnUnauthorized: true });

// Intercept fetch calls globally to handle token expiration (401 Unauthorized)
const originalFetch = window.fetch;
window.fetch = async function (...args) {
  const response = await originalFetch(...args);
  if (response.status === 401) {
    clearSessionAndRedirect();
  }
  return response;
};

// Intercept axios calls globally for the same reason
axios.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      clearSessionAndRedirect();
    }
    return Promise.reject(error);
  }
);

// Load persisted JWT token (if any) so every request is authenticated
api.setToken(getAuthToken());

if (typeof window !== "undefined" && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  });
}

createRoot(document.getElementById("root")!).render(<App />);

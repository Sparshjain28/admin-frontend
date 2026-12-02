import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

export function validateBuildApiUrl(
  rawUrl: string | undefined,
  envName: string,
  {
    allowLocalhostHttp = true,
    requireNonEmpty = false,
  }: { allowLocalhostHttp?: boolean; requireNonEmpty?: boolean } = {}
): void {
  const value = (rawUrl || "").trim();
  if (!value) {
    if (requireNonEmpty) {
      throw new Error(
        `[build] Missing ${envName}: an explicit https://... or relative /api URL is required in strict production builds.`
      );
    }
    return;
  }
  if (value.startsWith("/")) return;

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`[build] Invalid ${envName} URL "${value}". Expected https://... or a relative /api path.`);
  }

  if (parsed.protocol === "https:") return;
  const isLocalHost = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  if (parsed.protocol === "http:" && isLocalHost && allowLocalhostHttp) {
    return;
  }

  throw new Error(
    `[build] Insecure ${envName} "${value}" is not allowed in production builds; use https:// or a relative /api path.`
  );
}

// https://vitejs.dev/config/
export default defineConfig(({ command, mode }) => {
  if (command === "build" && mode === "production") {
    const env = { ...loadEnv(mode, process.cwd(), "VITE_"), ...process.env };
    const strictProd = process.env.STRICT_PROD_API_URL === "true";
    const allowLocal = !strictProd;
    validateBuildApiUrl(env.VITE_API_URL, "VITE_API_URL", {
      allowLocalhostHttp: allowLocal,
      requireNonEmpty: strictProd,
    });
    validateBuildApiUrl(env.VITE_API_BASE_URL, "VITE_API_BASE_URL", { allowLocalhostHttp: allowLocal });
  }

  return {
    server: {
      host: "::",
      port: 3001,
      allowedHosts: true,
      hmr: {
        overlay: false,
      },
      proxy: {
        '/api': {
          target: 'https://appbackend.finonest.com',
          changeOrigin: true,
          secure: true,
        },
        '/uploads': {
          target: 'https://appbackend.finonest.com',
          changeOrigin: true,
          secure: true,
        },
      },
    },
    plugins: [react(), mode === "development" && componentTagger()].filter(Boolean),
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
  };
});

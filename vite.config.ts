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
  if (value === "/api" || value.startsWith("/api/")) return;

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

export function enforceStrictProductionBuildConfig(
  command: string,
  mode: string,
  envSource: Record<string, string | undefined> = process.env,
  cwd: string = process.cwd()
): void {
  if (command === "build" && mode === "production") {
    const env = { ...loadEnv(mode, cwd, "VITE_"), ...envSource };
    const cookieFlag = env.VITE_WEB_COOKIE_AUTH_ENABLED;
    if (cookieFlag && cookieFlag !== "true" && cookieFlag !== "false") {
      throw new Error("[build] VITE_WEB_COOKIE_AUTH_ENABLED must be true or false.");
    }
    const allowLocal =
      envSource.STRICT_PROD_API_URL === "false" || envSource.ALLOW_LOCAL_PROD_BUILD === "true";
    const strictProd = !allowLocal;
    validateBuildApiUrl(env.VITE_API_URL, "VITE_API_URL", {
      allowLocalhostHttp: !strictProd,
      requireNonEmpty: strictProd,
    });
    validateBuildApiUrl(env.VITE_API_BASE_URL, "VITE_API_BASE_URL", {
      allowLocalhostHttp: !strictProd,
    });
  }
}

// https://vitejs.dev/config/
export default defineConfig(({ command, mode }) => {
  enforceStrictProductionBuildConfig(command, mode);
  const localProxyTarget = command === 'serve' && mode === 'development'
    ? loadEnv(mode, process.cwd(), 'FINONEST_DEV_').FINONEST_DEV_PROXY_TARGET?.trim()
    : undefined;
  const proxyTarget = localProxyTarget || 'https://appbackend.finonest.com';

  return {
    server: {
      host: localProxyTarget ? '127.0.0.1' : '::',
      port: 3001,
      allowedHosts: true,
      hmr: {
        overlay: false,
      },
      proxy: {
        '/api': {
          target: proxyTarget,
          changeOrigin: true,
          secure: true,
        },
        '/uploads': {
          target: proxyTarget,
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

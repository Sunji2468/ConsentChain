import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import type { Plugin } from "vite";

/** Public agent artifacts must be readable cross-origin (spec section 3.3). Only these files get CORS; app routes and the runtime UI do not. */
const PUBLIC_AGENT_FILE = /^\/(agent-manifest\.json|links\.json|agent-mcp\.json|[A-Za-z0-9_.-]+\.network\.json|[A-Za-z0-9_.-]+\.hocon|\.well-known\/.*|schemas\/.*)$/;
const agentSiteHeaders = (): Plugin => ({
  name: "agent-site-headers",
  configureServer(server) { server.middlewares.use((req, res, next) => { if (PUBLIC_AGENT_FILE.test((req.url ?? "").split("?")[0]!)) { res.setHeader("Access-Control-Allow-Origin", "*"); res.setHeader("Cache-Control", "no-store"); } next(); }); },
  configurePreviewServer(server) { server.middlewares.use((req, res, next) => { if (PUBLIC_AGENT_FILE.test((req.url ?? "").split("?")[0]!)) { res.setHeader("Access-Control-Allow-Origin", "*"); res.setHeader("Cache-Control", "no-store"); } next(); }); },
});

// Workspace packages are consumed from source in dev and bundled in build.
export default defineConfig({
  plugins: [react(), agentSiteHeaders()],
  resolve: {
    alias: [
      { find: /^consentchain-sdk\/web-storage$/, replacement: path.resolve(__dirname, "../../packages/consentchain-sdk/src/web-storage.ts") },
      { find: /^consentchain-sdk\/nsdeploy$/, replacement: path.resolve(__dirname, "../../packages/consentchain-sdk/src/nsdeploy.ts") },
      { find: /^consentchain-sdk$/, replacement: path.resolve(__dirname, "../../packages/consentchain-sdk/src/index.ts") },
    ],
  },
  server: { port: Number(process.env.PORT || 5173), strictPort: true },
  build: { sourcemap: true },
});

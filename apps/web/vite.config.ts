import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

// Workspace packages are consumed from source in dev and bundled in build.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      { find: /^consentchain-sdk\/nsdeploy$/, replacement: path.resolve(__dirname, "../../packages/consentchain-sdk/src/nsdeploy.ts") },
      { find: /^consentchain-sdk$/, replacement: path.resolve(__dirname, "../../packages/consentchain-sdk/src/index.ts") },
    ],
  },
  server: { port: Number(process.env.PORT || 5173), strictPort: true },
  build: { sourcemap: true },
});

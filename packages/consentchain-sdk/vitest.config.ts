import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({ resolve: { alias: [{ find: /^consentchain-sdk$/, replacement: path.resolve(__dirname, "src/index.ts") }] }, test: { include: ["test/**/*.test.ts"] } });

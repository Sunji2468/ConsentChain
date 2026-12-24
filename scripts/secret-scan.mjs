// Scans git-tracked files for credential-looking strings. A guard, not a guarantee. Run before publishing.
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
const patterns = [[/sk-[A-Za-z0-9_-]{20,}/, "OpenAI-style key"], [/sk-or-[A-Za-z0-9_-]{16,}/, "OpenRouter key"], [/otk_[A-Za-z0-9_]{16,}/, "Otari key"], [/AIza[0-9A-Za-z_-]{30,}/, "Google key"], [/AQ\.[A-Za-z0-9_-]{30,}/, "Google AI Studio key"], [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "private key"], [/gh[pousr]_[A-Za-z0-9]{30,}/, "GitHub token"], [/xox[baprs]-[A-Za-z0-9-]{10,}/, "Slack token"], [/Bearer\s+[A-Za-z0-9._-]{30,}/, "bearer token"]];
const files = execSync("git ls-files", { encoding: "utf8" }).split("\n").filter(Boolean).filter((f) => !/\.(png|woff2?|ico|svg|lock)$/.test(f) && !f.startsWith("apps/web/public/runtime/") && f !== "package-lock.json");
const hits = [];
for (const f of files) { let t; try { t = readFileSync(f, "utf8"); } catch { continue; } for (const [re, name] of patterns) { const m = t.match(re); if (m) hits.push(`${f}: ${name}`); } }
console.log(hits.length ? `POSSIBLE SECRETS:\n${hits.join("\n")}` : `secret scan: ${files.length} tracked files, no matches`);
process.exit(hits.length ? 1 : 0);

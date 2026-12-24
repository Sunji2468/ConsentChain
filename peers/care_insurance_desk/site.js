// Fills the table from the same data the action returns, then boots the unmodified reference runtime.
import { SiteData } from "./site-data.js";
const rows = SiteData.plans;
const body = document.querySelector("#data tbody");
for (const r of rows) { const tr = document.createElement("tr"); for (const k of ["provider","plan","covers"]) { const td = document.createElement("td"); td.textContent = r[k]; tr.append(td); } body.append(tr); }
const status = document.querySelector("#assistant-status");
try {
  const base = new URL("./", import.meta.url).href;
  const { boot } = await import("./runtime/index.js");
  await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href });
  status.textContent = "Assistant connected. Add your own AI provider key in AI model settings to chat.";
} catch (e) { status.textContent = "The assistant could not load. The page still works."; console.error(e); }

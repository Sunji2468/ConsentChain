import { useEffect, useRef, useState } from "react";
import { enforcement } from "../core/enforcement";

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
/** Set VITE_DEV_PROVIDER to a scripted OpenAI-compatible endpoint (tools/dev-provider) for key-free local runs. Never set in a hosted build. */
// Production builds compile this out entirely (import.meta.env.DEV is statically false), so no hosted bundle can carry it.
export const DEV_PROVIDER = import.meta.env.DEV ? env.VITE_DEV_PROVIDER || "" : "";

export interface RuntimeHandle { engine: any }
declare global { interface Window { __consentchainRuntime?: RuntimeHandle } }

/**
 * Boots the unmodified Open Agentic Web reference runtime (public/runtime) in this page.
 * The runtime loads /agent-manifest.json, the resolved network JSON and /site-actions.js, then runs the agents here, in the browser.
 */
export function RuntimeMount({ defer = false }: { defer?: boolean }) {
  const [status, setStatus] = useState("Starting the agent runtime…");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const start = () => (async () => {
      try {
        const base = new URL("/", location.origin).href;
        const mod = await import(/* @vite-ignore */ new URL("runtime/index.js", base).href);
        const opts: Record<string, unknown> = { originUrl: base, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href };
        if (DEV_PROVIDER) Object.assign(opts, { router: DEV_PROVIDER, model: "consentchain-scripted-dev", byokKey: "dev-local-not-a-secret" });
        const booted = await mod.boot("#agent-app", opts);
        // Spec 3.1: the page confirms destination and arguments before an irreversible action. Our disclosure actions are classified that way.
        booted.engine.onActionConfirm = (items: Array<{ action: string; arguments: never }>) => enforcement.confirmDisclosures(items);
        window.__consentchainRuntime = { engine: booted.engine };
        // Record real runtime trace events (contacted origins, model calls, agent calls) next to policy events.
        booted.engine.trace.addEventListener("event", (e: Event) => {
          const ev = (e as CustomEvent).detail as { phase: string; kind: string; peerOrigin?: string; network?: string; url?: string };
          if (ev.phase === "start" && (ev.kind === "remote_call" || ev.kind === "remote_fetch")) {
            enforcement.flow.push({ source: "runtime_trace", status: "info", summary: ev.kind === "remote_fetch" ? `Runtime fetched a peer network definition from ${ev.peerOrigin ?? "a peer"}` : `Runtime ran peer network ${ev.network ?? ""} from ${ev.peerOrigin ?? "a peer"} in this browser` });
          }
        });
        setStatus(DEV_PROVIDER ? "Runtime ready. Scripted development provider is active (not a language model)." : "Runtime ready. Add your own AI provider key in AI model settings to run the agents.");
      } catch (err) {
        console.error(err);
        setStatus("The agent runtime could not start. The rest of the page still works.");
      }
    })();
    const w = window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => void };
    if (defer) { if (w.requestIdleCallback) w.requestIdleCallback(start, { timeout: 1500 }); else setTimeout(start, 300); } else start();
  }, [defer]);

  return (
    <section aria-labelledby="rt-h" className="paper" style={{ padding: "1rem" }}>
      <h2 id="rt-h" style={{ fontSize: "1.2rem" }}>Run the real agent network</h2>
      <p style={{ color: "var(--muted)", fontSize: ".92rem" }}>
        This is the organizer's reference browser runtime, unmodified, executing the published <code>consentchain_coordinator</code> network in your browser. Peer networks are fetched from their own origins after you allow each one.
      </p>
      {DEV_PROVIDER && <p className="notice warn" role="note"><strong>Scripted development provider.</strong> Replies come from a fixed script, not a language model. Policy decisions are still made by the real policy engine.</p>}
      <p id="assistant-status" role="status" style={{ fontSize: ".9rem" }}>{status}</p>
      <div id="agent-app">
        <div data-ns-slot="header"></div>
        <div className="assistant-panels">
          <div data-ns-slot="chat"></div>
          <div data-ns-slot="agents"></div>
        </div>
        <div data-ns-slot="settings"></div>
      </div>
    </section>
  );
}

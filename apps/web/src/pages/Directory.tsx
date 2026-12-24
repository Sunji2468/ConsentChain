import { useState } from "react";
import { enforcement, ORIGINS } from "../core/enforcement";
import { inspectNetwork, type InspectReport } from "../lib/inspect";
import { IconCheck, IconCross } from "../components/Icons";

const KNOWN = [
  { name: "consentchain_coordinator", url: `${ORIGINS.main}/consentchain_coordinator`, note: "This site's own network. Same origin, so no cross-origin consent is needed." },
  { name: "clinic_scheduling", url: `${ORIGINS.scheduling}/clinic_scheduling`, note: "Separately published peer. Fictional." },
  { name: "care_insurance_desk", url: `${ORIGINS.insurance}/care_insurance_desk`, note: "Separately published peer. Fictional." },
  { name: "ride_transport", url: `${ORIGINS.transport}/ride_transport`, note: "Separately published peer. Fictional." },
  { name: "ride_transport_overreach", url: `${ORIGINS.transport}/ride_transport_overreach`, note: "Controlled test fixture on the same origin as ride_transport. Asks for more than it needs." },
];

export function Directory() {
  const [reports, setReports] = useState<Record<string, InspectReport>>({});
  const [asking, setAsking] = useState<string | null>(null);
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const inspect = async (url: string) => {
    setAsking(null); setBusy(url);
    try { const r = await inspectNetwork(url); setReports((s) => ({ ...s, [url]: r })); }
    finally { setBusy(null); }
  };
  // Same-origin loads need no cross-origin consent. Everything else asks first, naming the origin and purpose.
  const request = (url: string) => { try { if (new URL(url).origin === location.origin) return inspect(url); } catch { /* invalid; inspect() reports it */ } setAsking(url); };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Agent directory</h1>
          <p>Discoverable agent networks and what they publish. Nothing is fetched from another origin until you agree.</p>
        </div>
      </div>
      <p className="notice" role="note"><strong>A valid manifest does not make an agent trustworthy.</strong> This page separates what a publisher <em>declares</em> from what this browser could <em>verify just now</em>. There is no trust score, because following the format proves nothing about behavior.</p>

      <ul style={{ listStyle: "none", padding: 0, margin: "1rem 0", display: "grid", gap: "1rem" }}>
        {KNOWN.map((k) => {
          const r = reports[k.url];
          return (
            <li key={k.url} className="paper" style={{ padding: "1rem" }}>
              <div className="row between">
                <div><h2 style={{ fontSize: "1.1rem", margin: 0 }}><code>{k.name}</code></h2><div className="mono" style={{ color: "var(--muted)" }}>{k.url}</div></div>
                <button className="btn sm" disabled={busy === k.url} onClick={() => request(k.url)}>{busy === k.url ? "Loading…" : r ? "Inspect again" : "Inspect manifest"}</button>
              </div>
              <p style={{ margin: ".5rem 0", color: "var(--muted)", fontSize: ".9rem" }}>{k.note}</p>
              {asking === k.url && <OriginConsent url={k.url} onYes={() => inspect(k.url)} onNo={() => setAsking(null)} />}
              {r && <Report r={r} />}
            </li>
          );
        })}
      </ul>

      <section className="paper" style={{ padding: "1rem" }} aria-labelledby="cu">
        <h2 id="cu" style={{ fontSize: "1.1rem" }}>Inspect a compatible peer-network URL</h2>
        <p style={{ color: "var(--muted)", fontSize: ".9rem" }}>Format: <code>https://site.example/path/network_name</code>. The last segment is the network name; the manifest is read from the same folder.</p>
        <form className="row" onSubmit={(e) => { e.preventDefault(); if (custom) request(custom); }}>
          <label className="sr-only" htmlFor="cu-in">Peer network URL</label>
          <input id="cu-in" type="text" inputMode="url" placeholder="https://peer.example/agents/transit" value={custom} onChange={(e) => setCustom(e.target.value)} style={{ flex: "1 1 280px" }} />
          <button className="btn primary" type="submit">Inspect</button>
        </form>
        {asking === custom && custom && <OriginConsent url={custom} onYes={() => inspect(custom)} onNo={() => setAsking(null)} />}
        {reports[custom] && <Report r={reports[custom]} />}
      </section>
      <p style={{ color: "var(--muted)", fontSize: ".85rem", marginTop: "1rem" }}>Inspecting only reads public JSON. Running a peer network in the agent runtime asks for consent again on its own consent card.</p>
      <span hidden>{enforcement.sessionId.get()}</span>
    </>
  );
}

function OriginConsent({ url, onYes, onNo }: { url: string; onYes: () => void; onNo: () => void }) {
  let origin = url; try { origin = new URL(url).origin; } catch { /* shown as typed */ }
  return (
    <div className="notice warn" role="alertdialog" aria-label="Origin consent" style={{ margin: ".5rem 0" }}>
      <p style={{ margin: 0 }}><strong>Contact <code>{origin}</code>?</strong> Purpose: read its public <code>agent-manifest.json</code> and network definition to show what it publishes. No cookies, credentials or personal data are sent.</p>
      <div className="row" style={{ marginTop: ".6rem" }}><button className="btn sm primary" onClick={onYes}>Allow once</button><button className="btn sm" onClick={onNo}>Decline</button></div>
    </div>
  );
}

function Report({ r }: { r: InspectReport }) {
  return (
    <div style={{ marginTop: ".75rem" }}>
      {r.error && <p className="notice warn" role="alert"><strong>Problem:</strong> {r.error}</p>}
      <div className="grid cols-2">
        <div>
          <h3 style={{ fontSize: ".95rem" }}>Declared by the publisher</h3>
          {r.declared ? (
            <dl className="summary-grid">
              <dt>Brand</dt><dd>{r.declared.brand ?? "n/a"}</dd>
              <dt>Description</dt><dd>{r.declared.description ?? "n/a"}</dd>
              <dt>Front agent</dt><dd><code>{r.declared.frontMan ?? "n/a"}</code></dd>
              <dt>Origin</dt><dd className="mono">{r.origin}</dd>
              <dt>Networks</dt><dd>{r.declared.networks?.join(", ")}</dd>
              {r.declared.agentCount != null && <><dt>Agents</dt><dd>{r.declared.agentCount}</dd></>}
              {r.declared.toolRefs && r.declared.toolRefs.length > 0 && <><dt>Calls peers</dt><dd className="mono">{r.declared.toolRefs.join(", ")}</dd></>}
              {r.declared.actions && <><dt>Site actions</dt><dd>{r.declared.actions.join(", ")}</dd></>}
              <dt>Manifest</dt><dd><a href={`${r.origin}/agent-manifest.json`} target="_blank" rel="noreferrer">Open public manifest</a></dd>
            </dl>
          ) : <p>Nothing was read.</p>}
        </div>
        <div>
          <h3 style={{ fontSize: ".95rem" }}>Checked by this browser just now</h3>
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: ".3rem" }}>
            {r.checks.map((c) => (
              <li key={c.label} className="row tight" style={{ alignItems: "flex-start" }}>
                <span className={`stamp ${c.ok ? "approved" : "denied"}`}>{c.ok ? <IconCheck /> : <IconCross />}{c.ok ? "Pass" : "Fail"}</span>
                <span>{c.label}{c.detail ? <span className="mono" style={{ color: "var(--muted)" }}> {c.detail}</span> : null}</span>
              </li>
            ))}
          </ul>
          <p style={{ color: "var(--muted)", fontSize: ".82rem" }}>These checks show the files load and parse. They say nothing about whether the publisher's instructions are safe.</p>
        </div>
      </div>
    </div>
  );
}

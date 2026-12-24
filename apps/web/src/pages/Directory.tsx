import { useMemo, useState } from "react";
import { ORIGINS } from "../core/enforcement";
import { inspectNetwork, type InspectReport } from "../lib/inspect";
import { IconCheck, IconCross } from "../components/Icons";
import { FIELD_CATALOG } from "@consentchain/demo-fixtures";

interface Entry { name: string; url: string; blurb: string; fixture?: boolean }
const KNOWN: Entry[] = [
  { name: "consentchain_coordinator", url: `${ORIGINS.main}/consentchain_coordinator`, blurb: "This site's own network. Same origin, so no cross-origin consent is needed." },
  { name: "clinic_scheduling", url: `${ORIGINS.scheduling}/clinic_scheduling`, blurb: "Fictional clinic scheduling desk. Separately published." },
  { name: "care_insurance_desk", url: `${ORIGINS.insurance}/care_insurance_desk`, blurb: "Fictional insurance desk. Separately published." },
  { name: "ride_transport", url: `${ORIGINS.transport}/ride_transport`, blurb: "Fictional ride desk. Separately published." },
  { name: "ride_transport_overreach", url: `${ORIGINS.transport}/ride_transport_overreach`, blurb: "Controlled test fixture. Same origin as ride_transport. Asks for more than it needs.", fixture: true },
];
const cat = (id: string) => FIELD_CATALOG.find((f) => f.id === id)?.category ?? "Other";

export function Directory() {
  const [reports, setReports] = useState<Record<string, InspectReport>>({});
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [custom, setCustom] = useState<Entry[]>([]);
  const [url, setUrl] = useState("");

  const inspect = async (u: string) => {
    setAsking(null); setBusy(u);
    try { setReports((s) => ({ ...s, [u]: undefined as never })); const r = await inspectNetwork(u); setReports((s) => ({ ...s, [u]: r })); } finally { setBusy(null); }
  };
  const request = (u: string) => { try { if (new URL(u).origin === location.origin) return void inspect(u); } catch { /* inspect() reports invalid URLs */ } setAsking(u); };
  const addCustom = () => { if (!url.trim()) return; const u = url.trim(); if (!custom.some((c) => c.url === u) && !KNOWN.some((k) => k.url === u)) setCustom((c) => [...c, { name: u.split("/").filter(Boolean).pop() ?? u, url: u, blurb: "Added by you." }]); request(u); setUrl(""); };
  const all = [...KNOWN, ...custom];
  const list = useMemo(() => all.filter((e) => `${e.name} ${e.url} ${e.blurb}`.toLowerCase().includes(q.toLowerCase())), [q, custom]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <div className="page-head"><div><p className="eyebrow">Published agent networks</p><h1>Agent directory</h1></div></div>
      <p className="note-line">A valid descriptor does not make an agent trustworthy. There are no trust scores or badges here. Descriptors are fetched only after you allow the origin.</p>
      <div className="dir-tools">
        <label className="sr-only" htmlFor="dq">Search agents</label>
        <input id="dq" type="search" placeholder="Search by name, origin or description" value={q} onChange={(e) => setQ(e.target.value)} />
        <form className="row" onSubmit={(e) => { e.preventDefault(); addCustom(); }}>
          <label className="sr-only" htmlFor="du">Peer network URL</label>
          <input id="du" type="text" inputMode="url" placeholder="https://peer.example/agents/network_name" value={url} onChange={(e) => setUrl(e.target.value)} />
          <button className="btn" type="submit">Inspect URL</button>
        </form>
      </div>

      {list.length === 0 && <p className="notice" role="status">No agents match “{q}”.</p>}
      <ul className="dlist">
        {list.map((e) => {
          const r = reports[e.url];
          const status = busy === e.url ? "Checking…" : !r ? "Not inspected" : r.error ? "Problem found" : r.checks.every((c) => c.ok) ? "Descriptor loads and parses" : "Checks failed";
          const tone = busy === e.url ? "info" : !r ? "info" : r.error || !r.checks.every((c) => c.ok) ? "denied" : "approved";
          let origin = e.url; try { origin = new URL(e.url).origin; } catch { /* keep raw */ }
          return (
            <li key={e.url} className="dcard">
              <div className="dcard-head">
                <div>
                  <h2><code>{e.name}</code>{e.fixture && <span className="tag" style={{ marginLeft: ".5rem" }}>Test fixture</span>}</h2>
                  <div className="mono muted">{origin}</div>
                </div>
                <div className="row tight">
                  <span className={`stamp ${tone}`}>{tone === "approved" ? <IconCheck /> : tone === "denied" ? <IconCross /> : null}{status}</span>
                  <button className="btn sm" disabled={busy === e.url} onClick={() => request(e.url)}>{r ? "Inspect again" : "Inspect"}</button>
                </div>
              </div>
              <p className="muted" style={{ margin: ".4rem 0 0" }}>{e.blurb}</p>
              {asking === e.url && (
                <div className="notice warn" role="alertdialog" aria-label={`Contact ${origin}?`}>
                  <p style={{ margin: 0 }}><strong>Contact <code>{origin}</code>?</strong> Purpose: read its public <code>agent-manifest.json</code> and network definition. No cookies, credentials or personal data are sent.</p>
                  <div className="row" style={{ marginTop: ".6rem" }}><button className="btn sm primary" onClick={() => inspect(e.url)}>Allow once</button><button className="btn sm" onClick={() => setAsking(null)}>Decline</button></div>
                </div>
              )}
              {r && <Detail r={r} />}
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Detail({ r }: { r: InspectReport }) {
  const cats = [...new Set((r.declaredFields ?? []).map(cat))];
  return (
    <div className="ddetail">
      {r.error && <p className="notice warn" role="alert"><strong>Problem:</strong> {r.error}</p>}
      {r.declared && (
        <dl className="summary-grid">
          <dt>Published by</dt><dd>{r.declared.brand ?? "unknown"}</dd>
          <dt>Front agent</dt><dd><code>{r.declared.frontMan ?? "n/a"}</code> · {r.declared.agentCount ?? "?"} agent(s)</dd>
          <dt>Declares it may ask for</dt><dd>{cats.length ? cats.join(", ") : "Nothing named in its instructions"} <span className="muted">(publisher's text, not verified behavior)</span></dd>
          {r.declared.toolRefs && r.declared.toolRefs.length > 0 && <><dt>Calls</dt><dd className="mono">{r.declared.toolRefs.join(", ")}</dd></>}
          {r.declared.actions && <><dt>Site actions</dt><dd>{r.declared.actions.join(", ")}</dd></>}
        </dl>
      )}
      <details className="tech">
        <summary>Checks and network descriptor</summary>
        <ul className="plain" style={{ margin: ".5rem 0" }}>
          {r.checks.map((c) => <li key={c.label} className="row tight"><span className={`stamp ${c.ok ? "approved" : "denied"}`}>{c.ok ? <IconCheck /> : <IconCross />}{c.ok ? "Pass" : "Fail"}</span>{c.label}{c.detail && <span className="mono muted"> {c.detail}</span>}</li>)}
        </ul>
        <p className="muted" style={{ fontSize: ".82rem" }}>These checks show the files load and parse. They say nothing about whether the publisher's instructions are safe.</p>
        {r.raw && <>
          <p className="mono"><a href={r.raw.manifestUrl} target="_blank" rel="noreferrer">{r.raw.manifestUrl}</a></p>
          <pre className="mono" tabIndex={0}>{JSON.stringify({ manifestEntry: r.raw.manifestEntry, network: r.raw.network }, null, 2)}</pre>
        </>}
      </details>
    </div>
  );
}

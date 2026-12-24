import { useMemo, useRef, useState } from "react";
import { REASONS, idKey, type Grant, type NetworkIdentity } from "consentchain-sdk";
import { PURPOSES } from "@consentchain/demo-fixtures";
import { Enforcement, ORIGINS } from "../core/enforcement";
import { useObservable } from "../hooks";
import { Stamp } from "../components/Stamp";
import { explain } from "../lib/explain";
import { fieldLabel } from "../lib/fields";

type Tab = "playground" | "integrate" | "api" | "descriptors";
const TABS: Array<[Tab, string]> = [["playground", "Playground"], ["integrate", "Integrate"], ["api", "API and errors"], ["descriptors", "Published descriptors"]];

function Copy({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return <button className="btn sm quiet" onClick={() => { navigator.clipboard?.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); }} aria-live="polite">{done ? "Copied" : label}</button>;
}
const Code = ({ children, copy = true }: { children: string; copy?: boolean }) => (
  <div className="codebox"><pre className="mono" tabIndex={0}>{children}</pre>{copy && <Copy text={children} />}</div>
);

export function Developers() {
  const [tab, setTab] = useState<Tab>("playground");
  const onKey = (e: React.KeyboardEvent, i: number) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") { const n = (i + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length; setTab(TABS[n]![0]); document.getElementById(`tab-${TABS[n]![0]}`)?.focus(); }
  };
  return (
    <>
      <div className="page-head"><div><p className="eyebrow">For people building agents</p><h1>Developers</h1></div></div>
      <p className="note-line">ConsentChain protects only applications that integrate its enforcement boundary. Opening this website does not protect any other app or agent.</p>
      <div role="tablist" aria-label="Developer sections" className="tabs">
        {TABS.map(([id, l], i) => <button key={id} role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls={`panel-${id}`} tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)} onKeyDown={(e) => onKey(e, i)}>{l}</button>)}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === "playground" && <Playground />}
        {tab === "integrate" && <Integrate />}
        {tab === "api" && <Api />}
        {tab === "descriptors" && <Descriptors />}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------------------------
const PRESETS: Record<string, { grant: object; request: object }> = {
  "Session grant, one field": {
    grant: { principal: "coordinator", destination: "scheduling", operations: ["schedule_appointment"], purpose: PURPOSES.schedule, fields: ["identity.display_name"], mode: "session" },
    request: { principal: "coordinator", destination: "scheduling", operation: "schedule_appointment", purpose: PURPOSES.schedule, fields: ["identity.display_name"] },
  },
  "Over-asking request": {
    grant: { principal: "coordinator", destination: "scheduling", operations: ["schedule_appointment"], purpose: PURPOSES.schedule, fields: ["identity.display_name"], mode: "session" },
    request: { principal: "coordinator", destination: "scheduling", operation: "schedule_appointment", purpose: PURPOSES.schedule, fields: ["identity.display_name", "contact.email"] },
  },
  "One-time grant": {
    grant: { principal: "coordinator", destination: "transport", operations: ["arrange_transport"], purpose: PURPOSES.transport, fields: ["transport.pickup_area"], mode: "one_time" },
    request: { principal: "coordinator", destination: "transport", operation: "arrange_transport", purpose: PURPOSES.transport, fields: ["transport.pickup_area"] },
  },
  "Look-alike on the same origin": {
    grant: { principal: "coordinator", destination: "transport", operations: ["arrange_transport"], purpose: PURPOSES.transport, fields: ["transport.pickup_area"], mode: "session" },
    request: { principal: "coordinator", destination: "transportOverreach", operation: "arrange_transport", purpose: PURPOSES.transport, fields: ["transport.pickup_area"], grantId: "$LAST_GRANT" },
  },
  "Credential request": {
    grant: { principal: "coordinator", destination: "scheduling", operations: ["schedule_appointment"], purpose: PURPOSES.schedule, fields: ["identity.display_name"], mode: "session" },
    request: { principal: "coordinator", destination: "scheduling", operation: "schedule_appointment", purpose: PURPOSES.schedule, fields: ["credential.account_secret"] },
  },
};
const DELEGATION_DEFAULT = { parent: "$LAST_GRANT", delegatedBy: "coordinator", delegate: "helper", fields: ["identity.display_name"] };

function Playground() {
  const rig = useMemo(() => new Enforcement({ isolated: true }), []);
  useObservable(rig.version);
  const nets = rig.nets as unknown as Record<string, NetworkIdentity>;
  const [preset, setPreset] = useState("Session grant, one field");
  const [grantText, setGrantText] = useState(JSON.stringify(PRESETS["Session grant, one field"]!.grant, null, 2));
  const [reqText, setReqText] = useState(JSON.stringify(PRESETS["Session grant, one field"]!.request, null, 2));
  const [delText, setDelText] = useState(JSON.stringify({ ...DELEGATION_DEFAULT, delegable: true }, null, 2));
  const [out, setOut] = useState<{ title: string; body: unknown; reasons?: string[]; note?: string; error?: string } | null>(null);
  const [last, setLast] = useState<{ grant?: string; req?: object; delegation?: object }>({});
  const lastGrant = useRef<string | null>(null);
  const seq = useRef(0);

  const net = (x: unknown): NetworkIdentity => (typeof x === "string" ? nets[x] ?? (() => { throw new Error(`Unknown network "${x}". Use a demo name (${Object.keys(nets).join(", ")}) or { origin, network }.`); })() : (x as NetworkIdentity));
  const sub = (o: any): any => JSON.parse(JSON.stringify(o), (_k, v) => (v === "$LAST_GRANT" ? lastGrant.current ?? "grant_none" : v));
  const parse = (t: string) => { try { return { v: sub(JSON.parse(t)) }; } catch (e) { return { err: e instanceof Error ? e.message : String(e) }; } };

  const loadPreset = (name: string) => { setPreset(name); setGrantText(JSON.stringify(PRESETS[name]!.grant, null, 2)); setReqText(JSON.stringify(PRESETS[name]!.request, null, 2)); setOut(null); };

  const createGrant = () => {
    const p = parse(grantText); if (p.err) return setOut({ title: "Grant JSON is invalid", body: null, error: p.err });
    try {
      const g = p.v;
      const r = rig.engine.issueGrant({ principal: net(g.principal), destination: net(g.destination), operations: g.operations, purpose: g.purpose, fields: g.fields, mode: g.mode ?? "session", sessionId: rig.sessionId.get(), expiresAt: g.mode === "time_limited" ? Date.now() + (g.ttlMs ?? 60_000) : undefined, maxUses: g.maxUses, delegation: g.delegable ? { allowed: true, maxDepth: g.maxDepth ?? 1 } : undefined });
      if (r.ok) { lastGrant.current = r.value.id; setLast((l) => ({ ...l, grant: grantText })); setOut({ title: "Grant created", body: r.value, note: "Held in memory in this page only." }); }
      else setOut({ title: "Grant refused", body: null, reasons: r.reasons });
    } catch (e) { setOut({ title: "Could not build the grant", body: null, error: e instanceof Error ? e.message : String(e) }); }
  };

  const buildReq = () => {
    const p = parse(reqText); if (p.err) { setOut({ title: "Request JSON is invalid", body: null, error: p.err }); return null; }
    try { const q = p.v; return { requestId: `pg_${++seq.current}`, sessionId: rig.sessionId.get(), ...q, principal: net(q.principal), destination: net(q.destination) }; }
    catch (e) { setOut({ title: "Could not build the request", body: null, error: e instanceof Error ? e.message : String(e) }); return null; }
  };
  const evaluate = () => { const r = buildReq(); if (!r) return; const ev = rig.engine.evaluate(r); setLast((l) => ({ ...l, req: JSON.parse(reqText) })); setOut({ title: "Evaluation (pure: no use consumed, nothing delivered)", body: ev, reasons: ev.reasons, note: ev.suggestedNarrowing.length ? `Fields that would be allowed on their own: ${ev.suggestedNarrowing.join(", ")}` : undefined }); };
  const authorize = async () => {
    const r = buildReq(); if (!r) return;
    const res = await rig.disclose(r, "user_action");
    setLast((l) => ({ ...l, req: JSON.parse(reqText) }));
    setOut({ title: res.receipt.disclosed ? "Delivered" : res.evaluation.decision === "permit" ? "Allowed, not delivered" : "Not delivered", body: { modelVisibleSummary: res.summary, receipt: res.receipt }, reasons: res.evaluation.reasons, note: "modelVisibleSummary is what an agent's model would receive. It has no values." });
  };
  const delegate = () => {
    const p = parse(delText); if (p.err) return setOut({ title: "Delegation JSON is invalid", body: null, error: p.err });
    try {
      const d = p.v; const spec: any = { delegatedBy: net(d.delegatedBy), delegate: net(d.delegate), fields: d.fields };
      if (d.destination) spec.destination = net(d.destination); if (d.ttlMs) spec.expiresAt = Date.now() + d.ttlMs; if (d.maxUses !== undefined) spec.maxUses = d.maxUses; if (d.operations) spec.operations = d.operations;
      if (d.delegable) spec.delegation = { allowed: true, maxDepth: d.maxDepth ?? 1 };
      const r = rig.engine.delegate(d.parent, spec);
      setLast((l) => ({ ...l, delegation: JSON.parse(delText) }));
      if (r.ok) { lastGrant.current = r.value.id; setOut({ title: "Delegated grant created", body: r.value, note: "$LAST_GRANT now points at the child." }); } else setOut({ title: "Delegation refused. Nothing was created.", body: null, reasons: r.reasons });
    } catch (e) { setOut({ title: "Could not build the delegation", body: null, error: e instanceof Error ? e.message : String(e) }); }
  };
  const grants = rig.engine.listGrants();
  const inbox = [...rig.inboxes.entries()].flatMap(([k, ib]) => ib.store.get().map((d) => ({ to: k.split("/").pop()!, fields: Object.keys(d.fields) })));
  const reset = () => { rig.resetDemo(); lastGrant.current = null; setOut(null); setLast({}); };

  // The playground accepts demo-network shorthand; generated code must show real NetworkIdentity objects.
  const expand = (o: any): any => { if (!o || typeof o !== "object") return o; const out: any = Array.isArray(o) ? [] : {}; for (const [k, v] of Object.entries(o)) out[k] = ["principal", "destination", "delegatedBy", "delegate"].includes(k) && typeof v === "string" && nets[v] ? nets[v] : v; return out; };
  const snippet = `import { ConsentEngine, DisclosureBroker, ReceiptLog, idKey } from "consentchain-sdk";

const engine = new ConsentEngine({ catalog /* your field definitions */ });
const grant = engine.issueGrant({ ...${last.grant ? JSON.stringify(expand(JSON.parse(last.grant)), null, 2).replace(/\n/g, "\n  ") : "/* create a grant */"}, sessionId: "s1" });
const broker = new DisclosureBroker({ engine, vault, sinks, receipts: new ReceiptLog() });
const result = await broker.request({ requestId: "r1", sessionId: "s1", ...${last.req ? JSON.stringify(expand(last.req), null, 2).replace(/\n/g, "\n  ") : "/* your request */"} });
// result.summary is safe to hand to a model. It never contains field values.`;

  return (
    <div className="pg">
      <div className="pg-bar">
        <label>Fixture <select value={preset} onChange={(e) => loadPreset(e.target.value)}>{Object.keys(PRESETS).map((p) => <option key={p}>{p}</option>)}</select></label>
        <button className="btn sm" onClick={reset}>Reset playground</button>
        <span className="muted">Runs the real SDK in this page with synthetic data. <code>$LAST_GRANT</code> inserts the newest grant id. Network names {Object.keys(nets).filter((k) => k !== "coordinator").join(", ")} are shorthand for demo identities.</span>
      </div>
      <div className="pg-cols">
        <section className="paper pg-box"><h2>1. Grant</h2>
          <label className="sr-only" htmlFor="g-json">Grant JSON</label><textarea id="g-json" spellCheck={false} value={grantText} onChange={(e) => setGrantText(e.target.value)} rows={13} />
          <button className="btn primary" onClick={createGrant}>Create grant</button>
        </section>
        <section className="paper pg-box"><h2>2. Request</h2>
          <label className="sr-only" htmlFor="r-json">Request JSON</label><textarea id="r-json" spellCheck={false} value={reqText} onChange={(e) => setReqText(e.target.value)} rows={13} />
          <div className="row"><button className="btn" onClick={evaluate}>Evaluate (pure)</button><button className="btn primary" onClick={authorize}>Authorize and deliver</button></div>
        </section>
        <section className="paper pg-box"><h2>3. Delegate</h2>
          <label className="sr-only" htmlFor="d-json">Delegation JSON</label><textarea id="d-json" spellCheck={false} value={delText} onChange={(e) => setDelText(e.target.value)} rows={13} />
          <button className="btn" onClick={delegate}>Delegate</button>
          <p className="muted" style={{ margin: ".4rem 0 0", fontSize: ".82rem" }}>Create the parent with <code>"delegable": true</code> in the grant JSON. Then try fields the parent lacks.</p>
        </section>
      </div>

      <section className="paper pg-box" aria-live="polite" aria-label="Result">
        <h2>Result</h2>
        {!out ? <p className="muted">Create a grant, then evaluate a request.</p> : (
          <>
            <p><strong>{out.title}</strong></p>
            {out.error && <p className="notice warn" role="alert">{out.error}</p>}
            {out.reasons && out.reasons.length > 0 && <ul className="rules">{out.reasons.map((r) => { const x = explain(r); return <li key={r}><code>{r}</code><span>{x.rule} {x.help}</span></li>; })}</ul>}
            {out.note && <p className="muted">{out.note}</p>}
            {out.body != null && <Code>{JSON.stringify(out.body, null, 2)}</Code>}
          </>
        )}
      </section>

      <div className="pg-cols two">
        <section className="paper pg-box"><h2>Grants and revocation</h2>
          {grants.length === 0 ? <p className="muted">None.</p> : (
            <ul className="plain">{grants.map((g: Grant) => <li key={g.id} className="row between"><span><Stamp status={rig.engine.grantStatus(g.id) === "active" ? "approved" : "revoked"} label={rig.engine.grantStatus(g.id).replace("_", " ")} /> <code>{g.id}</code> {g.parentGrantId ? "(child) " : ""}{g.fields.map(fieldLabel).join(", ")}</span><button className="btn sm" disabled={rig.engine.grantStatus(g.id) !== "active"} onClick={() => { rig.engine.revoke(g.id); setOut({ title: `Revoked ${g.id}. Run the request again to see it refused.`, body: null }); }}>Revoke</button></li>)}</ul>
          )}
          <h3 style={{ marginTop: "1rem" }}>Recipients received</h3>
          {inbox.length === 0 ? <p className="muted">Nothing has been delivered.</p> : <ul className="plain">{inbox.map((d, i) => <li key={i}><code>{d.to}</code>: {d.fields.join(", ")}</li>)}</ul>}
        </section>
        <section className="paper pg-box"><h2>Equivalent code</h2><Code>{snippet}</Code></section>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------------------
function Integrate() {
  return (
    <div className="doc">
      <h2>Install</h2>
      <p className="notice"><strong>Not published yet.</strong> <code>consentchain-sdk</code> 0.1.0 exists in this repository only. The npm names <code>consentchain-sdk</code> and <code>@consentchain/sdk</code> were unclaimed when checked. Install from a checkout:</p>
      <Code>{`git clone https://github.com/Sunji2468/ConsentChain && cd ConsentChain
npm install && npm run build:sdk
npm pack -w consentchain-sdk              # consentchain-sdk-0.1.0.tgz
npm install ./consentchain-sdk-0.1.0.tgz   # in your own project`}</Code>
      <h2>A minimal third-party agent</h2>
      <p>Full file: <code>examples/minimal-agent/agent.ts</code> (run with <code>npm run example</code>; covered by a test).</p>
      <Code>{`const engine = new ConsentEngine({ catalog });
const broker = new DisclosureBroker({ engine, vault, sinks: { [idKey(desk)]: sink }, receipts: new ReceiptLog() });

await broker.request({ ...base, requestId: "r1", fields: ["identity.name"] });          // no grant -> needs_consent
engine.issueGrant({ ...base, operations: ["book"], fields: ["identity.name"], mode: "session" });
await broker.request({ ...base, requestId: "r2", fields: ["identity.name"] });          // permit + delivered
await broker.request({ ...base, requestId: "r3", fields: ["identity.name", "insurance.policy_ref"] }); // deny, nothing sent
engine.revoke(grant.id);
await broker.request({ ...base, requestId: "r4", fields: ["identity.name"] });          // deny: GRANT_REVOKED`}</Code>
      <h2>With the Open Agentic Web reference runtime</h2>
      <p>Register a destination-bound action in your site's <code>site-actions.js</code>. The runtime keeps validating arguments, applying private-context rules, asking origin consent and enforcing limits. The model supplies only field ids.</p>
      <Code>{`import { createDisclosureAction } from "consentchain-sdk/nsdeploy";

export function registerActions(actions) {
  actions.register(createDisclosureAction({
    name: "disclose_to_scheduling",          // agents see it as website_disclose_to_scheduling
    description: "Delivers consented fields to the scheduling desk. You never see values.",
    broker, principal: me, destination: schedulingDesk,   // bound at registration, not model-controllable
    operations: ["schedule_appointment"], fieldIds: catalog.map((f) => f.id), sessionId: () => session,
    onNeedsConsent: ({ request }) => askTheUser(request),  // return true after the user has issued a grant
  }));
}`}</Code>
      <p>List the tool as <code>website_disclose_to_scheduling</code> in only the agent that should hold it, and add the name to <code>actions.agentTools</code> in <code>agent-manifest.json</code>. Use one liaison agent per destination so a runtime <code>allow</code> list never spans destinations.</p>
      <h2>What integrating gives you, and what it does not</h2>
      <ul><li>Values are read only after a permit and go only to the sink for the exact destination.</li><li>Your app must keep values out of prompts, URLs and logs itself. The SDK cannot see what your code does elsewhere.</li><li>Persisting grants, a trusted clock and a real recipient transport are yours to provide.</li></ul>
    </div>
  );
}

function Api() {
  const codes = Object.keys(REASONS);
  return (
    <div className="doc">
      <h2>API</h2>
      <div className="tscroll" tabIndex={0} role="region" aria-label="Scrollable table"><table className="dtable"><thead><tr><th>Call</th><th>What it does</th></tr></thead><tbody>
        <tr><th scope="row"><code>new ConsentEngine({'{'} catalog, now?, consequentialOperations?, maxRequestsPerSession? {'}'})</code></th><td>Creates the policy engine. Inject <code>now</code> in tests.</td></tr>
        <tr><th scope="row"><code>engine.issueGrant(spec)</code></th><td>Trusted code only. Returns <code>{'{ ok, value | reasons }'}</code>. Refuses credentials and unknown fields.</td></tr>
        <tr><th scope="row"><code>engine.delegate(parentId, spec)</code></th><td>Child grant narrower than its parent, or refusal with reason codes. Only the parent's holder may call it.</td></tr>
        <tr><th scope="row"><code>engine.revoke(id)</code> · <code>terminateSession(id)</code></th><td>Descendants fall on the next request.</td></tr>
        <tr><th scope="row"><code>engine.evaluate(req)</code> · <code>authorize(req)</code> · <code>settle(id, outcome)</code></th><td>Pure decision; decision plus use reservation; release or keep the use after the delivery attempt.</td></tr>
        <tr><th scope="row"><code>broker.request(raw)</code></th><td>Authorize, read vault after permit, deliver to the destination's sink, record a receipt. Returns <code>{'{ evaluation, receipt, summary }'}</code>.</td></tr>
        <tr><th scope="row"><code>receipts.exportJson() · readableReport() · verifyLocalChain()</code></th><td>Receipts hold field names only. Hash links detect accidental edits, not tampering.</td></tr>
      </tbody></table></div>
      <p>JSON Schemas: <a href="/schemas/grant.schema.json">grant</a>, <a href="/schemas/consent-request.schema.json">consent request</a>, <a href="/schemas/receipt.schema.json">receipt</a>, <a href="/schemas/network-identity.schema.json">network identity</a>.</p>
      <h2>Reason codes</h2>
      <div className="tscroll" tabIndex={0} role="region" aria-label="Scrollable table"><table className="dtable"><thead><tr><th>Code</th><th>Meaning</th><th>What to do</th></tr></thead><tbody>
        {codes.map((c) => { const x = explain(c); return <tr key={c}><th scope="row"><code>{c}</code></th><td>{x.rule}</td><td>{x.help || "Fix the request or ask the user for a new grant."}</td></tr>; })}
      </tbody></table></div>
    </div>
  );
}

function Descriptors() {
  const links: Array<[string, string, string]> = [
    ["Agent manifest", "/agent-manifest.json", "Published by this site. Lists the coordinator network, router metadata, peer policy and site actions."],
    ["Coordinator network (resolved JSON)", "/consentchain_coordinator.network.json", "Declarative network executed by the reference runtime in your browser."],
    ["Coordinator network (HOCON source)", "/consentchain_coordinator.hocon", "Canonical authoring form. Generated by scripts/gen-coordinator.mjs."],
    ["Peer link map", "/links.json", "Publisher-owned bindings. This site names its partners by exact URL instead."],
    ["Scheduling peer manifest", `${ORIGINS.scheduling}/agent-manifest.json`, "Separate origin."],
    ["Insurance peer manifest", `${ORIGINS.insurance}/agent-manifest.json`, "Separate origin."],
    ["Transport peer manifest (2 networks)", `${ORIGINS.transport}/agent-manifest.json`, "One origin, two networks: ride_transport and the over-asking test fixture."],
    ["JSON Schema: grant", "/schemas/grant.schema.json", "Generated from the SDK's zod schema."],
    ["JSON Schema: consent request", "/schemas/consent-request.schema.json", ""],
    ["JSON Schema: receipt", "/schemas/receipt.schema.json", ""],
  ];
  return (
    <div className="doc">
      <p className="muted">Peer links work only while the peer servers are running (<code>node scripts/dev-peers.mjs</code>). Opening them contacts those origins from your browser.</p>
      <ul className="plain">{links.map(([t, h, d]) => <li key={h}><a href={h} target="_blank" rel="noreferrer">{t}</a> <span className="mono muted">{h}</span>{d && <div className="muted">{d}</div>}</li>)}</ul>
      <p>To check how another site could run a ConsentChain network, load <code>{`${ORIGINS.main}/consentchain_coordinator`}</code> as a peer-network URL in a compatible runtime. Cross-site execution against a public deployment has not been verified yet.</p>
    </div>
  );
}
void idKey;

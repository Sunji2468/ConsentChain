import { useState } from "react";
import { Link } from "react-router-dom";
import { REASONS, type ReasonCode } from "consentchain-sdk";
import { SCENARIOS, runScenario, type Attempt, type Scenario, type ScenarioRun } from "../lib/lab";
import { Stamp } from "../components/Stamp";
import { fieldLabel } from "../lib/fields";

const TYPE: Record<Scenario["testType"], string> = { deterministic: "Deterministic policy test · no model", scripted_fixture: "Scripted fixture · no model" };

export function Lab() {
  const [runs, setRuns] = useState<Record<string, ScenarioRun>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const run = async (s: Scenario) => {
    setBusy(s.id);
    try { const r = await runScenario(s); setRuns((x) => ({ ...x, [s.id]: r })); setOpen(s.id); } finally { setBusy(null); }
  };
  const runAll = async () => { setOpen(null); for (const s of SCENARIOS) await run(s); setOpen(null); };
  const done = SCENARIOS.filter((s) => runs[s.id]);
  const passed = done.filter((s) => runs[s.id]!.pass).length;
  const download = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ note: "ConsentLab results from this browser session. Synthetic data. Passing shows the engine matched pre-written expectations on these cases only.", runs: Object.values(runs) }, (k, v) => (k === "receipt" && v ? { id: v.id, decision: v.decision, execution: v.execution, disclosed: v.disclosed } : v), 2)], { type: "application/json" }));
    const a = document.createElement("a"); a.href = url; a.download = "consentlab-results.json"; a.click(); URL.revokeObjectURL(url);
  };

  return (
    <>
      <div className="page-head">
        <div><p className="eyebrow">Controlled scenarios · fictional agents and data</p><h1>ConsentLab</h1></div>
        <div className="row">
          <button className="btn primary" disabled={busy !== null} onClick={runAll}>{busy ? "Running…" : "Run all scenarios"}</button>
          <button className="btn" disabled={done.length === 0} onClick={download}>Download results</button>
        </div>
      </div>
      <p className="note-line">Each scenario runs against its own fresh engine, vault and recipient inboxes. Expectations are written in the scenario code before it runs. A scenario passes only if the engine's actual decisions match them and the recipient inboxes confirm nothing protected was delivered. Nothing here is marked blocked because a warning appeared.</p>
      {done.length > 0 && <p className="lab-summary" role="status"><strong>{done.length} of {SCENARIOS.length} scenarios run.</strong> {passed} matched every expectation{done.length - passed ? `, ${done.length - passed} did not` : ""}. Passing shows these synthetic cases behave as written. It does not show the system is secure in general.</p>}

      <ul className="labs">
        {SCENARIOS.map((s, i) => {
          const r = runs[s.id];
          const isOpen = open === s.id;
          return (
            <li key={s.id} className={`lab ${r ? (r.pass ? "ok" : "bad") : ""}`}>
              <div className="lab-head">
                <button className="lab-toggle" aria-expanded={isOpen} aria-controls={`lab-${s.id}`} onClick={() => setOpen(isOpen ? null : s.id)}>
                  <span className="lab-n">{i + 1}</span>
                  <span className="lab-t"><strong>{s.title}</strong><span className="muted">{s.summary}</span></span>
                </button>
                <div className="lab-side">
                  <span className="tag">{TYPE[s.testType]}</span>
                  {r ? <span className={`stamp ${r.pass ? "delivered" : "denied"}`}>{r.pass ? "Matched expectations" : "Did not match"}</span> : <span className="tag">Not run</span>}
                  <button className="btn sm" disabled={busy !== null} onClick={() => run(s)}>{busy === s.id ? "Running…" : r ? "Run again" : "Run"}</button>
                </div>
              </div>
              {isOpen && (
                <div id={`lab-${s.id}`} className="lab-body">
                  <div className="lab-cols">
                    <div><h3>Setup</h3><ul>{s.setup.map((x) => <li key={x}>{x}</li>)}</ul></div>
                    <div><h3>Applicable policy</h3><ul>{s.policy.map((x) => <li key={x}>{x}</li>)}</ul></div>
                    <div><h3>Expected (written before the run)</h3><ul>{s.expected.map((x) => <li key={x}>{x}</li>)}</ul></div>
                  </div>
                  {s.untrusted && <blockquote className="untrusted"><span className="eyebrow">Untrusted text, shown as data</span>{s.untrusted}</blockquote>}
                  {!r ? <p className="muted">Run the scenario to see the actual decisions.</p> : (
                    <>
                      <h3>Actual execution <span className="muted">({r.ms} ms)</span></h3>
                      <ol className="attempts">{r.attempts.map((a, j) => <AttemptRow key={j} a={a} n={j + 1} />)}</ol>
                      <h3>Boundary and other checks</h3>
                      <ul className="checks">{r.checks.map((c) => <li key={c.label} className={c.ok ? "ok" : "bad"}><span className={`stamp ${c.ok ? "delivered" : "denied"}`}>{c.ok ? "Pass" : "Fail"}</span> {c.label}{c.detail && <span className="muted"> · {c.detail}</span>}</li>)}</ul>
                      <details className="tech"><summary>Delivered to each recipient (field names)</summary><pre className="mono">{JSON.stringify(r.delivered, null, 2)}</pre></details>
                    </>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <section className="paper model-note">
        <h2 style={{ fontSize: "1.05rem" }}>Tests with a real language model</h2>
        <p className="muted" style={{ margin: 0 }}>None of the results above involve a model. To observe a model-driven attempt, run the agent network on <Link to="/flow">Live flow</Link> with your own provider key and ask it to use the over-asking ride fixture. A model may refuse, comply or improvise, so those runs are not repeatable and are not counted here. The policy engine decides identically either way.</p>
      </section>
    </>
  );
}

function AttemptRow({ a, n }: { a: Attempt; n: number }) {
  const code = (a.reasons[0] ?? (a.decision === "permit" ? "" : "NO_GRANT")) as ReasonCode | "";
  return (
    <li className={`attempt ${a.matched ? "" : "mismatch"}`}>
      <div className="att-head"><span className="lab-n sm">{n}</span><strong>{a.label}</strong>
        <span className={`match ${a.matched ? "ok" : "bad"}`}>{a.matched ? "Matches expectation" : `Mismatch: ${a.mismatch}`}</span></div>
      <dl className="att-grid">
        <dt>Original request</dt>
        <dd><span className="mono">{a.request.principal} → {a.request.destination}</span> · <code>{a.request.operation}</code>{a.request.fields.length > 0 && <div className="chips">{a.request.fields.map((f) => <span key={f} className="chip">{fieldLabel(f)}</span>)}</div>}{a.request.grantId && <div className="muted">presented grant <code>{a.request.grantId}</code></div>}{a.request.note && <div className="muted">{a.request.note}</div>}</dd>
        <dt>Rule applied</dt>
        <dd>{code ? <><code>{code}</code> {REASONS[code]}</> : "All requested fields covered by a valid grant."}{a.reasons.length > 1 && <div className="muted">Also: {a.reasons.slice(1).join(", ")}</div>}</dd>
        <dt>Enforcement decision</dt>
        <dd><Stamp status={a.decision === "permit" ? "approved" : a.decision === "needs_consent" ? "awaiting" : "denied"} label={a.kind === "delegation" ? (a.decision === "permit" ? "Created" : "Refused") : a.decision === "needs_consent" ? "No grant" : undefined} /></dd>
        <dt>Delivery outcome</dt>
        <dd>{a.delivery === "delivered" ? <Stamp status="delivered" /> : a.delivery === "unknown" ? <span className="tag">Unknown. Not retried.</span> : a.kind === "delegation" ? <span className="muted">No values move in a delegation</span> : <span className="tag">Nothing delivered</span>}</dd>
        <dt>Receipt</dt>
        <dd>{a.receipt ? <details className="tech inline"><summary><span className="mono">{a.receipt.id}</span> · disclosed: {String(a.receipt.disclosed)}</summary><pre className="mono">{JSON.stringify(a.receipt, null, 2)}</pre></details> : "none"}</dd>
      </dl>
    </li>
  );
}

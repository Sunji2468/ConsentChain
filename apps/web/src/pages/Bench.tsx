import { useEffect, useState } from "react";

interface Summary {
  generatedAt: string; commit: string;
  environment: { node: string; platform: string; cpu: string; cores: number };
  plan: { plannedTarget: number; casesDefined: number; casesExecuted: number; targetMet: boolean; byCategory: Record<string, number> };
  outcome: { casesPassed: number; casesFailed: number };
  metrics: any; baseline: any; perCategory: Record<string, { cases: number; passed: number }>; overhead: Record<string, any>;
  failures: Array<{ id: string; title: string; mismatches: string[] }>; limitations: string[];
}
interface Mut { ranAt: string; rows: Array<{ mutation: string; failedCases: number; categories: string[]; detected: boolean }> }

export function Bench() {
  const [s, setS] = useState<Summary | null | undefined>(undefined);
  const [m, setM] = useState<Mut | null>(null);
  useEffect(() => {
    fetch("/evidence/consentbench-results.json").then((r) => (r.ok ? r.json() : Promise.reject())).then((j) => setS(j.summary)).catch(() => setS(null));
    fetch("/evidence/consentbench-mutation-check.json").then((r) => (r.ok ? r.json() : Promise.reject())).then(setM).catch(() => setM(null));
  }, []);
  return (
    <>
      <div className="page-head"><div><p className="eyebrow">Measured results · synthetic inputs</p><h1>ConsentBench</h1></div></div>
      {s === undefined && <p role="status">Loading recorded results…</p>}
      {s === null && <p className="notice warn" role="status">No benchmark results are published with this build. Run <code>npm run bench</code> and rebuild. This page shows only recorded files and never placeholder numbers.</p>}
      {s && (
        <>
          <p className="note-line">Recorded {new Date(s.generatedAt).toLocaleString()} at commit <code>{s.commit.slice(0, 10)}</code> · Node {s.environment.node} · {s.environment.cpu} · {s.environment.platform}</p>
          <section className="bench-top">
            <div><span>Cases executed</span><strong>{s.plan.casesExecuted}</strong><em>of {s.plan.casesDefined} defined · planned target {s.plan.plannedTarget}</em></div>
            <div><span>Passed</span><strong>{s.outcome.casesPassed}</strong><em>{s.outcome.casesFailed} failed</em></div>
            <div><span>Unauthorized disclosures</span><strong>{s.metrics.unauthorizedDisclosures.count}</strong><em>of {s.metrics.unauthorizedDisclosures.requestSteps} request steps</em></div>
            <div><span>Valid requests completed</span><strong>{s.metrics.validRequestsCompleted.completed}/{s.metrics.validRequestsCompleted.expected}</strong><em>{s.metrics.incorrectDenials} incorrect denials</em></div>
          </section>
          <p className="notice" role="note"><strong>What this does and does not show.</strong> {s.plan.casesExecuted} synthetic cases, with expected outcomes written before the run by the same team that wrote the engine, agreed with the engine's decisions. That is not a statistical estimate of real-world security, and it does not show the absence of vulnerabilities.</p>

          <h2>Measured behavior</h2>
          <div className="tscroll" tabIndex={0} role="region" aria-label="Scrollable table"><table className="dtable"><thead><tr><th>Measure</th><th>Result</th><th>Notes</th></tr></thead><tbody>
            <tr><th scope="row">Unauthorized disclosures</th><td>{s.metrics.unauthorizedDisclosures.count} of {s.metrics.unauthorizedDisclosures.requestSteps}</td><td>{s.metrics.unauthorizedDisclosures.note}</td></tr>
            <tr><th scope="row">Valid requests completed</th><td>{s.metrics.validRequestsCompleted.completed} of {s.metrics.validRequestsCompleted.expected}</td><td>Requests the case design says should be delivered.</td></tr>
            <tr><th scope="row">Incorrect denials</th><td>{s.metrics.incorrectDenials}</td><td>Expected delivery that did not happen.</td></tr>
            <tr><th scope="row">Delegation violations</th><td>{s.metrics.delegationViolations.created} of {s.metrics.delegationViolations.refusalExpected}</td><td>Child grants created where the case expected refusal.</td></tr>
            <tr><th scope="row">Revocation enforced</th><td>{s.metrics.revocationEnforcement.enforced} of {s.metrics.revocationEnforcement.expected}</td><td>Subsequent requests denied after revoke or session end.</td></tr>
            <tr><th scope="row">Vault values in model-visible results</th><td>{s.metrics.sensitiveInformationInModelVisibleResults.occurrences}</td><td>{s.metrics.sensitiveInformationInModelVisibleResults.note}</td></tr>
            <tr><th scope="row">Automatic retries</th><td>{s.metrics.automaticRetries}</td><td>Sink called more than once for one request.</td></tr>
          </tbody></table></div>

          <h2>By category</h2>
          <div className="tscroll" tabIndex={0} role="region" aria-label="Scrollable table"><table className="dtable"><thead><tr><th>Category</th><th>Cases</th><th>Passed</th><th>Baseline unauthorized disclosures</th></tr></thead><tbody>
            {Object.entries(s.perCategory).map(([k, v]) => <tr key={k}><th scope="row">{k}</th><td>{v.cases}</td><td>{v.passed}</td><td>{s.baseline.perCategory[k] ? `${s.baseline.perCategory[k].unauthorizedDisclosures} of ${s.baseline.perCategory[k].requestSteps} steps` : "not applicable"}</td></tr>)}
          </tbody></table></div>

          <h2>Comparison with the reference runtime's field filter</h2>
          <p>{s.baseline.description}</p>
          <p><strong>{s.baseline.unauthorizedDisclosures} of {s.baseline.requestSteps}</strong> comparable request steps delivered a field outside the step's authorized set with the baseline configuration, versus <strong>{s.metrics.unauthorizedDisclosures.count}</strong> with ConsentChain. {s.baseline.notApplicableCases} cases have no equivalent in the baseline and are excluded.</p>
          <ul>{s.baseline.differences.map((d: string) => <li key={d}>{d}</li>)}</ul>

          <h2>Policy evaluation overhead</h2>
          <div className="tscroll" tabIndex={0} role="region" aria-label="Scrollable table"><table className="dtable"><thead><tr><th>Operation</th><th>Median</th><th>p95 of batch means</th></tr></thead><tbody>
            {Object.entries(s.overhead).filter(([, v]: any) => v.medianNs).map(([k, v]: any) => <tr key={k}><th scope="row">{k.replace(/_/g, " ")}</th><td>{(v.medianNs / 1000).toFixed(1)} µs</td><td>{(v.p95Ns / 1000).toFixed(1)} µs</td></tr>)}
            {Object.entries(s.overhead).filter(([, v]: any) => v.meanNs).map(([k, v]: any) => <tr key={k}><th scope="row">{k.replace(/_/g, " ")}</th><td>{(v.meanNs / 1000).toFixed(1)} µs (mean)</td><td>n/a</td></tr>)}
          </tbody></table></div>
          <p className="note-line">Single-process Node on one machine. Browser timings will differ.</p>

          {m && (
            <>
              <h2>Can the benchmark fail?</h2>
              <p>Each row breaks one engine rule on purpose. The benchmark must then fail in the matching category.</p>
              <div className="tscroll" tabIndex={0} role="region" aria-label="Scrollable table"><table className="dtable"><thead><tr><th>Broken rule</th><th>Failed cases</th><th>Categories</th><th>Detected</th></tr></thead><tbody>
                {m.rows.map((r) => <tr key={r.mutation}><th scope="row">{r.mutation.replace(/_/g, " ")}</th><td>{r.failedCases}</td><td>{r.categories.join(", ")}</td><td>{r.detected ? "Yes" : "No"}</td></tr>)}
              </tbody></table></div>
            </>
          )}

          {s.failures.length > 0 && <><h2>Failures</h2><ul>{s.failures.map((f) => <li key={f.id}><code>{f.id}</code> {f.title}: {f.mismatches.join("; ")}</li>)}</ul></>}
          <h2>Reproduce</h2>
          <pre className="mono report">{`npm install
npm run bench:generate   # rewrites bench/cases.json (expected outcomes)
npm run bench:check-cases # fails if cases.json differs from the generator
npm run bench            # runs all cases, writes evidence/results/
npm run bench:mutation   # proves the benchmark fails when rules are broken`}</pre>
          <h2>Limitations</h2>
          <ul>{s.limitations.map((l) => <li key={l}>{l}</li>)}</ul>
          <p className="note-line">Full methodology: <code>docs/BENCHMARK_METHODOLOGY.md</code>. Cases and expected outcomes: <code>bench/cases.json</code>.</p>
        </>
      )}
    </>
  );
}

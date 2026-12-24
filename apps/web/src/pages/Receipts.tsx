import { useMemo, useState } from "react";
import { enforcement } from "../core/enforcement";
import { useEngineVersion } from "../hooks";
import { Stamp } from "../components/Stamp";
import { fieldLabel } from "../lib/fields";
import type { ConsentReceipt } from "consentchain-sdk";

type F = "all" | "delivered" | "blocked" | "not_delivered" | "delegation";
const FILTERS: Array<[F, string]> = [["all", "All"], ["delivered", "Delivered"], ["not_delivered", "Allowed, not delivered"], ["blocked", "Blocked"], ["delegation", "Delegations"]];
const kind = (r: ConsentReceipt): F => (r.kind === "delegation" ? "delegation" : r.disclosed ? "delivered" : r.decision === "permit" ? "not_delivered" : "blocked");
const who = (n: string) => n.split("/").pop()!;

export function Receipts() {
  useEngineVersion();
  const log = enforcement.receipts;
  const [filter, setFilter] = useState<F>("all");
  const [report, setReport] = useState(false);
  const [check, setCheck] = useState("");
  const items = useMemo(() => [...log.list()].reverse().filter((r) => filter === "all" || kind(r) === filter), [log.list().length, filter]); // eslint-disable-line react-hooks/exhaustive-deps
  const download = () => {
    const url = URL.createObjectURL(new Blob([log.exportJson()], { type: "application/json" }));
    const a = document.createElement("a"); a.href = url; a.download = "consentchain-receipts.json"; a.click(); URL.revokeObjectURL(url);
  };
  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">Session history · field names only</p>
          <h1>Consent receipts</h1>
        </div>
        <div className="row">
          <button className="btn sm" onClick={() => setReport((r) => !r)} aria-pressed={report}>Readable report</button>
          <button className="btn sm" onClick={download} disabled={log.list().length === 0}>Export JSON</button>
        </div>
      </div>
      <div className="row between" style={{ marginBottom: ".75rem" }}>
        <div className="filters" role="group" aria-label="Filter receipts">
          {FILTERS.map(([v, l]) => <button key={v} className="filter" aria-pressed={filter === v} onClick={() => setFilter(v)}>{l}</button>)}
        </div>
      </div>

      {report ? (
        <pre className="paper mono report">{log.readableReport() || "No receipts yet."}</pre>
      ) : items.length === 0 ? (
        <p className="notice" role="status">No receipts to show. Receipts appear when an agent asks for information.</p>
      ) : (
        <ul className="rlist">
          {items.map((r) => (
            <li key={r.id}>
              <details>
                <summary>
                  <time className="r-time" dateTime={new Date(r.timestamp).toISOString()}>{new Date(r.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</time>
                  <span className="r-main">
                    <strong>{r.kind === "delegation" ? `Delegation of ${r.destinationNetwork} access` : `${who(r.requestingNetwork)} → ${r.destinationNetwork}`}</strong>
                    <span className="muted">{r.requestedFields.map(fieldLabel).join(", ")}</span>
                  </span>
                  <span className="r-stamps">
                    <Stamp status={r.decision === "permit" ? "approved" : r.decision === "needs_consent" ? "awaiting" : "denied"} label={r.kind === "delegation" ? (r.decision === "permit" ? "Delegated" : "Refused") : undefined} />
                    {r.kind !== "delegation" && r.decision === "permit" && (r.disclosed ? <Stamp status="delivered" /> : <span className="tag">{r.execution.status === "unknown" ? "Delivery unknown" : "Not delivered"}</span>)}
                  </span>
                </summary>
                <div className="r-body">
                  <dl className="summary-grid">
                    <dt>Reason</dt><dd>{r.policyReason.text} <code>{r.policyReason.code}</code></dd>
                    <dt>Operation</dt><dd><code>{r.operation}</code> · {r.purpose}</dd>
                    <dt>Policy allowed</dt><dd>{r.approvedFields.length ? r.approvedFields.map(fieldLabel).join(", ") : "None"}</dd>
                    <dt>Delivery</dt><dd>{r.disclosed ? "Recipient confirmed receipt." : r.execution.detail ?? "Nothing was sent."}</dd>
                  </dl>
                  <details className="tech">
                    <summary>Technical details</summary>
                    <dl className="summary-grid">
                      <dt>Receipt</dt><dd className="mono">{r.id}</dd>
                      <dt>Request</dt><dd className="mono">{r.requestId}</dd>
                      <dt>Requesting network</dt><dd className="mono">{r.requestingNetwork}</dd>
                      <dt>Destination</dt><dd className="mono">{r.destinationOrigin}/{r.destinationNetwork}</dd>
                      <dt>Grant</dt><dd className="mono">{r.grantRef ?? "none"}{r.grantChain.length > 1 ? ` (chain: ${r.grantChain.join(" → ")})` : ""}</dd>
                      <dt>Digest</dt><dd className="mono">{r.digest.slice(0, 24)}…</dd>
                    </dl>
                    <pre className="mono" tabIndex={0}>{JSON.stringify(r, null, 2)}</pre>
                  </details>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
      <p className="note-line">
        <button className="btn sm quiet" onClick={() => { const v = log.verifyLocalChain(); setCheck(v.ok ? "Local hash links are consistent." : `Entry ${v.brokenAt} does not match its digest.`); }}>Check local hash links</button>
        {check && <span role="status"> {check}</span>} Hash links expose accidental edits only. Anyone who can edit this browser's data can recompute them, so they are not an independent record.
      </p>
    </>
  );
}

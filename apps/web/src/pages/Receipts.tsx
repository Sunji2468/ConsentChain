import { useState } from "react";
import { enforcement } from "../core/enforcement";
import { useEngineVersion } from "../hooks";
import { Stamp } from "../components/Stamp";

export function Receipts() {
  useEngineVersion();
  const log = enforcement.receipts;
  const items = [...log.list()].reverse();
  const [mode, setMode] = useState<"cards" | "report">("cards");
  const [check, setCheck] = useState<string>("");
  const download = () => {
    const url = URL.createObjectURL(new Blob([log.exportJson()], { type: "application/json" }));
    const a = document.createElement("a"); a.href = url; a.download = "consentchain-receipts.json"; a.click(); URL.revokeObjectURL(url);
  };
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Consent receipts</h1>
          <p>A record of each decision and whether anything was actually delivered. Receipts hold field names, never values.</p>
        </div>
        <div className="row">
          <button className="btn sm" onClick={() => setMode(mode === "cards" ? "report" : "cards")}>{mode === "cards" ? "Readable report" : "Card view"}</button>
          <button className="btn sm" onClick={download} disabled={items.length === 0}>Export JSON</button>
          <button className="btn sm" onClick={() => { const r = log.verifyLocalChain(); setCheck(r.ok ? "Local links are consistent." : `Entry ${r.brokenAt} does not match its recorded digest.`); }}>Check local links</button>
        </div>
      </div>
      <p className="notice" role="note"><strong>What the hash links do.</strong> Each receipt stores a digest of the one before it, which exposes accidental edits. Anyone who can edit this browser's data can recompute the digests, so this is not an independently verified or tamper-proof record. {check && <strong role="status"> {check}</strong>}</p>
      {items.length === 0 ? <p className="notice" role="status" style={{ marginTop: "1rem" }}>No receipts yet.</p> : mode === "report" ? (
        <pre className="paper mono" style={{ padding: "1rem", whiteSpace: "pre-wrap", overflowWrap: "anywhere", marginTop: "1rem" }}>{log.readableReport()}</pre>
      ) : (
        <ul style={{ listStyle: "none", padding: 0, margin: "1rem 0", display: "grid", gap: ".75rem" }}>
          {items.map((r) => (
            <li key={r.id} className="paper" style={{ padding: "1rem" }}>
              <div className="row between">
                <strong className="mono">{r.id}</strong>
                <span className="row tight"><Stamp status={r.decision === "permit" ? "approved" : r.decision === "needs_consent" ? "awaiting" : "denied"} label={r.decision === "permit" ? "Permitted" : r.decision === "needs_consent" ? "Needs consent" : "Denied"} /><span className="stamp info">Execution: {r.execution.status.replace("_", " ")}</span></span>
              </div>
              <dl className="summary-grid" style={{ marginTop: ".6rem" }}>
                <dt>Time</dt><dd>{new Date(r.timestamp).toLocaleString()}</dd>
                <dt>Requesting network</dt><dd className="mono">{r.requestingNetwork}</dd>
                <dt>Destination</dt><dd className="mono">{r.destinationNetwork} @ {r.destinationOrigin}</dd>
                <dt>Operation</dt><dd>{r.operation}</dd>
                <dt>Requested</dt><dd>{r.requestedFields.map((f) => <span className="chip" key={f} style={{ marginRight: 4 }}>{f}</span>)}</dd>
                <dt>Approved</dt><dd>{r.approvedFields.length ? r.approvedFields.map((f) => <span className="chip" key={f} style={{ marginRight: 4 }}>{f}</span>) : "None"}</dd>
                <dt>Policy reason</dt><dd><code>{r.policyReason.code}</code> {r.policyReason.text}</dd>
                <dt>Grant</dt><dd className="mono">{r.grantRef ?? "none"}</dd>
                <dt>Disclosed</dt><dd><strong>{r.disclosed ? "Yes, fields were delivered" : "No, nothing was delivered"}</strong>{r.execution.detail ? ` · ${r.execution.detail}` : ""}</dd>
              </dl>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

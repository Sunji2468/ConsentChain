import { useState } from "react";
import { Link } from "react-router-dom";
import { enforcement } from "../core/enforcement";
import { useObservable } from "../hooks";
import { plainEvent } from "../lib/plain";
import { Stamp } from "../components/Stamp";

type F = "all" | "shared" | "blocked" | "changes";
export function Activity() {
  const events = useObservable(enforcement.flow.store);
  const [f, setF] = useState<F>("all");
  const rows = [...events].filter((e) => e.status !== "requested" && e.source !== "runtime_trace").filter((e) => f === "all" || (f === "shared" && e.status === "delivered") || (f === "blocked" && ["denied", "revoked", "expired"].includes(e.status) && !!e.requestId) || (f === "changes" && (e.source === "user_action" || !!e.kind))).reverse();
  return (
    <>
      <div className="page-head"><div><p className="eyebrow">What happened to your information</p><h1>Information activity</h1></div><Link className="btn" to="/app/receipts">Receipts</Link></div>
      <label className="inline" style={{ marginBottom: "1rem" }}>Show <select value={f} onChange={(e) => setF(e.target.value as F)} aria-label="Filter activity"><option value="all">Everything</option><option value="shared">What was shared</option><option value="blocked">What was blocked</option><option value="changes">Changes to permissions</option></select></label>
      {rows.length === 0 ? <p className="notice" role="status">No activity yet.</p> : (
        <ol className="plain act">{rows.map((e) => <li key={e.id}><Stamp status={e.status} /><span>{plainEvent(e)}</span><time className="muted small" dateTime={new Date(e.at).toISOString()}>{new Date(e.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time></li>)}</ol>
      )}
      <p className="note-line">Activity lists field names, never values. Once an agent has received something, ConsentChain cannot take it back.</p>
    </>
  );
}

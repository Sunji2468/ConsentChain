import type { FlowEvent } from "../../core/flow";
import { Stamp } from "../Stamp";
import { fieldLabel } from "../../lib/fields";
import { REASONS, type ReasonCode } from "consentchain-sdk";

/** The three real stages of one request, shown separately: asked, decided, delivered. */
export function Lifecycle({ events }: { events: FlowEvent[] }) {
  const req = events.find((e) => e.status === "requested");
  const dec = events.find((e) => ["approved", "denied", "expired", "revoked"].includes(e.status));
  const del = events.find((e) => e.status === "delivered");
  const info = events.find((e) => e.status === "info");
  return (
    <ol className="lifecycle" aria-label="Request lifecycle">
      <li><span className="lc-step">1 Asked</span>{req ? <Stamp status="requested" /> : <span className="lc-none">no</span>}</li>
      <li><span className="lc-step">2 Policy decision</span>{dec ? <Stamp status={dec.status} /> : <span className="lc-none">pending</span>}</li>
      <li>
        <span className="lc-step">3 Delivery</span>
        {del ? <Stamp status="delivered" /> : dec?.status === "approved" ? <span className="lc-none">{info?.execution === "unknown" ? "Unknown. Not retried." : "Not confirmed"}</span> : <span className="lc-none">Nothing sent</span>}
      </li>
    </ol>
  );
}

export function FieldColumns({ requested, approved, delivered }: { requested: string[]; approved: string[]; delivered: string[] }) {
  return (
    <div className="field-cols">
      <div><h4>Asked for</h4><ul>{requested.map((f) => <li key={f}>{fieldLabel(f)}<code>{f}</code></li>)}</ul></div>
      <div><h4>Policy allowed</h4>{approved.length ? <ul>{approved.map((f) => <li key={f}>{fieldLabel(f)}</li>)}</ul> : <p className="muted">None</p>}</div>
      <div><h4>Delivered</h4>{delivered.length ? <ul>{delivered.map((f) => <li key={f}>{fieldLabel(f)}</li>)}</ul> : <p className="muted">None</p>}</div>
    </div>
  );
}

export function RuleList({ reasons }: { reasons: string[] }) {
  if (!reasons.length) return <p className="muted">All requested fields were covered by a valid grant.</p>;
  return <ul className="rules">{reasons.map((r) => <li key={r}><code>{r}</code><span>{REASONS[r as ReasonCode] ?? r}</span></li>)}</ul>;
}

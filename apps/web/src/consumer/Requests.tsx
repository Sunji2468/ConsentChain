import { Link } from "react-router-dom";
import { enforcement } from "../core/enforcement";
import { useObservable } from "../hooks";
import { RequestCard } from "./RequestCard";
import { Stamp } from "../components/Stamp";

export function Requests() {
  const pending = useObservable(enforcement.pending);
  const events = useObservable(enforcement.flow.store);
  const decided = [...events].filter((e) => e.source === "user_action" || e.status === "delivered" || e.status === "denied").slice(-8).reverse();
  return (
    <>
      <div className="page-head"><div><p className="eyebrow">Needs your decision</p><h1>Requests</h1></div></div>
      <p className="note-line">Agents ask here before anything leaves your wallet. Nothing is shared until you decide, and you can always say no.</p>
      <section aria-label="Waiting requests" aria-live="polite">
        {pending.length === 0 ? (
          <div className="empty"><p><strong>Nothing is waiting.</strong></p><p className="muted">When an agent needs information, its request appears here. Try asking your assistant to arrange a check-up.</p><Link className="btn" to="/app/assistant">Open the assistant</Link></div>
        ) : <div className="rstack">{pending.map((p) => <RequestCard key={p.id} item={p} />)}</div>}
      </section>
      {decided.length > 0 && (
        <section aria-labelledby="rd" style={{ marginTop: "2rem" }}>
          <h2 id="rd" style={{ fontSize: "1.1rem" }}>Recent decisions</h2>
          <ul className="plain act">{decided.map((e) => <li key={e.id}><Stamp status={e.status} /> <span>{e.summary}</span></li>)}</ul>
          <p><Link to="/app/activity">See all activity</Link></p>
        </section>
      )}
    </>
  );
}

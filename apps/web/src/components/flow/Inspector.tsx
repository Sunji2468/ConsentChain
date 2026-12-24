import { Link } from "react-router-dom";
import { idKey } from "consentchain-sdk";
import { enforcement } from "../../core/enforcement";
import type { FlowEvent } from "../../core/flow";
import { groupRequests, destState } from "../../core/flowState";
import { Stamp } from "../Stamp";
import { FieldColumns, Lifecycle, RuleList } from "./Lifecycle";
import type { Selection } from "./FlowCanvas";
import { fieldLabel } from "../../lib/fields";

const NODE_COPY: Record<string, { title: string; text: string }> = {
  coord: { title: "Coordinator agent", text: "Your agent. It reasons about the task and proposes requests as field ids. It never receives values, and it cannot change who receives them." },
  gate: { title: "Permission enforcement boundary", text: "Deterministic code, not a model. It checks grants, destination, operation, purpose, fields, expiry and use limits before the vault is read." },
  helper: { title: "Delegate agent", text: "A helper that received part of a grant. Its grant can only be narrower than its parent in fields, destination, expiry and delegation rights, and it ends when the parent ends." },
  passport: { title: "Your privacy passport", text: "Synthetic profile held in this browser. Values leave only through the boundary, to the exact network a grant names." },
};

export function Inspector({ selection, events }: { selection: Selection; events: readonly FlowEvent[] }) {
  const n = enforcement.nets;
  const all = [n.scheduling, n.insurance, n.transport, n.transportOverreach];
  if (!selection) return <div className="inspector-empty"><p className="eyebrow">Inspector</p><p>Select an agent or a connection to see its destination, fields, policy decision, grants and receipts.</p></div>;

  if (selection.kind === "node") {
    const c = NODE_COPY[selection.id];
    return (
      <div className="inspector-body">
        <p className="eyebrow">Inspector</p>
        <h2>{c?.title}</h2>
        <p>{c?.text}</p>
        {selection.id === "helper" && (
          <>
            <ul className="plain">{enforcement.engine.listGrants().filter((g) => idKey(g.principal) === idKey(n.helper)).map((g) => <li key={g.id}><Stamp status={enforcement.engine.grantStatus(g.id) === "active" ? "approved" : "revoked"} label={enforcement.engine.grantStatus(g.id).replace("_", " ")} /> {g.fields.map(fieldLabel).join(", ")} <span className="muted">from {g.parentGrantId}</span></li>)}</ul>
            <p><Link to="/grants">Manage delegations</Link></p>
          </>
        )}
        {selection.id === "passport" && <p><Link to="/passport">Open My Privacy Passport</Link></p>}
        {selection.id === "gate" && <p className="muted">Same engine, same rules for every destination. See <Link to="/grants">Grants</Link> for the current allow list.</p>}
      </div>
    );
  }

  const net = all.find((x) => idKey(x) === selection.key)!;
  const st = destState(events, net);
  const groups = groupRequests(events.filter((e) => e.to && idKey(e.to) === selection.key)).reverse();
  const latest = groups[0];
  const lastReq = latest?.events.find((e) => e.status === "requested");
  const lastDec = latest?.events.find((e) => ["approved", "denied", "expired", "revoked"].includes(e.status));
  const lastDel = latest?.events.find((e) => e.status === "delivered");
  const grants = enforcement.engine.listGrants().filter((g) => idKey(g.destination) === selection.key);
  const receipts = enforcement.receipts.list().filter((r) => `${r.destinationOrigin}/${r.destinationNetwork}` === selection.key).slice(-5).reverse();

  return (
    <div className="inspector-body">
      <p className="eyebrow">Inspector · destination</p>
      <h2>{net.network}</h2>
      <p className="mono muted">{net.origin}</p>
      <p>{st.count} request{st.count === 1 ? "" : "s"} · {st.allowed} allowed · {st.delivered} delivered · {st.blocked} blocked</p>
      {latest ? (
        <>
          <section><h3>Latest request</h3>
            <Lifecycle events={latest.events} />
            {lastReq && <p className="muted" style={{ margin: ".5rem 0" }}><code>{lastReq.operation}</code> · {lastReq.purpose}</p>}
            <FieldColumns requested={lastReq?.fields ?? []} approved={lastDec?.status === "approved" ? lastDec.approvedFields ?? [] : []} delivered={lastDel?.approvedFields ?? []} />
          </section>
          <section><h3>Policy decision</h3><RuleList reasons={lastDec?.status === "approved" ? [] : lastDec?.reasons ?? []} /></section>
        </>
      ) : <p className="muted">No request has been recorded for this destination.</p>}
      <section><h3>Grants</h3>
        {grants.length === 0 ? <p className="muted">None. Default is deny.</p> : (
          <ul className="plain">{grants.map((g) => <li key={g.id}><Stamp status={enforcement.engine.grantStatus(g.id) === "active" ? "approved" : "revoked"} label={enforcement.engine.grantStatus(g.id).replace("_", " ")} /> {g.fields.map(fieldLabel).join(", ")} · {g.mode.replace("_", " ")}</li>)}</ul>
        )}
      </section>
      <section><h3>Receipts</h3>
        {receipts.length === 0 ? <p className="muted">None yet.</p> : receipts.map((r) => (
          <details key={r.id} className="receipt-mini"><summary><span className="mono">{r.id}</span> {r.decision === "permit" ? (r.disclosed ? "Delivered" : "Allowed, not delivered") : "Blocked"}</summary>
            <pre className="mono" tabIndex={0}>{JSON.stringify(r, null, 2)}</pre></details>
        ))}
        <p><Link to="/receipts">All receipts</Link></p>
      </section>
    </div>
  );
}

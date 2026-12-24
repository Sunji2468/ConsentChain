import { enforcement } from "../core/enforcement";
import { useEngineVersion } from "../hooks";
import type { EventStatus } from "../core/flow";
import { Stamp } from "../components/Stamp";
import { fieldLabel } from "../lib/fields";

const map = (s: string): { st: EventStatus; label: string } =>
  s === "active" ? { st: "approved", label: "Active" } : s === "expired" ? { st: "expired", label: "Expired" } : s === "consumed" ? { st: "expired", label: "Used up" }
  : s === "ancestor_revoked" ? { st: "revoked", label: "Parent revoked" } : s === "session_ended" ? { st: "revoked", label: "Session ended" } : { st: "revoked", label: "Revoked" };

export function Grants() {
  useEngineVersion();
  const e = enforcement.engine;
  const grants = e.listGrants().filter((g) => !g.parentGrantId);
  return (
    <>
      <div className="page-head">
        <div><p className="eyebrow">Who can receive what</p><h1>Grants</h1></div>
        <button className="btn" onClick={() => enforcement.terminateSession()}>End demo session</button>
      </div>
      <p className="note-line">Revoking stops future disclosures through ConsentChain, including every grant derived from the revoked one. It cannot erase information already delivered.</p>
      {grants.length === 0 ? <p className="notice" role="status">No grants yet. Approve a request in the <a href="#/flow">live flow</a> to create one.</p> : (
        <ul className="glist">
          {grants.map((g) => {
            const st = map(e.grantStatus(g.id));
            return (
              <li key={g.id}>
                <div className="g-head">
                  <div><strong>{g.destination.network}</strong><div className="muted mono">{g.destination.origin}</div></div>
                  <div className="row tight"><Stamp status={st.st} label={st.label} /><button className="btn sm" disabled={e.grantStatus(g.id) !== "active"} onClick={() => e.revoke(g.id)}>Revoke</button></div>
                </div>
                <p className="g-fields">{g.fields.map(fieldLabel).join(", ")}</p>
                <p className="muted">{g.purpose} · {g.mode === "one_time" ? "one time" : g.mode === "session" ? "this session" : `until ${new Date(g.expiresAt!).toLocaleTimeString()}`}</p>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

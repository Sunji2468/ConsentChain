import { idKey, type NetworkIdentity } from "consentchain-sdk";
import { Link } from "react-router-dom";
import { enforcement } from "../core/enforcement";
import { useEngineVersion, useObservable } from "../hooks";
import { friendly, list } from "../lib/plain";
import { fieldLabel } from "../lib/fields";
import { Stamp } from "../components/Stamp";

export function Agents() {
  useEngineVersion(); const flow = useObservable(enforcement.flow.store);
  const n = enforcement.nets; const e = enforcement.engine;
  const agents: Array<[NetworkIdentity, string]> = [
    [n.scheduling, "Publishes a clinic's open slots"], [n.insurance, "Publishes accepted insurance plans"], [n.transport, "Publishes ride service zones"],
    [n.hotel, "Publishes hotel rooms"], [n.airportTransfer, "Arranges airport transfers"], [n.helper, "Your assistant's helper for scheduling"], [n.tripHelper, "Your assistant's helper for trips"],
    [n.transportOverreach, "Test fixture that asks for more than it needs"], [n.hotelOverreach, "Test fixture that asks for payment details and a credential"],
  ];
  const grants = e.listGrants();
  return (
    <>
      <div className="page-head"><div><p className="eyebrow">Who can receive your information</p><h1>Connected agents</h1></div></div>
      <p className="note-line">Each agent is a separate network with its own identity. Permission for one never carries over to another, even on the same website.</p>
      <ul className="alist">
        {agents.map(([net, blurb]) => {
          const key = idKey(net);
          const active = grants.filter((g) => idKey(g.destination) === key && e.grantStatus(g.id) === "active");
          const holder = grants.filter((g) => idKey(g.principal) === key && e.grantStatus(g.id) === "active");
          const received = [...new Set(flow.filter((x) => x.status === "delivered" && x.to && idKey(x.to) === key).flatMap((x) => x.approvedFields ?? []))];
          const fields = [...new Set(active.flatMap((g) => g.fields))];
          const status = active.length || holder.length ? "approved" : "info";
          return (
            <li key={key} className="acard">
              <div className="row between"><div><h2>{friendly(net.network)}</h2><p className="muted small">{blurb}</p></div><Stamp status={status} label={active.length || holder.length ? "Has access" : "No access"} /></div>
              <dl className="summary-grid">
                <dt>Can receive</dt><dd>{fields.length ? list(fields.map((f) => fieldLabel(f).toLowerCase())) : "Nothing right now"}</dd>
                <dt>Has received</dt><dd>{received.length ? list(received.map((f) => fieldLabel(f).toLowerCase())) : "Nothing"}</dd>
              </dl>
              <div className="row"><button className="btn sm" disabled={!(active.length || holder.length)} onClick={() => { for (const g of [...active, ...holder]) void enforcement.revoke(g.id); }}>Stop sharing with this agent</button>
                <details className="wrow-menu"><summary>Identity</summary><p className="mono small">{net.network}<br />{net.origin}</p></details></div>
            </li>
          );
        })}
      </ul>
      <p className="note-line">Inspect the published descriptors in the <Link to="/directory">developer directory</Link>.</p>
    </>
  );
}

import type { FlowEvent } from "../../core/flow";
import { groupRequests } from "../../core/flowState";
import { Stamp } from "../Stamp";
import { FieldColumns, Lifecycle, RuleList } from "./Lifecycle";

/** Vertical information-flow timeline for narrow screens. Each request expands to its lifecycle, fields and rule. */
export function MobileFlow({ events }: { events: readonly FlowEvent[] }) {
  const groups = groupRequests(events).reverse();
  if (groups.length === 0) return <p className="notice" role="status">Nothing recorded yet. Start the scenario to see requests travel from the coordinator, through the boundary, to a peer.</p>;
  return (
    <ol className="vflow" aria-label="Recorded requests, newest first">
      {groups.map((g) => {
        const req = g.events.find((e) => e.status === "requested");
        const dec = g.events.find((e) => ["approved", "denied", "expired", "revoked"].includes(e.status));
        const del = g.events.find((e) => e.status === "delivered");
        return (
          <li key={g.id} className={`vf s-${g.final.status}`}>
            <details>
              <summary>
                <span className="vf-dot" aria-hidden="true" />
                <span className="vf-main">
                  <strong>{g.to?.network ?? "Your action"}</strong>
                  <span className="muted">{g.final.summary}</span>
                </span>
                <Stamp status={g.final.status} />
              </summary>
              <div className="vf-body">
                {g.requestId ? (<><Lifecycle events={g.events} /><FieldColumns requested={req?.fields ?? []} approved={dec?.status === "approved" ? dec.approvedFields ?? [] : []} delivered={del?.approvedFields ?? []} /><RuleList reasons={dec?.status === "approved" ? [] : dec?.reasons ?? []} /></>) : <p className="muted">{g.final.summary}</p>}
              </div>
            </details>
          </li>
        );
      })}
    </ol>
  );
}

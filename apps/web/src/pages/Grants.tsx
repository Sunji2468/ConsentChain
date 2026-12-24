import { useState } from "react";
import { idKey, type Grant } from "consentchain-sdk";
import { PURPOSES } from "@consentchain/demo-fixtures";
import { enforcement } from "../core/enforcement";
import { useEngineVersion } from "../hooks";
import type { EventStatus } from "../core/flow";
import { Stamp } from "../components/Stamp";
import { DelegateSheet } from "../components/DelegateSheet";
import { fieldLabel } from "../lib/fields";
import { explain } from "../lib/explain";

const map = (s: string): { st: EventStatus; label: string } =>
  s === "active" ? { st: "approved", label: "Active" } : s === "expired" ? { st: "expired", label: "Expired" } : s === "consumed" ? { st: "expired", label: "Used up" }
  : s === "ancestor_revoked" ? { st: "revoked", label: "Parent revoked" } : s === "session_ended" ? { st: "revoked", label: "Session ended" } : { st: "revoked", label: "Revoked" };

export function Grants({ simple = false }: { simple?: boolean } = {}) {
  useEngineVersion();
  const [delegating, setDelegating] = useState<Grant | null>(null);
  const e = enforcement.engine;
  const roots = e.listGrants().filter((g) => !g.parentGrantId);
  return (
    <>
      <div className="page-head">
        <div><p className="eyebrow">Who can receive what</p><h1>{simple ? "Permissions" : "Grants"}</h1></div>
        <button className="btn" onClick={() => void enforcement.terminateSession()}>{simple ? "End this session" : "End demo session"}</button>
      </div>
      <p className="note-line">Revoking stops future disclosures through ConsentChain, including every grant derived from the revoked one. It cannot erase information already delivered.</p>
      {roots.length === 0 ? <p className="notice" role="status">No grants yet. Approve a request in the <a href="#/flow">live flow</a> to create one.</p> : (
        <ul className="glist">{roots.map((g) => <GrantCard key={g.id} g={g} onDelegate={setDelegating} simple={simple} />)}</ul>
      )}
      {delegating && <DelegateSheet parent={delegating} onClose={() => setDelegating(null)} />}
    </>
  );
}

function GrantCard({ g, onDelegate, parent, simple }: { g: Grant; onDelegate: (g: Grant) => void; parent?: Grant; simple?: boolean }) {
  const e = enforcement.engine;
  const st = map(e.grantStatus(g.id));
  const kids = e.listGrants().filter((k) => k.parentGrantId === g.id);
  const derived = e.descendants(g.id).filter((d) => e.grantStatus(d.id) === "active").length;
  const active = e.grantStatus(g.id) === "active";
  const canDelegate = active && g.delegation.allowed && g.delegation.maxDepth >= 1;
  const [note, setNote] = useState("");
  const [open, setOpen] = useState(false);

  // Simulated requests by this grant's holder. They go through the real engine and broker, like any agent request.
  const simulate = async (wide: boolean) => {
    const f = wide ? (parent ?? g).fields.find((x) => !g.fields.includes(x)) ?? "insurance.policy_ref" : g.fields[0]!;
    const op = g.operations[0]!;
    const r = await enforcement.disclose({ requestId: `sim_${Math.random().toString(36).slice(2, 7)}`, principal: g.principal, destination: g.destination, operation: op, purpose: g.purpose || PURPOSES.schedule, fields: [f], sessionId: g.sessionId, grantId: g.id }, "user_action");
    setNote(r.receipt.disclosed ? `Delivered ${fieldLabel(f)}.` : `Blocked (${explain(r.evaluation.primaryReason ?? "").rule}) Nothing was delivered.`);
  };

  return (
    <li className={parent ? "gchild" : undefined}>
      <div className="g-head">
        <div>
          <strong>{parent ? `Delegated to ${g.principal.network}` : g.destination.network}</strong>
          <div className="muted mono">{parent ? `for ${g.destination.network}` : g.destination.origin}</div>
        </div>
        <div className="row tight">
          <Stamp status={st.st} label={st.label} />
          <button className="btn sm" disabled={!active} onClick={() => void enforcement.revoke(g.id)}>{derived > 0 ? `Revoke + ${derived} derived` : "Revoke"}</button>
        </div>
      </div>

      <div className="g-fields">
        {parent ? parent.fields.map((f) => g.fields.includes(f)
          ? <span key={f} className="chip kept">{fieldLabel(f)}</span>
          : <span key={f} className="chip dropped" title="Not passed down"><s>{fieldLabel(f)}</s><span className="sr-only"> (not passed down)</span></span>)
          : g.fields.map((f) => <span key={f} className="chip">{fieldLabel(f)}</span>)}
      </div>
      <p className="muted g-meta">
        {g.purpose} · {g.mode === "one_time" ? "one time" : g.mode === "session" ? "this session" : `until ${new Date(g.expiresAt!).toLocaleTimeString()}`}
        {" · "}{g.delegation.allowed ? `may delegate ${g.delegation.maxDepth} more hop${g.delegation.maxDepth === 1 ? "" : "s"}` : "cannot delegate"}
        {parent && <> · limits: fields ⊆ parent, same destination, expiry ≤ parent</>}
      </p>
      <div className="row tight">
        {!simple && canDelegate && <button className="btn sm" onClick={() => onDelegate(g)}>Delegate…</button>}
        {!simple && parent && active && <><button className="btn sm quiet" onClick={() => simulate(false)}>Simulate a request it may make</button><button className="btn sm quiet" onClick={() => simulate(true)}>Simulate one outside its grant</button></>}
        {!simple && <button className="btn sm quiet" aria-expanded={open} onClick={() => setOpen((o) => !o)}>{open ? "Hide details" : "Details"}</button>}
      </div>
      {note && <p role="status" className="notice" style={{ marginTop: ".5rem" }}>{note}</p>}
      {open && (
        <dl className="summary-grid" style={{ marginTop: ".6rem" }}>
          <dt>Grant id</dt><dd className="mono">{g.id}</dd><dt>Holder</dt><dd className="mono">{idKey(g.principal)}</dd>
          <dt>Operations</dt><dd>{g.operations.join(", ")}</dd><dt>Uses</dt><dd>{e.usesOf(g.id)}{g.maxUses ? ` of ${g.maxUses}` : ""}</dd>
          {g.parentGrantId && <><dt>Parent</dt><dd className="mono">{g.parentGrantId}</dd></>}
        </dl>
      )}
      {kids.length > 0 && <ul className="gtree">{kids.map((k) => <GrantCard key={k.id} g={k} parent={g} onDelegate={onDelegate} simple={simple} />)}</ul>}
    </li>
  );
}

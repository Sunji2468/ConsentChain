import { idKey, REASONS, type Grant } from "consentchain-sdk";
import { enforcement } from "../core/enforcement";
import { useEngineVersion } from "../hooks";
import type { EventStatus } from "../core/flow";
import { Stamp } from "../components/Stamp";
import { FIELD_CATALOG } from "@consentchain/demo-fixtures";

const statusMap = (s: string): { st: EventStatus; label: string } =>
  s === "active" ? { st: "approved", label: "Active" } : s === "expired" ? { st: "expired", label: "Expired" } : s === "revoked" || s === "ancestor_revoked" || s === "session_ended" ? { st: "revoked", label: s === "ancestor_revoked" ? "Parent revoked" : s === "session_ended" ? "Session ended" : "Revoked" } : s === "consumed" ? { st: "expired", label: "Used up" } : { st: "info", label: s };
const lbl = (f: string) => FIELD_CATALOG.find((c) => c.id === f)?.label ?? f;

export function Grants() {
  useEngineVersion();
  const e = enforcement.engine;
  const grants = e.listGrants();
  const roots = grants.filter((g) => !g.parentGrantId);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Grants &amp; revocation</h1>
          <p>Who holds access, to which fields, until when, and what hangs off each grant. Revoking takes effect on the next request.</p>
        </div>
        <button className="btn danger" onClick={() => enforcement.terminateSession()}>End this demonstration session</button>
      </div>
      <p className="notice" role="note"><strong>What revocation can and cannot do.</strong> It stops future authorized access inside participating enforcement boundaries, including every grant derived from the revoked one. It cannot erase information a recipient already received.</p>
      {roots.length === 0 ? (
        <p className="notice" style={{ marginTop: "1rem" }} role="status">No grants yet. Run a step in the <a href="#/flow">live flow</a> and approve a request to create one.</p>
      ) : (
        <ul style={{ listStyle: "none", padding: 0, margin: "1rem 0", display: "grid", gap: "1rem" }}>
          {roots.map((g) => <GrantCard key={g.id} g={g} depth={0} />)}
        </ul>
      )}
    </>
  );
}

function GrantCard({ g, depth }: { g: Grant; depth: number }) {
  const e = enforcement.engine;
  const st = statusMap(e.grantStatus(g.id));
  const kids = e.descendants(g.id).filter((d) => d.parentGrantId === g.id);
  const active = e.grantStatus(g.id) === "active";
  return (
    <li className="paper" style={{ padding: "1rem", marginLeft: depth * 16 }}>
      <div className="row between">
        <div>
          <h2 style={{ fontSize: "1.05rem", margin: 0 }}>{g.issuer === "delegation" ? "Delegated grant" : "Grant"} to <code>{g.destination.network}</code></h2>
          <div className="mono" style={{ color: "var(--muted)" }}>{g.id}</div>
        </div>
        <Stamp status={st.st} label={st.label} />
      </div>
      <dl className="summary-grid" style={{ marginTop: ".75rem" }}>
        <dt>Holder</dt><dd><code>{g.principal.network}</code> <span className="mono" style={{ color: "var(--muted)" }}>{g.principal.origin}</span></dd>
        <dt>Destination</dt><dd><code>{g.destination.network}</code> <span className="mono" style={{ color: "var(--muted)" }}>{g.destination.origin}</span></dd>
        <dt>Operations</dt><dd>{g.operations.join(", ")}</dd>
        <dt>Purpose label</dt><dd>{g.purpose}</dd>
        <dt>Fields</dt><dd>{g.fields.map((f) => <span key={f} className="chip" title={lbl(f)} style={{ marginRight: 4 }}>{f}</span>)}</dd>
        <dt>Duration</dt><dd>{g.mode === "one_time" ? "One time" : g.mode === "session" ? "This session" : "Time limited"}{g.expiresAt ? `, until ${new Date(g.expiresAt).toLocaleTimeString()}` : ""}{g.maxUses ? `, ${e.usesOf(g.id)}/${g.maxUses} uses` : ""}</dd>
        <dt>Delegation</dt><dd>{g.delegation.allowed ? `Allowed, up to ${g.delegation.maxDepth} hop(s)` : "Not allowed"}{g.parentGrantId ? ` · derived from ${g.parentGrantId}` : ""}</dd>
      </dl>
      <div className="row">
        <button className="btn sm danger" disabled={!active && e.grantStatus(g.id) !== "consumed"} onClick={() => e.revoke(g.id)}>Revoke this grant</button>
        {kids.length > 0 && <button className="btn sm" onClick={() => kids.forEach((k) => e.revoke(k.id))}>Revoke {kids.length} derived delegation{kids.length === 1 ? "" : "s"} only</button>}
      </div>
      {kids.length > 0 && <ul style={{ listStyle: "none", padding: 0, margin: ".75rem 0 0", display: "grid", gap: ".6rem" }}>{kids.map((k) => <GrantCard key={k.id} g={k} depth={depth + 1} />)}</ul>}
      <span hidden>{idKey(g.destination)}{REASONS.NO_GRANT}</span>
    </li>
  );
}

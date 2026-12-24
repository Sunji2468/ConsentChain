import { useEffect, useMemo, useRef, useState } from "react";
import { ConsentEngine, REASONS, type NetworkIdentity, type ReasonCode } from "consentchain-sdk";
import { FIELD_CATALOG } from "@consentchain/demo-fixtures";
import { Stamp } from "./Stamp";
import { IconPause, IconPlay } from "./Icons";
import type { EventStatus } from "../core/flow";

/**
 * Landing-page demonstration. It runs its OWN ConsentEngine with fictional grants. The sequence is scripted,
 * but every outcome shown is computed by the real policy engine, not hard-coded into the markup.
 */
const net = (network: string): NetworkIdentity => ({ origin: "https://demo.invalid", network });
const ME = net("personal_assistant");
const SCHED = net("scheduling"), INS = net("insurance"), TRANS = net("transport"), HELPER = net("scheduling_helper");
const SESSION = "hero";
const label = (f: string) => FIELD_CATALOG.find((c) => c.id === f)?.label ?? f;

interface Row { id: string; name: string; net: NetworkIdentity; requested: string[]; status?: EventStatus; note?: string; reason?: ReasonCode; delivered?: string[] }

function buildEngine() {
  const e = new ConsentEngine({ catalog: FIELD_CATALOG });
  e.issueGrant({ principal: ME, destination: SCHED, operations: ["schedule"], purpose: "Book a check-up", fields: ["identity.display_name", "availability.days"], mode: "session", sessionId: SESSION, delegation: { allowed: true, maxDepth: 1 } });
  e.issueGrant({ principal: ME, destination: INS, operations: ["verify"], purpose: "Verify coverage", fields: ["insurance.provider", "insurance.policy_ref"], mode: "session", sessionId: SESSION });
  e.issueGrant({ principal: ME, destination: TRANS, operations: ["ride"], purpose: "Arrange a ride", fields: ["transport.pickup_area", "appointment.time"], mode: "session", sessionId: SESSION });
  return e;
}

const SCRIPT: Array<{ row: string; fields: string[]; op: string; purpose: string; principal?: NetworkIdentity; dest?: NetworkIdentity; delegateFirst?: boolean }> = [
  { row: "scheduling", fields: ["identity.display_name", "availability.days"], op: "schedule", purpose: "Book a check-up" },
  { row: "insurance", fields: ["insurance.provider", "insurance.policy_ref"], op: "verify", purpose: "Verify coverage" },
  { row: "transport", fields: ["transport.pickup_area", "appointment.time"], op: "ride", purpose: "Arrange a ride" },
  { row: "transport", fields: ["insurance.policy_ref"], op: "ride", purpose: "Arrange a ride" },
  { row: "helper", fields: ["identity.display_name", "availability.days"], op: "schedule", purpose: "Book a check-up", principal: HELPER, dest: SCHED, delegateFirst: true },
];

export function HeroDemo() {
  const reduced = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [paused, setPaused] = useState(false);
  const [rows, setRows] = useState<Row[]>(() => initial());
  const [banner, setBanner] = useState<{ text: string; rule: string } | null>(null);
  const [live, setLive] = useState("");
  const step = useRef(0);
  const engine = useRef<ConsentEngine>(buildEngine());
  const delegated = useRef(false);

  function initial(): Row[] {
    return [
      { id: "scheduling", name: "Scheduling", net: SCHED, requested: [] },
      { id: "insurance", name: "Insurance", net: INS, requested: [] },
      { id: "transport", name: "Transport", net: TRANS, requested: [] },
      { id: "helper", name: "Scheduling helper (delegate)", net: HELPER, requested: [] },
    ];
  }

  const advance = useMemo(() => () => {
    const e = engine.current;
    if (step.current >= SCRIPT.length) return false;
    const s = SCRIPT[step.current++]!;
    if (s.delegateFirst && !delegated.current) {
      delegated.current = true;
      const parent = e.listGrants().find((g) => g.destination.network === "scheduling")!;
      e.delegate(parent.id, { delegatedBy: ME, delegate: HELPER, fields: ["identity.display_name"] });
    }
    const ev = e.authorize({ requestId: `h${step.current}`, principal: s.principal ?? ME, destination: s.dest ?? { scheduling: SCHED, insurance: INS, transport: TRANS }[s.row as "scheduling"], operation: s.op, purpose: s.purpose, fields: s.fields, sessionId: SESSION });
    const status: EventStatus = ev.decision === "permit" ? "approved" : "denied";
    if (ev.reservationId) e.settle(ev.reservationId, "delivered");
    setRows((rs) => rs.map((r) => (r.id === s.row ? { ...r, requested: s.fields, status, reason: ev.primaryReason ?? undefined, delivered: ev.decision === "permit" ? ev.approvedFields : [] } : r)));
    const name = { scheduling: "Scheduling", insurance: "Insurance", transport: "Transport", helper: "The scheduling helper" }[s.row]!;
    if (ev.decision !== "permit") {
      const text = s.row === "helper"
        ? "The helper asked for more than its delegated grant allows."
        : `${name} requested ${s.fields.map((f) => label(f).toLowerCase()).join(" and ")} outside its approved permissions.`;
      setBanner({ text, rule: `Policy decision: DENY · ${ev.primaryReason} · No protected field transferred` });
      setLive(`Blocked. ${text}`);
    } else {
      setLive(`Allowed. ${name} received ${ev.approvedFields.length} fields.`);
    }
    return true;
  }, []);

  useEffect(() => {
    if (reduced) { // reduced motion: show the whole outcome at once, no timers
      while (advance());
      return;
    }
    if (paused) return;
    const t = setInterval(() => { if (!advance()) clearInterval(t); }, 1700);
    return () => clearInterval(t);
  }, [paused, reduced, advance]);

  const replay = () => { engine.current = buildEngine(); delegated.current = false; step.current = 0; setRows(initial()); setBanner(null); setPaused(false); if (reduced) setTimeout(() => { while (advance()); }, 0); };

  return (
    <figure className="hero-viz" aria-label="Interactive illustration of a fictional appointment request">
      <div className="row between" style={{ marginBottom: ".75rem" }}>
        <span className="fiction-tag">Fictional scenario</span>
        <span className="row tight">
          {!reduced && <button className="btn sm quiet" onClick={() => setPaused((p) => !p)} aria-pressed={paused}>{paused ? <IconPlay className="" /> : <IconPause className="" />}{paused ? "Resume" : "Pause"}</button>}
          <button className="btn sm quiet" onClick={replay}>Replay</button>
        </span>
      </div>
      <div style={{ display: "grid", gap: ".5rem" }}>
        <div className="row" style={{ gap: ".5rem" }}>
          <div className="node-card you" style={{ cursor: "default", flex: "1 1 140px" }}><div className="kind">You</div><div className="name">Personal information vault</div></div>
          <span aria-hidden="true" style={{ color: "var(--muted)" }}>→</span>
          <div className="node-card" style={{ cursor: "default", flex: "1 1 140px" }}><div className="kind">Personal assistant</div><div className="name">Arrange an appointment</div></div>
        </div>
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: ".45rem" }} aria-label="Requests to peer agents">
          {rows.map((r) => (
            <li key={r.id} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: ".2rem .75rem", alignItems: "center", padding: ".55rem .7rem", border: "1px solid var(--line)", borderRadius: 10, background: "var(--bg)", opacity: r.status ? 1 : 0.55 }}>
              <div>
                <strong>{r.name}</strong>
                <div style={{ fontSize: ".78rem", color: "var(--muted)" }}>
                  {r.requested.length === 0 ? "Waiting for a request" : r.status === "approved" ? `Received: ${r.delivered!.map(label).join(", ")}` : `Asked for ${r.requested.map(label).join(", ")}. Received: nothing`}
                </div>
              </div>
              {r.status ? <Stamp status={r.status} /> : <span className="tag">idle</span>}
              {r.status === "denied" && r.reason && <div style={{ gridColumn: "1 / -1", fontSize: ".78rem", color: "var(--no-ink)" }}><code>{r.reason}</code> {REASONS[r.reason]}</div>}
            </li>
          ))}
        </ul>
        <div role="status" aria-live="polite" className={banner ? "notice warn" : "sr-only"} style={banner ? { minHeight: 64 } : undefined}>
          {banner ? <><strong>Unauthorized disclosure blocked.</strong> {banner.text}<div className="mono" style={{ marginTop: 4 }}>{banner.rule}</div></> : live}
        </div>
      </div>
      <figcaption style={{ fontSize: ".78rem", color: "var(--muted)", marginTop: ".6rem" }}>
        Fictional data and a scripted sequence. Each outcome above is computed live by the policy engine in your browser. The same engine guards the real demo.
      </figcaption>
    </figure>
  );
}

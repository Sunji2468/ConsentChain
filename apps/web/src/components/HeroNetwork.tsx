import { useMemo, useRef, useState } from "react";
import { idKey } from "consentchain-sdk";
import { PURPOSES } from "@consentchain/demo-fixtures";
import { Enforcement } from "../core/enforcement";
import { destState, STATE_WORD } from "../core/flowState";
import type { FlowEvent } from "../core/flow";
import { Stamp } from "./Stamp";
import { IconPause, IconPlay } from "./Icons";
import { useObservable } from "../hooks";
import { fieldLabel } from "../lib/fields";

/**
 * Landing-page demonstration. It uses its OWN Enforcement instance (same engine, broker, receipts and recipient inboxes as the app),
 * so every state below comes from a recorded event. No AI model runs here: you choose each step and the real policy engine decides.
 */
const AGENT_IDS = ["scheduling", "insurance", "transport"] as const;
type AgentId = (typeof AGENT_IDS)[number];
const AGENT_TITLE: Record<AgentId, string> = { scheduling: "Clinic scheduling", insurance: "Care insurance desk", transport: "Ride desk" };
const AGENT_OP: Record<AgentId, { op: string; purpose: string }> = {
  scheduling: { op: "schedule_appointment", purpose: PURPOSES.schedule },
  insurance: { op: "verify_coverage", purpose: PURPOSES.verify },
  transport: { op: "arrange_transport", purpose: PURPOSES.transport },
};
const FIELDS = ["identity.display_name", "availability.days", "transport.pickup_area", "appointment.time", "insurance.policy_ref"];
const PEER_Y = [80, 210, 340]; // path end y in the 1000x430 viewBox
const reduced = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
let seq = 0;

export function HeroNetwork() {
  const hero = useMemo(() => new Enforcement({ isolated: true }), []);
  const events = useObservable(hero.flow.store);
  useObservable(hero.version);
  const [agent, setAgent] = useState<AgentId>("scheduling");
  const [field, setField] = useState("identity.display_name");
  const [paused, setPaused] = useState(false);
  const [note, setNote] = useState("");
  const revokedOnce = useRef(false);
  const net = hero.nets[agent];

  const activeGrant = hero.engine.listGrants().find((g) => idKey(g.destination) === idKey(net) && hero.engine.grantStatus(g.id) === "active");
  const nets = AGENT_IDS.map((id) => ({ id, net: hero.nets[id], st: destState(events, hero.nets[id]) }));
  const last = events.at(-1);
  const animateId = !paused && !reduced() && last && ["requested", "approved", "delivered"].includes(last.status) && last.requestId ? last.id : undefined;

  const request = async (f: string) => {
    const cfg = AGENT_OP[agent];
    const req = { requestId: `hero_${++seq}`, principal: hero.nets.coordinator, destination: net, operation: cfg.op, purpose: cfg.purpose, fields: [f], sessionId: hero.sessionId.get() };
    const r = await hero.disclose(req, "scripted_fixture");
    if (r.evaluation.decision === "needs_consent") {
      hero.flow.push({ source: "policy_engine", status: "denied", requestId: req.requestId, from: req.principal, to: net, operation: cfg.op, purpose: cfg.purpose, fields: [f], reasons: ["NO_GRANT"], receiptId: r.receipt.id, execution: "not_attempted", summary: `Blocked for ${net.network}: no grant exists. Default is deny.` });
      setNote(`Blocked: ${AGENT_TITLE[agent]} has no grant for ${fieldLabel(f)}. Nothing was delivered.`);
    } else if (r.evaluation.decision === "permit") {
      setNote(r.receipt.disclosed ? `Policy allowed it and ${AGENT_TITLE[agent]} confirmed receipt of ${fieldLabel(f)}.` : "Policy allowed it, but delivery was not confirmed.");
    } else {
      setNote(`Blocked: ${r.evaluation.primaryReason}. Nothing was delivered.`);
    }
  };
  const grant = () => {
    const cfg = AGENT_OP[agent];
    const res = hero.engine.issueGrant({ principal: hero.nets.coordinator, destination: net, operations: [cfg.op], purpose: cfg.purpose, fields: [field], mode: "session", sessionId: hero.sessionId.get() });
    setNote(res.ok ? `You granted ${AGENT_TITLE[agent]} access to ${fieldLabel(field)} for this session. Nothing has been sent yet.` : `Grant refused: ${res.reasons.join(", ")}`);
  };
  const revoke = () => {
    if (!activeGrant) return;
    hero.engine.revoke(activeGrant.id); revokedOnce.current = true;
    setNote("Revoked. Future requests under this grant will be refused. Anything already delivered stays delivered.");
  };
  const reset = () => { hero.resetDemo(); revokedOnce.current = false; setNote(""); };

  // Passport indicators come from recorded events and live grants.
  const rows = [...FIELDS, "credential.account_secret"].map((f) => {
    if (f.startsWith("credential.")) return { f, cls: "off", text: "Credential: never shared" };
    const deliveredTo = events.filter((e) => e.status === "delivered" && e.approvedFields?.includes(f) && e.to).map((e) => e.to!.network);
    const grants = hero.engine.listGrants().filter((g) => g.fields.includes(f));
    const live = grants.filter((g) => hero.engine.grantStatus(g.id) === "active");
    if (live.length) return { f, cls: "on", text: `Permission: ${live.map((g) => g.destination.network).join(", ")}${deliveredTo.length ? ` · delivered` : ` · not sent yet`}` };
    if (grants.length) return { f, cls: "off", text: `Permission revoked${deliveredTo.length ? ` · delivered earlier` : ""}` };
    return { f, cls: "off", text: "Never shared" };
  });
  const recent = [...events].filter((e) => e.requestId || e.status === "revoked" || e.source === "user_action").slice(-6).reverse();
  const stageCls = `hn-stage${paused ? " hn-paused" : ""}`;
  const mid = (x1: number, y1: number, x2: number, y2: number) => `M${x1} ${y1} C ${(x1 + x2) / 2} ${y1}, ${(x1 + x2) / 2} ${y2}, ${x2} ${y2}`;

  return (
    <section className="hn" aria-labelledby="hn-h">
      <div className="hn-head">
        <h2 id="hn-h" className="sr-only">Interactive demonstration</h2>
        <span className="fiction-tag">Fictional data · no AI model runs here</span>
        <p>You drive each step. The real policy engine decides. Connections appear only after a recorded event.</p>
        <button className="btn sm quiet" aria-pressed={paused} onClick={() => setPaused((p) => !p)}>{paused ? <IconPlay className="" /> : <IconPause className="" />}{paused ? "Resume animation" : "Pause animation"}</button>
      </div>

      <div className={stageCls}>
        <svg className="hn-svg" viewBox="0 0 1000 430" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <path className="hn-path s-none" d={mid(250, 300, 575, 410)} />
          {nets.some((n) => n.st.delivered > 0) && <path className="hn-path s-delivered" d={mid(250, 300, 575, 410)} style={{ opacity: 0.35 }} />}
          {nets.map((n, i) => {
            const d = mid(480, 210, 700, PEER_Y[i]!);
            const st = n.st.status === "approved" ? "approved" : n.st.status;
            return (
              <g key={n.id}>
                <path className={`hn-path s-${st === "info" || st === "awaiting" ? "none" : st}`} d={d} />
                {st === "denied" && <path className="hn-path ghost" d={d} />}
                {animateId && last?.to && idKey(last.to) === idKey(n.net) && last.status !== "denied" && <path key={animateId} className="hn-trace" pathLength={1} d={d} />}
              </g>
            );
          })}
          {animateId && last?.status === "delivered" && <path key={`r${animateId}`} className="hn-trace" pathLength={1} d={mid(250, 300, 575, 410)} />}
        </svg>

        <div className="hn-box hn-passport" aria-label="Privacy passport">
          <p className="hn-eyebrow">You</p><h3>Your privacy passport</h3>
          <ul className="hn-fields">{rows.map((r) => <li key={r.f} className={r.cls}><b>{r.f.startsWith("credential.") ? "Account secret" : fieldLabel(r.f)}</b><span>{r.text}</span></li>)}</ul>
        </div>
        <div className="hn-box hn-coord"><p className="hn-eyebrow">Coordinator agent</p><h3>Proposes field ids</h3><small className="muted">Never sees values</small></div>
        <div className="hn-box hn-gate" aria-label="Permission enforcement boundary"><span>Permission boundary</span></div>
        {nets.map((n, i) => (
          <div key={n.id} className={`hn-box hn-peer${agent === n.id ? " focus" : ""}`} style={{ top: `${((PEER_Y[i]! - 60) / 430) * 100}%` }}>
            <div className="top"><div><p className="hn-eyebrow">Peer network</p><h3>{AGENT_TITLE[n.id]}</h3></div>{n.st.status === "none" ? <span className="tag">No request</span> : <Stamp status={n.st.status} />}</div>
            <small>{received(hero, n.net) || "Nothing received"}</small>
          </div>
        ))}
      </div>

      <div className="hn-vert">
        <div className="hv-card passport"><p className="hn-eyebrow" style={{ color: "var(--lavender)" }}>You</p><strong>Your privacy passport</strong>
          <ul className="hn-fields" style={{ fontSize: ".9rem" }}>{rows.map((r) => <li key={r.f} className={r.cls}><b>{r.f.startsWith("credential.") ? "Account secret" : fieldLabel(r.f)}</b><span>{r.text}</span></li>)}</ul></div>
        <p className="hv-link">Coordinator → permission boundary</p>
        <ul className="hv-peers">{nets.map((n) => <li key={n.id}><div className="top"><strong>{AGENT_TITLE[n.id]}</strong>{n.st.status === "none" ? <span className="tag">No request</span> : <Stamp status={n.st.status} />}</div><small className="muted">{received(hero, n.net) || "Nothing received"}</small></li>)}</ul>
      </div>

      <div className="hn-controls" role="group" aria-label="Try it: grant, request, revoke">
        <label>Agent <select value={agent} onChange={(e) => setAgent(e.target.value as AgentId)}>{AGENT_IDS.map((a) => <option key={a} value={a}>{AGENT_TITLE[a]}</option>)}</select></label>
        <label>Field <select value={field} onChange={(e) => setField(e.target.value)}>{FIELDS.map((f) => <option key={f} value={f}>{fieldLabel(f)}</option>)}</select></label>
        <button className="btn primary" onClick={grant}>1 Grant access</button>
        <button className="btn" onClick={() => request(field)}>{revokedOnce.current ? "4 Request again" : "2 Agent requests it"}</button>
        <button className="btn" onClick={revoke} disabled={!activeGrant}>3 Revoke</button>
        <button className="btn quiet" onClick={() => request(field === "insurance.policy_ref" ? "identity.display_name" : "insurance.policy_ref")}>Ask for a field not granted</button>
        <button className="btn quiet" onClick={reset}>Reset</button>
      </div>
      <p role="status" aria-live="polite" className="hn-note">{note || "Start with “1 Grant access”, then let the agent ask."}</p>
      {recent.length > 0 && (
        <ol className="hn-log" aria-label="Recorded events, newest first">
          {recent.map((e) => <li key={e.id}><Stamp status={e.status} label={logLabel(e)} /><span>{e.summary}</span></li>)}
        </ol>
      )}
    </section>
  );
}

const logLabel = (e: FlowEvent) => (e.status === "approved" && !e.requestId ? "Grant issued" : STATE_WORD[e.status]);

function received(hero: Enforcement, net: { origin: string; network: string }) {
  const ib = hero.inboxes.get(idKey(net));
  const fields = ib ? ib.store.get().flatMap((d) => Object.keys(d.fields)) : [];
  return fields.length ? `Received: ${fields.map(fieldLabel).join(", ")}` : "";
}

import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { REASONS, idKey, type ReasonCode } from "consentchain-sdk";
import { FIELD_CATALOG } from "@consentchain/demo-fixtures";
import { enforcement } from "../core/enforcement";
import { buildWalkthrough } from "../core/walkthrough";
import type { EventSource, EventStatus, FlowEvent } from "../core/flow";
import { FlowGraph, deriveEdgeEvents } from "../components/FlowGraph";
import { RuntimeMount } from "../components/RuntimeMount";
import { Stamp } from "../components/Stamp";
import { IconCheck, IconPause, IconPlay } from "../components/Icons";
import { useEngineVersion, useObservable } from "../hooks";

const SOURCE_LABEL: Record<EventSource, string> = {
  policy_engine: "Deterministic policy evaluation",
  agent_runtime: "Agent network run (browser runtime)",
  scripted_fixture: "Scripted fixture (real policy engine)",
  user_action: "Your action",
  runtime_trace: "Runtime trace",
};
const FILTERS: Array<[EventStatus | "all", string]> = [["all", "All"], ["approved", "Allowed"], ["denied", "Blocked"], ["awaiting", "Awaiting you"], ["expired", "Expired"], ["revoked", "Revoked"]];
const fieldLabel = (id: string) => FIELD_CATALOG.find((f) => f.id === id)?.label ?? id;
const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

export function Flow() {
  const events = useObservable(enforcement.flow.store);
  useEngineVersion();
  const [filter, setFilter] = useState<EventStatus | "all">("all");
  const [paused, setPaused] = useState(false);
  const [selected, setSelected] = useState<{ kind: "node" | "event"; id: string } | null>(null);
  const steps = useMemo(() => buildWalkthrough(), []);
  const [done, setDone] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState<number | null>(null);
  const [focus, setFocus] = useState(0);

  const visible = useMemo(() => (filter === "all" ? events : events.filter((e) => e.status === filter)), [events, filter]);
  const pickNode = useCallback((id: string) => setSelected({ kind: "node", id }), []);
  const pickEvent = useCallback((eventId: string | undefined) => { if (eventId) setSelected({ kind: "event", id: eventId }); }, []);

  const run = async (i: number) => {
    setBusy(steps[i]!.id);
    try { await steps[i]!.run(); setDone((d) => new Set(d).add(steps[i]!.id)); } finally { setBusy(null); }
  };
  const reset = () => { enforcement.resetDemo(); setDone(new Set()); setSelected(null); setFocus(0); };

  const selectedEvent = selected?.kind === "event" ? events.find((e) => e.id === selected.id) : undefined;

  return (
    <>
      <div className="page-head">
        <div>
          <p className="fiction-tag">Fictional scenario · synthetic data</p>
          <h1>Live information flow</h1>
          <p>Watch each agent request travel to its destination, inspect the policy decision, and approve or reject specific fields. Connections appear only when a request was actually recorded.</p>
        </div>
        <div className="row">
          <button className="btn sm" aria-pressed={paused} onClick={() => setPaused((p) => !p)}>{paused ? <IconPlay className="" /> : <IconPause className="" />}{paused ? "Resume animation" : "Pause animation"}</button>
          <button className="btn sm" onClick={reset}>Reset demo</button>
        </div>
      </div>

      <section aria-labelledby="walk-h" className="paper" style={{ padding: "1rem", marginBottom: "1rem" }}>
        <div className="row between">
          <h2 id="walk-h" style={{ fontSize: "1.15rem", margin: 0 }}>Guided walkthrough</h2>
          <span className="fiction-tag">Scripted fixture</span>
        </div>
        <p style={{ color: "var(--muted)", fontSize: ".9rem", margin: ".4rem 0 .8rem" }}>
          A script chooses what to ask, so you can see every outcome without an AI key. Each request still goes through the real policy engine and the real vault boundary. To watch agents decide for themselves, use the agent network further down.
        </p>
        <ol className="stepper" aria-label="Walkthrough steps">
          {steps.map((s, i) => (
            <li key={s.id}><button aria-current={i === focus ? "step" : undefined} aria-label={`Step ${s.id}: ${s.title}${done.has(s.id) ? " (done)" : ""}`} onClick={() => setFocus(i)}>{s.id}{done.has(s.id) && <IconCheck className="" />}</button></li>
          ))}
        </ol>
        <div className="row between" style={{ alignItems: "flex-start" }}>
          <div style={{ flex: "1 1 320px" }}>
            <strong>{steps[focus]!.id}. {steps[focus]!.title}</strong>
            <div style={{ fontSize: ".88rem", color: "var(--muted)" }}>{steps[focus]!.detail}</div>
            <div style={{ fontSize: ".88rem" }}><em>Expected: {steps[focus]!.expect}</em></div>
          </div>
          <div className="row">
            <button className="btn primary" disabled={busy !== null} onClick={async () => { await run(focus); if (focus < steps.length - 1) setFocus(focus + 1); }}>{busy === steps[focus]!.id ? "Running…" : done.has(steps[focus]!.id) ? "Run again" : "Run this step"}</button>
          </div>
        </div>
      </section>

      <div className="row between" style={{ marginBottom: ".75rem" }}>
        <div className="filters" role="group" aria-label="Filter requests by outcome">
          {FILTERS.map(([v, l]) => <button key={v} className="filter" aria-pressed={filter === v} onClick={() => setFilter(v)}>{l}</button>)}
        </div>
        <div className="legend" aria-label="Legend">
          <span><Stamp status="approved" /> delivered</span>
          <span><Stamp status="denied" /> nothing delivered</span>
          <span>Dotted grey line: demonstration topology, no request yet</span>
        </div>
      </div>

      <div className="flow-layout">
        <div>
          <FlowGraph events={events} selected={selected} filter={filter} paused={paused} onPickNode={pickNode} onPickEvent={pickEvent} />
          <MobileFlow events={events} onPickEvent={pickEvent} />
        </div>
        <Inspector selected={selected} event={selectedEvent} events={events} />
      </div>

      <section aria-labelledby="tl-h" style={{ marginTop: "1.5rem" }}>
        <h2 id="tl-h" style={{ fontSize: "1.2rem" }}>Event timeline</h2>
        <p style={{ color: "var(--muted)", fontSize: ".9rem" }}>The same events as the diagram, in text. Field names only; values are never shown here.</p>
        <Timeline events={visible} selectedId={selectedEvent?.id} onPick={(id) => setSelected({ kind: "event", id })} />
      </section>

      <details style={{ marginTop: "1.5rem" }} className="paper">
        <summary style={{ padding: "1rem", cursor: "pointer", fontWeight: 700, minHeight: 44 }}>Run the real agent network in your browser</summary>
        <div style={{ padding: "0 1rem 1rem" }}><RuntimeMount /></div>
      </details>
    </>
  );
}

function Timeline({ events, selectedId, onPick }: { events: readonly FlowEvent[]; selectedId?: string; onPick: (id: string) => void }) {
  if (events.length === 0) return <p className="notice" role="status">No events yet. Run a walkthrough step or an agent request.</p>;
  return (
    <ol className="timeline" aria-live="polite">
      {[...events].reverse().map((e) => (
        <li key={e.id} data-selected={e.id === selectedId}>
          <Stamp status={e.status} />
          <button className="ev" onClick={() => onPick(e.id)} aria-label={`${e.summary}. Open details.`}>
            <div><strong>{e.summary}</strong></div>
            <div style={{ fontSize: ".82rem", color: "var(--muted)" }}>
              <time dateTime={new Date(e.at).toISOString()}>{time(e.at)}</time> · {SOURCE_LABEL[e.source]}
              {e.fields && e.fields.length > 0 && <> · asked for {e.fields.map(fieldLabel).join(", ")}</>}
            </div>
          </button>
        </li>
      ))}
    </ol>
  );
}

function MobileFlow({ events, onPickEvent }: { events: readonly FlowEvent[]; onPickEvent: (id?: string) => void }) {
  const n = enforcement.nets;
  const latest = deriveEdgeEvents(events);
  const dests = [["Clinic scheduling", n.scheduling], ["Care insurance desk", n.insurance], ["Ride desk", n.transport], ["Ride desk (over-asking test fixture)", n.transportOverreach]] as const;
  return (
    <div className="mobile-flow" aria-label="Agents, simplified for small screens">
      <div className="notice">You → Personal information vault → Coordinator. Each agent below is a destination the coordinator has asked.</div>
      {dests.map(([name, net]) => {
        const rec = latest.get(idKey(net));
        const inbox = enforcement.inboxes.get(idKey(net))!;
        const got = inbox.store.get().reduce((a, d) => a + Object.keys(d.fields).length, 0);
        return (
          <details key={name} className="agent-card">
            <summary><span>{name}</span>{rec ? <Stamp status={rec.ev.status} /> : <span className="tag">No request</span>}</summary>
            <div>
              <p className="mono" style={{ margin: "0 0 .5rem", color: "var(--muted)" }}>{net.origin.replace(/^https?:\/\//, "")}/{net.network}</p>
              <p style={{ margin: "0 0 .5rem" }}>{got} field{got === 1 ? "" : "s"} delivered.</p>
              {rec ? <button className="btn sm" onClick={() => onPickEvent(rec.ev.id)}>Inspect latest decision</button> : <p style={{ color: "var(--muted)", margin: 0 }}>No request recorded yet.</p>}
            </div>
          </details>
        );
      })}
    </div>
  );
}

function Inspector({ selected, event, events }: { selected: { kind: "node" | "event"; id: string } | null; event?: FlowEvent; events: readonly FlowEvent[] }) {
  const n = enforcement.nets;
  let body: JSX.Element;
  if (selected?.kind === "event" && event) {
    const receipt = event.receiptId ? enforcement.receipts.get(event.receiptId) : undefined;
    body = (
      <>
        <Stamp status={event.status} />
        <h2 style={{ fontSize: "1.1rem", margin: ".6rem 0" }}>{event.summary}</h2>
        <dl className="summary-grid">
          <dt>Recorded by</dt><dd>{SOURCE_LABEL[event.source]}</dd>
          {event.from && <><dt>From</dt><dd><code>{event.from.network}</code></dd></>}
          {event.to && <><dt>To</dt><dd><code>{event.to.network}</code><br /><span className="mono" style={{ color: "var(--muted)" }}>{event.to.origin}</span></dd></>}
          {event.operation && <><dt>Operation</dt><dd><code>{event.operation}</code></dd></>}
          {event.purpose && <><dt>Purpose label</dt><dd>{event.purpose}</dd></>}
          {event.fields && <><dt>Asked for</dt><dd>{event.fields.map((f) => <span key={f} className="chip" style={{ marginRight: 4 }}>{f}</span>)}</dd></>}
          {event.receiptId && <><dt>Delivered</dt><dd>{event.crossedBoundary ? <strong>Yes: {event.approvedFields?.length} field(s) reached the recipient</strong> : <strong>No: nothing crossed the boundary</strong>}</dd></>}
          {event.reasons && event.reasons.length > 0 && <><dt>Rule</dt><dd>{event.reasons.map((r) => <div key={r}><code>{r}</code> {REASONS[r as ReasonCode]}</div>)}</dd></>}
          {event.grantId && <><dt>Grant</dt><dd><code>{event.grantId}</code></dd></>}
          {event.execution && <><dt>Execution</dt><dd><code>{event.execution}</code></dd></>}
        </dl>
        {receipt && (
          <details>
            <summary style={{ cursor: "pointer", fontWeight: 700 }}>Consent receipt</summary>
            <pre className="mono" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontSize: ".72rem" }}>{JSON.stringify(receipt, null, 2)}</pre>
            <Link to="/receipts">All receipts</Link>
          </details>
        )}
      </>
    );
  } else if (selected?.kind === "node") {
    const map: Record<string, { title: string; net?: typeof n.scheduling; text: string }> = {
      you: { title: "You: personal information vault", text: "Synthetic profile stored in this browser only. Values leave the vault only through the policy-checked broker, and only to the destination a grant names." },
      coord: { title: "Coordinator", net: n.coordinator, text: "Your agent. It proposes requests as field ids. It never sees values." },
      scheduling: { title: "Clinic scheduling desk", net: n.scheduling, text: "Separately published network. Fictional. Books nothing real." },
      insurance: { title: "Care insurance desk", net: n.insurance, text: "Separately published network. Fictional. Verifies nothing real." },
      transport: { title: "Ride desk", net: n.transport, text: "Separately published network. Fictional. Arranges no real ride." },
      overreach: { title: "Ride desk (over-asking)", net: n.transportOverreach, text: "Controlled test fixture on the same origin as the ride desk. It exists to ask for more than it should." },
    };
    const m = map[selected.id]!;
    const inbox = m.net ? enforcement.inboxes.get(idKey(m.net)) : undefined;
    const received = inbox?.store.get() ?? [];
    const grants = m.net ? enforcement.engine.listGrants().filter((g) => idKey(g.destination) === idKey(m.net!)) : [];
    const related = events.filter((e) => e.to && m.net && idKey(e.to) === idKey(m.net));
    body = (
      <>
        <h2 style={{ fontSize: "1.1rem" }}>{m.title}</h2>
        <p>{m.text}</p>
        {m.net && <p className="mono" style={{ color: "var(--muted)" }}>{m.net.origin}/{m.net.network}</p>}
        {inbox && (
          <>
            <h3 style={{ fontSize: ".95rem" }}>Received so far</h3>
            {received.length === 0 ? <p>Nothing.</p> : (
              <ul style={{ paddingLeft: "1.1rem", margin: 0 }}>{received.flatMap((d) => Object.keys(d.fields)).map((f, i) => <li key={i}>{fieldLabel(f)}</li>)}</ul>
            )}
            <h3 style={{ fontSize: ".95rem", marginTop: ".8rem" }}>Grants for this destination</h3>
            {grants.length === 0 ? <p>None.</p> : grants.map((g) => <p key={g.id} style={{ margin: ".2rem 0" }}><code>{g.id}</code> · {enforcement.engine.grantStatus(g.id)} · {g.fields.length} field(s)</p>)}
            <p style={{ color: "var(--muted)", fontSize: ".85rem" }}>{related.length} recorded request(s).</p>
          </>
        )}
      </>
    );
  } else {
    body = <p style={{ color: "var(--muted)" }}>Select an agent, a connection label, or a timeline entry to see its policy decision and receipt.</p>;
  }
  return <aside className="paper inspector" aria-label="Inspector" aria-live="polite">{body}</aside>;
}

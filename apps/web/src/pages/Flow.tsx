import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { idKey } from "consentchain-sdk";
import { enforcement } from "../core/enforcement";
import { buildWalkthrough } from "../core/walkthrough";
import type { EventSource, EventStatus, FlowEvent } from "../core/flow";
import { FlowCanvas, type Selection } from "../components/flow/FlowCanvas";
import { Inspector } from "../components/flow/Inspector";
import { MobileFlow } from "../components/flow/MobileFlow";
import { RuntimeMount } from "../components/RuntimeMount";
import { Stamp } from "../components/Stamp";
import { IconCheck, IconPause, IconPlay } from "../components/Icons";
import { useEngineVersion, useObservable } from "../hooks";
import { fieldLabel } from "../lib/fields";

const SOURCE_LABEL: Record<EventSource, string> = {
  policy_engine: "Policy engine",
  agent_runtime: "Agent network (browser runtime)",
  scripted_fixture: "Scripted fixture, decided by the real policy engine",
  user_action: "Your action",
  runtime_trace: "Runtime trace",
};
const FILTERS: Array<[EventStatus | "all", string]> = [["all", "All"], ["requested", "Requested"], ["approved", "Allowed"], ["delivered", "Delivered"], ["denied", "Blocked"], ["awaiting", "Awaiting you"], ["expired", "Expired"], ["revoked", "Revoked"]];
const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const mountedAt = Date.now();

export function Flow() {
  const live = useObservable(enforcement.flow.store);
  useEngineVersion();
  const [filter, setFilter] = useState<EventStatus | "all">("all");
  const [paused, setPaused] = useState(false);
  const [selection, setSelection] = useState<Selection>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const [scenario, setScenario] = useState(false);
  const steps = useMemo(() => buildWalkthrough(), []);
  const [done, setDone] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState<number | null>(null);
  const [focus, setFocus] = useState(0);
  const timer = useRef<number | undefined>(undefined);

  const replaying = cursor !== null;
  const events = replaying ? live.slice(0, cursor) : live;
  const last = events.at(-1);
  const animateId = !paused && last && (replaying || last.at >= mountedAt) ? last.id : undefined;

  useEffect(() => {
    if (!replaying || paused) return;
    timer.current = window.setInterval(() => setCursor((c) => (c === null ? null : c + 1 > live.length ? null : c + 1)), 750);
    return () => window.clearInterval(timer.current);
  }, [replaying, paused, live.length]);

  const select = useCallback((s: Selection) => setSelection(s), []);
  const visible = useMemo(() => (filter === "all" ? events : events.filter((e) => e.status === filter)), [events, filter]);
  const nets = enforcement.nets;
  const peers = [nets.scheduling, nets.insurance, nets.transport, nets.transportOverreach];

  const run = async (i: number) => {
    setBusy(steps[i]!.id);
    try { await steps[i]!.run(); setDone((d) => new Set(d).add(steps[i]!.id)); } finally { setBusy(null); }
  };
  const reset = () => { enforcement.resetDemo(); setDone(new Set()); setSelection(null); setFocus(0); setCursor(null); setFocusKey(null); };
  const startReplay = () => { if (live.length) { setPaused(false); setCursor(0); } };
  const pickEvent = (e: FlowEvent) => { if (e.kind) setSelection({ kind: "node", id: "helper" }); else if (e.to) setSelection({ kind: "dest", key: idKey(e.to) }); };

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">Live information flow · fictional data</p>
          <h1>Watch each request cross the boundary</h1>
          <p>A connection exists only because a request was recorded. Allowed and delivered are separate states: a decision is not a transfer until the recipient confirms it.</p>
        </div>
      </div>

      <div className="toolbar" role="toolbar" aria-label="Flow controls">
        <button className="btn primary" aria-expanded={scenario} onClick={() => setScenario((s) => !s)}>{scenario ? "Hide scenario" : "Start scenario"}</button>
        <button className="btn" aria-pressed={paused} onClick={() => setPaused((p) => !p)}>{paused ? <IconPlay className="" /> : <IconPause className="" />}{paused ? "Resume presentation" : "Pause presentation"}</button>
        <button className="btn" onClick={startReplay} disabled={live.length === 0 || replaying}>Replay recorded events</button>
        {replaying && <button className="btn" onClick={() => setCursor(null)}>Back to live</button>}
        <label className="focus-pick">Focus on
          <select value={focusKey ?? ""} onChange={(e) => { const v = e.target.value || null; setFocusKey(v); if (v) setSelection({ kind: "dest", key: v }); }}>
            <option value="">All disclosures</option>
            {peers.map((p) => <option key={idKey(p)} value={idKey(p)}>{p.network}</option>)}
          </select>
        </label>
        <button className="btn quiet" onClick={reset}>Reset demo</button>
      </div>
      {replaying && <p className="notice" role="status">Replaying recorded events: {Math.min(cursor!, live.length)} of {live.length}. {paused ? "Paused." : ""}</p>}

      {scenario && (
        <section className="scenario" aria-labelledby="sc-h">
          <div className="row between"><h2 id="sc-h">Guided scenario</h2><span className="tag">Scripted fixture · real policy engine</span></div>
          <p className="muted">A script chooses what to ask so every outcome can be seen without an AI key. Each request still goes through the real engine and vault boundary. To watch agents decide for themselves, run the agent network below.</p>
          <ol className="stepper" aria-label="Scenario steps">
            {steps.map((s, i) => (
              <li key={s.id}><button aria-current={i === focus ? "step" : undefined} aria-label={`Step ${s.id}: ${s.title}${done.has(s.id) ? " (done)" : ""}`} onClick={() => setFocus(i)}>{s.id}{done.has(s.id) && <IconCheck className="" />}</button></li>
            ))}
          </ol>
          <div className="row between top">
            <div style={{ flex: "1 1 320px" }}>
              <strong>{steps[focus]!.id}. {steps[focus]!.title}</strong>
              <p className="muted" style={{ margin: ".2rem 0" }}>{steps[focus]!.detail}</p>
              <p className="muted" style={{ margin: 0 }}><em>Expected: {steps[focus]!.expect}</em></p>
            </div>
            <button className="btn primary" disabled={busy !== null} onClick={async () => { await run(focus); if (focus < steps.length - 1) setFocus(focus + 1); }}>{busy === steps[focus]!.id ? "Running…" : done.has(steps[focus]!.id) ? "Run again" : "Run this step"}</button>
          </div>
        </section>
      )}

      <div className="flow-layout">
        <div className="canvas-col">
          <FlowCanvas events={events} selection={selection} focusKey={focusKey} paused={paused} animateId={animateId} onSelect={select} />
          <div className="mobile-flow">
            <label className="mobile-filter">Show
              <select aria-label="Filter recorded requests by outcome" value={filter} onChange={(e) => setFilter(e.target.value as EventStatus | "all")}>
                {FILTERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            <MobileFlow events={events} filter={filter} />
          </div>
        </div>
        <aside className="inspector" aria-label="Inspector" aria-live="polite">
          <Inspector selection={selection} events={events} />
        </aside>
      </div>

      <section aria-labelledby="tl-h" className="tl-section">
        <div className="row between">
          <h2 id="tl-h">Event timeline</h2>
          <div className="filters" role="group" aria-label="Filter events">
            {FILTERS.map(([v, l]) => <button key={v} className="filter" aria-pressed={filter === v} onClick={() => setFilter(v)}>{l}</button>)}
          </div>
        </div>
        <p className="muted">The same events as the diagram, in text. Field names only, never values.</p>
        {visible.length === 0 ? <p className="notice" role="status">No events yet.</p> : (
          <ol className="timeline">
            {[...visible].reverse().map((e) => (
              <li key={e.id}>
                <Stamp status={e.status} />
                <button className="ev" onClick={() => pickEvent(e)} aria-label={`${e.summary}. ${e.to ? "Open details." : ""}`}>
                  <strong>{e.summary}</strong>
                  <span className="muted"><time dateTime={new Date(e.at).toISOString()}>{time(e.at)}</time> · {SOURCE_LABEL[e.source]}{e.fields && e.fields.length > 0 ? ` · ${e.fields.map(fieldLabel).join(", ")}` : ""}</span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>

      <details className="runtime-details">
        <summary>Run the real agent network in your browser</summary>
        <RuntimeMount />
      </details>
    </>
  );
}

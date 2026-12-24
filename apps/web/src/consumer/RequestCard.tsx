import { useId, useState } from "react";
import type { GrantMode } from "consentchain-sdk";
import { FIELD_CATALOG } from "@consentchain/demo-fixtures";
import type { PendingConsent } from "../core/enforcement";
import { preferences } from "../core/preferences";
import { useObservable } from "../hooks";
import { describeRequest, durationWords, friendly } from "../lib/plain";
import { fieldLabel } from "../lib/fields";

const def = (id: string) => FIELD_CATALOG.find((f) => f.id === id);

/** One waiting request, written for a person. Field-level approval, purpose, destination identity, duration and delegation are all visible without any schema. */
export function RequestCard({ item }: { item: PendingConsent }) {
  const prefs = useObservable(preferences);
  const uid = useId();
  const req = item.request;
  const [picked, setPicked] = useState<Set<string>>(() => new Set(req.fields.filter((f) => def(f) && def(f)!.sensitivity !== "credential")));
  const [mode, setMode] = useState<GrantMode>(item.defaultMode ?? prefs.defaultMode);
  const [minutes, setMinutes] = useState(prefs.defaultMinutes);
  const [delegable, setDelegable] = useState(item.defaultDelegable ?? prefs.defaultDelegable);
  const toggle = (f: string) => setPicked((s) => { const n = new Set(s); n.has(f) ? n.delete(f) : n.add(f); return n; });

  if (item.kind === "confirm") {
    return (
      <article className="rcard" aria-labelledby={`${uid}-t`}>
        <p className="eyebrow">Confirm before sending</p>
        <h2 id={`${uid}-t`}>Send {req.fields.length} field{req.fields.length === 1 ? "" : "s"} to {friendly(req.destination.network)}?</h2>
        <p>{describeRequest(req.principal.network, req.fields, req.purpose)} An earlier permission covers this, but sending cannot be undone.</p>
        <ul className="chips-row">{req.fields.map((f) => <li key={f}><span className="chip chip-plain">{fieldLabel(f)}</span></li>)}</ul>
        <p className="muted small">Going to <strong>{friendly(req.destination.network)}</strong> <span className="mono">{req.destination.origin}</span></p>
        <div className="row"><button className="btn primary" onClick={() => item.answer({ approve: true, fields: req.fields, mode: "one_time" })}>Send now</button><button className="btn" onClick={() => item.answer({ approve: false })}>Don't send</button></div>
      </article>
    );
  }
  const n = picked.size;
  return (
    <article className="rcard" aria-labelledby={`${uid}-t`}>
      <p className="eyebrow">New request</p>
      <h2 id={`${uid}-t`}>{describeRequest(req.principal.network, req.fields, req.purpose)}</h2>
      <dl className="who">
        <div><dt>Who is asking</dt><dd>{friendly(req.principal.network)} <span className="mono muted">{req.principal.network}</span></dd></div>
        <div><dt>Where it would go</dt><dd>{friendly(req.destination.network)} <span className="mono muted">{req.destination.origin}</span></dd></div>
        <div><dt>Why</dt><dd>{req.purpose}</dd></div>
      </dl>
      <fieldset>
        <legend>Choose what to share</legend>
        <ul className="pick">
          {req.fields.map((f) => {
            const d = def(f); const cred = d?.sensitivity === "credential";
            return (
              <li key={f}>
                <input id={`${uid}-${f}`} type="checkbox" checked={picked.has(f)} disabled={!d || cred} onChange={() => toggle(f)} />
                <label htmlFor={`${uid}-${f}`}>
                  {d?.label ?? "Unknown field"}
                  {cred && <span className="tag credential">Never shared</span>}
                  {!cred && d?.sensitivity === "sensitive" && <span className="tag sensitive">Sensitive</span>}
                  {!d && <span className="tag credential">Not in your wallet</span>}
                </label>
              </li>
            );
          })}
        </ul>
      </fieldset>
      <fieldset>
        <legend>For how long</legend>
        <div className="seg" role="radiogroup">
          {([["one_time", "Just once"], ["session", "This session"], ["time_limited", "For a while"]] as const).map(([v, l]) => (
            <label key={v} className={mode === v ? "on" : ""}><input type="radio" name={`${uid}-m`} checked={mode === v} onChange={() => setMode(v)} />{l}</label>
          ))}
        </div>
        {mode === "time_limited" && <label className="inline">Minutes <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>{[5, 15, 60, 240].map((m) => <option key={m}>{m}</option>)}</select></label>}
        <p className="muted small">The permission is {durationWords(mode, minutes)}.</p>
      </fieldset>
      <label className="deleg-opt"><input type="checkbox" checked={delegable} onChange={(e) => setDelegable(e.target.checked)} /><span>Let this agent pass part of this to a helper. A helper can only ever get less than you approve here.</span></label>
      <div className="row">
        <button className="btn primary" disabled={n === 0} onClick={() => item.answer({ approve: true, fields: [...picked], mode, minutes, delegable })}>Share {n === req.fields.length ? "all" : n} selected</button>
        <button className="btn" onClick={() => item.answer({ approve: false })}>Don't share</button>
      </div>
    </article>
  );
}

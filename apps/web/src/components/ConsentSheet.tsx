import { useEffect, useId, useRef, useState } from "react";
import type { GrantMode } from "consentchain-sdk";
import { FIELD_CATALOG } from "@consentchain/demo-fixtures";
import { enforcement, type PendingConsent } from "../core/enforcement";
import { useObservable } from "../hooks";

const label = (id: string) => FIELD_CATALOG.find((f) => f.id === id);

/** Hosts the consent review for whichever request is waiting. Always mounted so a request can appear on any page. */
export function ConsentHost() {
  const pending = useObservable(enforcement.pending);
  const first = pending[0];
  if (!first) return null;
  return first.kind === "confirm" ? <ConfirmDisclosure key={first.id} item={first} queued={pending.length - 1} /> : <ConsentReview key={first.id} item={first} queued={pending.length - 1} />;
}

export function ConsentReview({ item, queued }: { item: PendingConsent; queued: number }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const req = item.request;
  const [picked, setPicked] = useState<Set<string>>(() => new Set(req.fields.filter((f) => label(f)?.sensitivity !== "credential" && label(f))));
  const [mode, setMode] = useState<GrantMode>(item.defaultMode ?? "one_time");
  const [minutes, setMinutes] = useState(15);
  const [delegable, setDelegable] = useState(item.defaultDelegable ?? false);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => { if (d?.open) d.close(); };
  }, []);

  const toggle = (f: string) => setPicked((s) => { const n = new Set(s); if (n.has(f)) n.delete(f); else n.add(f); return n; });
  const approve = () => item.answer({ approve: true, fields: [...picked], mode, minutes, delegable });
  const reject = () => item.answer({ approve: false });
  const unknown = req.fields.filter((f) => !label(f));
  const duration = mode === "one_time" ? "One time: the grant is used up by a single request." : mode === "session" ? "This session: ends when you end the session or reload the demo." : `For ${minutes} minutes from approval.`;

  return (
    <dialog ref={ref} className="sheet" aria-labelledby={titleId} onCancel={(e) => { e.preventDefault(); reject(); }}>
      <div className="sheet-body">
        <p className="fiction-tag" style={{ marginBottom: ".75rem" }}>Consent review{queued > 0 ? ` · ${queued} more waiting` : ""}</p>
        <h2 id={titleId} style={{ fontSize: "1.35rem" }}>Share fields with {req.destination.network}?</h2>
        <dl className="summary-grid">
          <dt>Asking agent</dt><dd><code>{req.principal.network}</code> at <code>{req.principal.origin}</code></dd>
          <dt>Destination</dt><dd><code>{req.destination.network}</code> at <code>{req.destination.origin}</code></dd>
          <dt>Operation</dt><dd><code>{req.operation}</code></dd>
          <dt>Purpose label</dt><dd>{req.purpose}</dd>
          <dt>Delegation</dt><dd>{delegable ? "Allowed, up to 2 hops. A helper can only receive less than this, never more." : "None. This grant cannot be passed on to another agent."}</dd>
        </dl>
        <fieldset style={{ border: 0, padding: 0, margin: "0 0 1rem" }}>
          <legend style={{ fontWeight: 700, marginBottom: ".4rem" }}>Fields requested. Untick any you do not want to share.</legend>
          <ul className="consent-list">
            {req.fields.map((f) => {
              const def = label(f);
              const cred = def?.sensitivity === "credential";
              const id = `cf-${f}`;
              return (
                <li key={f}>
                  <input id={id} type="checkbox" checked={picked.has(f)} disabled={!def || cred} onChange={() => toggle(f)} />
                  <label htmlFor={id} style={{ flex: 1, fontWeight: 500 }}>
                    {def?.label ?? "Unknown field"} <span className="mono" style={{ color: "var(--muted)" }}>{f}</span>
                    {cred && <span className="tag credential" style={{ marginLeft: ".4rem" }}>Credential: never shared</span>}
                    {!cred && def?.sensitivity === "sensitive" && <span className="tag sensitive" style={{ marginLeft: ".4rem" }}>Sensitive</span>}
                    {!def && <span className="tag credential" style={{ marginLeft: ".4rem" }}>Not in your passport</span>}
                  </label>
                </li>
              );
            })}
          </ul>
          {unknown.length > 0 && <p className="notice warn" role="status" style={{ marginTop: ".5rem" }}>Some requested fields do not exist in your passport and cannot be granted.</p>}
        </fieldset>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ fontWeight: 700, marginBottom: ".4rem" }}>How long?</legend>
          <div className="row" role="radiogroup">
            {([["one_time", "One time"], ["session", "This session"], ["time_limited", "Time limited"]] as const).map(([v, l]) => (
              <label key={v} className="btn sm" style={{ cursor: "pointer", borderColor: mode === v ? "var(--accent)" : undefined, fontWeight: mode === v ? 700 : 500 }}>
                <input type="radio" name="mode" value={v} checked={mode === v} onChange={() => setMode(v)} style={{ width: 16, height: 16, minHeight: 0 }} /> {l}
              </label>
            ))}
            {mode === "time_limited" && (
              <label>Minutes <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} style={{ width: "auto" }}>{[1, 5, 15, 60].map((m) => <option key={m}>{m}</option>)}</select></label>
            )}
          </div>
          <p style={{ color: "var(--muted)", fontSize: ".88rem", margin: ".6rem 0 0" }}>{duration}</p>
        </fieldset>
        <label className="deleg-opt"><input type="checkbox" checked={delegable} onChange={(e) => setDelegable(e.target.checked)} /> <span>Let this agent delegate part of it to a helper agent</span></label>
        <hr className="perf" />
        <p style={{ fontSize: ".85rem", color: "var(--muted)", margin: 0 }}>
          Approving releases only the ticked fields, only to this destination network, only for this operation and purpose. If this agent asks for anything else later, you will be asked again. Once delivered, ConsentChain cannot make the recipient forget a value.
        </p>
      </div>
      <div className="sheet-foot">
        <button className="btn danger" onClick={reject}>Reject</button>
        <button className="btn primary" disabled={picked.size === 0} onClick={approve}>{picked.size === req.fields.length ? "Approve all requested" : `Approve ${picked.size} narrowed field${picked.size === 1 ? "" : "s"}`}</button>
      </div>
    </dialog>
  );
}

/** Per-disclosure confirmation required by the reference runtime for irreversible actions. Shows destination, operation and exact fields. */
export function ConfirmDisclosure({ item, queued }: { item: PendingConsent; queued: number }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const req = item.request;
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); return () => { if (d?.open) d.close(); }; }, []);
  return (
    <dialog ref={ref} className="sheet" aria-labelledby={titleId} onCancel={(e) => { e.preventDefault(); item.answer({ approve: false }); }}>
      <div className="sheet-body">
        <p className="fiction-tag" style={{ marginBottom: ".75rem" }}>Confirm disclosure{queued > 0 ? ` · ${queued} more waiting` : ""}</p>
        <h2 id={titleId} style={{ fontSize: "1.35rem" }}>Send these fields to {req.destination.network}?</h2>
        <p className="muted">An existing grant covers this request. Disclosure cannot be undone once the recipient has the values.</p>
        <dl className="summary-grid">
          <dt>Destination</dt><dd><code>{req.destination.network}</code> at <code>{req.destination.origin}</code></dd>
          <dt>Operation</dt><dd><code>{req.operation}</code></dd>
          <dt>Purpose label</dt><dd>{req.purpose}</dd>
          <dt>Grant</dt><dd className="mono">{item.grantId}</dd>
        </dl>
        <ul className="consent-list">{req.fields.map((f) => <li key={f}><span style={{ flex: 1 }}>{label(f)?.label ?? f} <span className="mono muted">{f}</span></span></li>)}</ul>
      </div>
      <div className="sheet-foot">
        <button className="btn danger" onClick={() => item.answer({ approve: false })}>Don't send</button>
        <button className="btn primary" onClick={() => item.answer({ approve: true, fields: req.fields, mode: "one_time" })}>Approve and send</button>
      </div>
    </dialog>
  );
}

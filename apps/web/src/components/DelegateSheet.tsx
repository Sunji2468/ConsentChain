import { useEffect, useId, useRef, useState } from "react";
import { idKey, type Grant, type NetworkIdentity } from "consentchain-sdk";
import { FIELD_CATALOG } from "@consentchain/demo-fixtures";
import { enforcement } from "../core/enforcement";
import { explain } from "../lib/explain";

/** Create a child grant through the SDK. Every limit is enforced by `ConsentEngine.delegate`; this form only collects input. */
export function DelegateSheet({ parent, onClose }: { parent: Grant; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const tid = useId();
  const n = enforcement.nets;
  const targets: Array<[string, NetworkIdentity]> = [["Scheduling helper", n.helper], ["Ride desk", n.transport], ["Care insurance desk", n.insurance]];
  const [delegate, setDelegate] = useState(idKey(n.helper));
  const [dest, setDest] = useState("same");
  const [fields, setFields] = useState<Set<string>>(new Set(parent.fields.slice(0, 1)));
  const [expiry, setExpiry] = useState<"same" | "shorter" | "longer">("same");
  const [further, setFurther] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; reasons: string[]; id?: string } | null>(null);

  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); return () => { if (d?.open) d.close(); }; }, []);
  const submit = async () => {
    const target = targets.find(([, t]) => idKey(t) === delegate)![1];
    const destination = dest === "same" ? undefined : targets.find(([, t]) => idKey(t) === dest)![1];
    const now = Date.now();
    const expiresAt = expiry === "same" ? undefined : expiry === "shorter" ? now + 5 * 60_000 : (parent.expiresAt ?? now) + 3_600_000;
    const r = await enforcement.delegate(parent.id, { delegatedBy: parent.principal, delegate: target, destination, fields: [...fields], expiresAt, delegation: further ? { allowed: true, maxDepth: 1 } : { allowed: false } });
    setResult(r.ok ? { ok: true, reasons: [], id: r.value.id } : { ok: false, reasons: r.reasons });
  };
  const toggle = (f: string) => setFields((s) => { const x = new Set(s); if (x.has(f)) x.delete(f); else x.add(f); return x; });

  return (
    <dialog ref={ref} className="sheet" aria-labelledby={tid} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div className="sheet-body">
        <p className="eyebrow">Delegate part of a grant</p>
        <h2 id={tid} style={{ fontSize: "1.25rem" }}>From {parent.destination.network}</h2>
        <p className="muted">The new grant is checked by the SDK. It can narrow the parent but never widen it. Try going past the limits to see what happens.</p>
        <div className="form-grid">
          <label>Give it to<select value={delegate} onChange={(e) => setDelegate(e.target.value)}>{targets.map(([l, t]) => <option key={idKey(t)} value={idKey(t)}>{l}</option>)}</select></label>
          <label>Destination<select value={dest} onChange={(e) => setDest(e.target.value)}><option value="same">Same as parent ({parent.destination.network})</option>{targets.map(([l, t]) => <option key={idKey(t)} value={idKey(t)}>{l} (outside parent scope)</option>)}</select></label>
          <label>Expiry<select value={expiry} onChange={(e) => setExpiry(e.target.value as typeof expiry)}><option value="same">Same as parent</option><option value="shorter">Shorter: 5 minutes</option><option value="longer">Longer than parent (should be refused)</option></select></label>
          <label className="check"><input type="checkbox" checked={further} onChange={(e) => setFurther(e.target.checked)} /> Allow it to delegate further</label>
        </div>
        <fieldset className="plain-fieldset">
          <legend>Fields to pass down</legend>
          <ul className="consent-list">
            {FIELD_CATALOG.map((f) => (
              <li key={f.id}>
                <input id={`df-${f.id}`} type="checkbox" checked={fields.has(f.id)} onChange={() => toggle(f.id)} />
                <label htmlFor={`df-${f.id}`} style={{ flex: 1, fontWeight: 500 }}>{f.label} <span className="mono muted">{f.id}</span>
                  {!parent.fields.includes(f.id) && <span className="tag" style={{ marginLeft: ".4rem" }}>not in parent</span>}
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
        {result && (
          <div className={`notice ${result.ok ? "" : "warn"}`} role="status" aria-live="polite" style={{ marginTop: "1rem" }}>
            {result.ok ? <p style={{ margin: 0 }}><strong>Delegated.</strong> Child grant <code>{result.id}</code> exists and appears in the grant tree, the live flow and your receipts.</p> : (
              <>
                <p style={{ marginTop: 0 }}><strong>Refused. Nothing was created.</strong></p>
                <ul className="rules">{result.reasons.map((r) => { const x = explain(r); return <li key={r}><code>{r}</code><span>{x.rule} {x.help}</span></li>; })}</ul>
              </>
            )}
          </div>
        )}
      </div>
      <div className="sheet-foot"><button className="btn" onClick={onClose}>Close</button><button className="btn primary" disabled={fields.size === 0} onClick={submit}>Create delegated grant</button></div>
    </dialog>
  );
}

import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { SYNTHETIC_NOTICE } from "@consentchain/demo-fixtures";
import { enforcement } from "../core/enforcement";
import { useEngineVersion, useObservable } from "../hooks";
import { IconLock } from "../components/Icons";

const SENS_NOTE = {
  ordinary: "Ordinary: can be shared field by field with a grant.",
  sensitive: "Sensitive: masked by default and never bundled with ordinary fields unless you tick it.",
  credential: "Credential: never exposed to agents through general context. Not editable here.",
} as const;

export function Passport() {
  const values = useObservable(enforcement.vault.store);
  useEngineVersion();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [confirmClear, setConfirmClear] = useState(false);
  const cats = useMemo(() => {
    const m = new Map<string, typeof enforcement.vault.catalog>();
    for (const f of enforcement.vault.catalog) m.set(f.category, [...(m.get(f.category) ?? []), f]);
    return [...m.entries()];
  }, []);
  const grants = enforcement.engine.listGrants().filter((g) => enforcement.engine.grantStatus(g.id) === "active");
  const holders = (field: string) => grants.filter((g) => g.fields.includes(field)).map((g) => g.destination.network);

  const save = (id: string) => { enforcement.vault.edit(id, draft); setEditing(null); };

  return (
    <>
      <div className="page-head">
        <div>
          <p className="fiction-tag">Fictional profile · stays in this browser</p>
          <h1>My Privacy Passport</h1>
          <p>Every field an agent could ask for, one by one. Nothing here is shared until you grant it, field by field, to a named destination.</p>
        </div>
        <div className="row">
          <button className="btn sm" onClick={() => { enforcement.vault.reset(); }}>Restore synthetic profile</button>
          <button className="btn sm danger" onClick={() => setConfirmClear(true)}>Clear my data</button>
        </div>
      </div>

      <p className="notice warn" role="note"><strong>Use made-up values only.</strong> Do not type real passwords, Social Security numbers, payment-card numbers or healthcare records. {SYNTHETIC_NOTICE} Values are kept in this browser's local storage and are not uploaded by this page. The AI provider you configure never receives them: agents only name fields.</p>

      {confirmClear && (
        <div className="notice" role="alertdialog" aria-labelledby="clr" style={{ margin: "1rem 0" }}>
          <p id="clr" style={{ margin: 0 }}><strong>Clear all stored profile values?</strong> This removes the values from this browser. Existing grants stay, but have nothing to release.</p>
          <div className="row" style={{ marginTop: ".6rem" }}>
            <button className="btn sm danger" onClick={() => { enforcement.vault.clearAll(); setConfirmClear(false); }}>Yes, clear</button>
            <button className="btn sm" onClick={() => setConfirmClear(false)}>Cancel</button>
          </div>
        </div>
      )}

      <div className="passport-cover" style={{ marginTop: "1rem" }}>
        <header>
          <h2>Privacy passport · synthetic holder</h2>
          <span className="mono" style={{ color: "var(--lavender)" }}>{Object.keys(values).length} fields stored</span>
        </header>
        {cats.map(([cat, fields]) => (
          <section key={cat} className="passport-section" aria-labelledby={`cat-${cat}`}>
            <div className="cat-head"><h3 id={`cat-${cat}`} style={{ margin: 0 }}>{cat}</h3></div>
            <ul style={{ listStyle: "none", margin: ".6rem 0 0", padding: 0, display: "grid", gap: ".6rem" }}>
              {fields.map((f) => {
                const v = values[f.id];
                const cred = f.sensitivity === "credential";
                const masked = cred || (f.sensitivity === "sensitive" && !revealed.has(f.id));
                const held = holders(f.id);
                return (
                  <li key={f.id} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: ".4rem 1rem", paddingBottom: ".6rem", borderBottom: "1px dotted var(--line)" }}>
                    <div>
                      <div className="row tight">
                        <strong>{f.label}</strong>
                        <span className={`tag ${f.sensitivity}`}>{f.sensitivity}</span>
                        {cred && <IconLock className="" />}
                      </div>
                      <div className="mono" style={{ color: "var(--muted)" }}>{f.id}</div>
                      {editing === f.id ? (
                        <div className="row" style={{ marginTop: ".4rem" }}>
                          <label className="sr-only" htmlFor={`edit-${f.id}`}>New value for {f.label}</label>
                          <input id={`edit-${f.id}`} type="text" value={draft} onChange={(e) => setDraft(e.target.value)} style={{ maxWidth: 320 }} autoFocus />
                          <button className="btn sm primary" onClick={() => save(f.id)}>Save</button>
                          <button className="btn sm" onClick={() => setEditing(null)}>Cancel</button>
                        </div>
                      ) : (
                        <div style={{ marginTop: ".25rem" }}>{v === undefined ? <em style={{ color: "var(--muted)" }}>No value stored</em> : masked ? <span aria-label="Hidden value">{"•".repeat(10)}</span> : v}</div>
                      )}
                      <div style={{ fontSize: ".8rem", color: "var(--muted)", marginTop: ".2rem" }}>
                        {SENS_NOTE[f.sensitivity]}{" "}
                        {held.length > 0 ? <strong>Currently granted to: {[...new Set(held)].join(", ")}.</strong> : "Not granted to anyone."}
                      </div>
                    </div>
                    <div className="row tight" style={{ alignSelf: "start", justifyContent: "flex-end" }}>
                      {!cred && f.sensitivity === "sensitive" && v !== undefined && (
                        <button className="btn sm quiet" aria-pressed={revealed.has(f.id)} onClick={() => setRevealed((s) => { const n = new Set(s); if (n.has(f.id)) n.delete(f.id); else n.add(f.id); return n; })}>{revealed.has(f.id) ? "Hide" : "Reveal"}</button>
                      )}
                      {!cred && <button className="btn sm" onClick={() => { setEditing(f.id); setDraft(v ?? ""); }}>Edit</button>}
                      {!cred && v !== undefined && <button className="btn sm quiet" onClick={() => enforcement.vault.remove(f.id)} aria-label={`Remove ${f.label}`}>Remove</button>}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        <footer className="passport-section">
          <p className="mrz" aria-hidden="true">P&lt;CONSENT&lt;&lt;SYNTHETIC&lt;&lt;HOLDER&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;<br />LOCAL&lt;ONLY&lt;{String(Object.keys(values).length).padStart(2, "0")}&lt;FIELDS&lt;NO&lt;REAL&lt;DATA&lt;&lt;&lt;&lt;&lt;&lt;&lt;</p>
          <p style={{ margin: 0, fontSize: ".88rem" }}>Review who holds access in <Link to="/grants">Grants &amp; revocation</Link>, or see what left your vault in <Link to="/receipts">Receipts</Link>.</p>
        </footer>
      </div>
    </>
  );
}

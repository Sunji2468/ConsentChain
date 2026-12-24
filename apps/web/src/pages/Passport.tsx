import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { idKey } from "consentchain-sdk";
import { enforcement } from "../core/enforcement";
import { useEngineVersion, useObservable } from "../hooks";
import { lockNow } from "../core/boot";

type Share = { kind: "never" | "permission" | "delivered" | "revoked"; text: string };

/** Sharing state per field, derived from live grants and the recipient inboxes (what actually arrived). */
function sharing(field: string): Share {
  const e = enforcement.engine;
  const grants = e.listGrants().filter((g) => g.fields.includes(field));
  const live = grants.filter((g) => e.grantStatus(g.id) === "active");
  const deliveredTo = [...new Set(enforcement.flow.store.get().filter((e) => e.status === "delivered" && e.approvedFields?.includes(field) && e.to).map((e) => e.to!.network))];
  if (live.length) return { kind: deliveredTo.length ? "delivered" : "permission", text: `${deliveredTo.length ? "Delivered to" : "Permission for"} ${[...new Set(deliveredTo.length ? deliveredTo : live.map((g) => g.destination.network))].join(", ")}` };
  if (deliveredTo.length) return { kind: "revoked", text: `Delivered earlier to ${deliveredTo.join(", ")}. Permission ended.` };
  if (grants.length) return { kind: "revoked", text: "Permission ended. Never delivered." };
  return { kind: "never", text: "Never shared" };
}

const DOT: Record<Share["kind"], string> = { never: "dot-never", permission: "dot-perm", delivered: "dot-deliv", revoked: "dot-rev" };

export function Passport() {
  const values = useObservable(enforcement.vault.store);
  useEngineVersion();
  const priv = enforcement.vault.mode === "private";
  const [open, setOpen] = useState<Set<string>>(new Set(["Identity"]));
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [confirmClear, setConfirmClear] = useState(false);
  const cats = useMemo(() => {
    const m = new Map<string, typeof enforcement.vault.catalog>();
    for (const f of enforcement.vault.catalog) m.set(f.category, [...(m.get(f.category) ?? []), f]);
    return [...m.entries()];
  }, []);
  const all = enforcement.vault.catalog;
  const shares = Object.fromEntries(all.map((f) => [f.id, sharing(f.id)]));
  const counts = {
    stored: all.filter((f) => f.sensitivity !== "credential" && values[f.id] !== undefined).length,
    permitted: all.filter((f) => shares[f.id]!.kind === "permission" || shares[f.id]!.kind === "delivered").length,
    never: all.filter((f) => shares[f.id]!.kind === "never" && f.sensitivity !== "credential").length,
  };
  const toggleOpen = (c: string) => setOpen((s) => { const n = new Set(s); if (n.has(c)) n.delete(c); else n.add(c); return n; });

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">{priv ? "Private vault · encrypted in this browser while locked" : "Fictional holder · values stay in this browser"}</p>
          <h1>My Privacy Passport</h1>
        </div>
        <div className="row">
          {priv ? <button className="btn sm" onClick={lockNow}>Lock now</button> : <button className="btn sm" onClick={() => enforcement.vault.reset()}>Restore sample profile</button>}
          <button className="btn sm" onClick={() => setConfirmClear(true)}>Clear my data</button>
        </div>
      </div>

      <section className="wallet" aria-label="Passport summary">
        <div className="wallet-id">
          <span className="wallet-eyebrow">{priv ? "Private vault" : "Synthetic holder"}</span>
          <strong>{priv ? "Your information" : "Avery Quinn"}</strong>
          <span className="wallet-mrz" aria-hidden="true">{priv ? "CONSENT<<PRIVATE<<ENCRYPTED<<AT<<REST" : "CONSENT<<DEMO<<0001<<FICTIONAL"}</span>
        </div>
        <dl className="wallet-stats">
          <div><dt>Fields stored</dt><dd>{counts.stored}</dd></div>
          <div><dt>With active permission</dt><dd>{counts.permitted}</dd></div>
          <div><dt>Never shared</dt><dd>{counts.never}</dd></div>
        </dl>
      </section>
      <p className="note-line">{priv ? "Agents see field names, never values. Do not store passwords or payment-card numbers here: those fields are not supported." : "Use made-up values only: never real passwords, SSNs, payment cards or health records. Agents see field names, never values."}</p>

      {confirmClear && (
        <div className="notice" role="alertdialog" aria-labelledby="clr">
          <p id="clr" style={{ margin: 0 }}><strong>Clear all stored profile values from this browser?</strong> Grants stay but will have nothing to release.</p>
          <div className="row" style={{ marginTop: ".6rem" }}>
            <button className="btn sm danger" onClick={() => { enforcement.vault.clearAll(); setConfirmClear(false); }}>Clear data</button>
            <button className="btn sm" onClick={() => setConfirmClear(false)}>Cancel</button>
          </div>
        </div>
      )}

      <div className="wallet-sections">
        {cats.map(([cat, fields]) => {
          const isOpen = open.has(cat);
          const active = fields.filter((f) => ["permission", "delivered"].includes(shares[f.id]!.kind)).length;
          const cred = fields.every((f) => f.sensitivity === "credential");
          return (
            <section key={cat} className="wsec">
              <h2>
                <button aria-expanded={isOpen} aria-controls={`sec-${cat}`} onClick={() => toggleOpen(cat)} className="wsec-btn">
                  <span>{cat}</span>
                  <span className="wsec-meta">{cred ? "Never exposed to agents" : `${fields.length} field${fields.length === 1 ? "" : "s"}${active ? ` · ${active} shared` : ""}`}</span>
                  <span className="chev" aria-hidden="true" />
                </button>
              </h2>
              {isOpen && (
                <ul id={`sec-${cat}`} className="wlist">
                  {fields.map((f) => {
                    const v = values[f.id];
                    const isCred = f.sensitivity === "credential";
                    const masked = isCred || (f.sensitivity === "sensitive" && !revealed.has(f.id));
                    const sh = shares[f.id]!;
                    return (
                      <li key={f.id} className="wrow">
                        <div className="wrow-main">
                          <div className="wrow-top"><span className="wrow-label">{f.label}</span>{f.sensitivity !== "ordinary" && <span className={`tag ${f.sensitivity}`}>{f.sensitivity}</span>}</div>
                          {editing === f.id ? (
                            <div className="row" style={{ marginTop: ".4rem" }}>
                              <label className="sr-only" htmlFor={`edit-${f.id}`}>New value for {f.label}</label>
                              <input id={`edit-${f.id}`} type="text" autoComplete="off" value={draft} onChange={(e) => setDraft(e.target.value)} style={{ maxWidth: 320 }} />
                              <button className="btn sm primary" onClick={() => { enforcement.vault.edit(f.id, draft); setEditing(null); setDraft(""); }}>Save</button>
                              <button className="btn sm" onClick={() => { setEditing(null); setDraft(""); }}>Cancel</button>
                            </div>
                          ) : (
                            <div className="wrow-val">{v === undefined ? <em className="muted">No value stored</em> : masked ? <span aria-label="Concealed value">••••••••</span> : v}</div>
                          )}
                          <div className="wrow-share"><i className={`dot ${DOT[sh.kind]}`} aria-hidden="true" />{isCred ? "Credential: never shared through ConsentChain" : sh.text}</div>
                        </div>
                        {!isCred && editing !== f.id && (
                          <details className="wrow-menu">
                            <summary aria-label={`Manage ${f.label}`}>Manage</summary>
                            <div className="row tight">
                              {f.sensitivity === "sensitive" && v !== undefined && <button className="btn sm quiet" aria-pressed={revealed.has(f.id)} onClick={() => setRevealed((s) => { const n = new Set(s); if (n.has(f.id)) n.delete(f.id); else n.add(f.id); return n; })}>{revealed.has(f.id) ? "Conceal" : "Reveal"}</button>}
                              <button className="btn sm" onClick={() => { setEditing(f.id); setDraft(masked ? "" : v ?? ""); }}>Edit</button>
                              {v !== undefined && <button className="btn sm quiet" onClick={() => enforcement.vault.remove(f.id)}>Remove</button>}
                            </div>
                          </details>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>
      <p className="note-line">Review who holds access in <Link to="/grants">Grants</Link>. See what was delivered in <Link to="/receipts">Receipts</Link>.</p>
    </>
  );
}

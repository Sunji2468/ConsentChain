import { useEffect, useState, type ReactNode } from "react";
import { PRIVATE_MODE_AVAILABLE, bootDemo, bootPrivate, getMode, privateVaultExists, switchMode, type BootResult } from "../core/boot";
import { Logo } from "./Icons";

/** Waits for stored state before rendering the app, and gates private mode behind an unlock screen. */
export function Boot({ children }: { children: ReactNode }) {
  const mode = getMode();
  const [state, setState] = useState<"loading" | "ready" | "unlock" | "create" | "error">("loading");
  const [err, setErr] = useState("");
  useEffect(() => {
    (async () => {
      if (mode === "private") { setState((await privateVaultExists()) ? "unlock" : "create"); return; }
      const r = await bootDemo();
      if (r.ok) setState("ready"); else { setErr(r.message); setState("error"); }
    })();
  }, [mode]);
  if (state === "ready") return <>{children}</>;
  return (
    <main className="boot" id="main">
      <div className="boot-card">
        <p className="brand"><Logo />ConsentChain</p>
        {state === "loading" && <p role="status">Loading your saved permissions…</p>}
        {state === "error" && <DemoError message={err} />}
        {(state === "unlock" || state === "create") && <Unlock create={state === "create"} onDone={() => setState("ready")} />}
      </div>
    </main>
  );
}

function DemoError({ message }: { message: string }) {
  return (
    <>
      <h1 style={{ fontSize: "1.3rem" }}>Saved demo data could not be read</h1>
      <p className="notice warn" role="alert">{message} Nothing will be disclosed until this is resolved.</p>
      <p>This is the fictional demo storage. You can reset it safely.</p>
      <button className="btn primary" onClick={async () => { try { indexedDB.deleteDatabase("consentchain-demo-v1"); } catch { /* ignore */ } location.reload(); }}>Reset saved demo data</button>
    </>
  );
}

function Unlock({ create, onDone }: { create: boolean; onDone: () => void }) {
  const [pw, setPw] = useState(""); const [pw2, setPw2] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [ack, setAck] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr("");
    if (create) { if (pw.length < 12) return setErr("Use at least 12 characters. A longer phrase is better."); if (pw !== pw2) return setErr("The two passphrases differ."); if (!ack) return setErr("Please confirm you understand there is no recovery."); }
    setBusy(true);
    const r: BootResult = await bootPrivate(pw, create); setBusy(false); setPw(""); setPw2("");
    if (r.ok) onDone(); else setErr(r.reason === "locked" ? "That passphrase does not open this vault." : r.message);
  };
  return (
    <form onSubmit={submit} aria-labelledby="unlock-h">
      <h1 id="unlock-h" style={{ fontSize: "1.3rem" }}>{create ? "Create your private vault" : "Unlock your private vault"}</h1>
      <p className="muted">Private mode keeps your values and permissions encrypted in this browser. Nothing is sent anywhere by this app. {create && "There is no password reset and no recovery: if you forget the passphrase, the data is gone."}</p>
      <label htmlFor="pw">Passphrase</label>
      <input id="pw" type="password" autoComplete={create ? "new-password" : "current-password"} value={pw} onChange={(e) => setPw(e.target.value)} required />
      {create && (<>
        <label htmlFor="pw2" style={{ marginTop: ".6rem", display: "block" }}>Repeat passphrase</label>
        <input id="pw2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} required />
        <label className="deleg-opt"><input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} /> <span>I understand a forgotten passphrase cannot be recovered.</span></label>
      </>)}
      {err && <p className="notice warn" role="alert" style={{ marginTop: ".75rem" }}>{err}</p>}
      <div className="row" style={{ marginTop: "1rem" }}>
        <button className="btn primary" type="submit" disabled={busy}>{busy ? "Working…" : create ? "Create vault" : "Unlock"}</button>
        {PRIVATE_MODE_AVAILABLE && <button type="button" className="btn quiet" onClick={() => switchMode("demo")}>Use fictional demo mode instead</button>}
      </div>
      <p className="note-line">Encryption protects stored data while locked. It does not protect against malicious script running inside this app while it is unlocked.</p>
    </form>
  );
}

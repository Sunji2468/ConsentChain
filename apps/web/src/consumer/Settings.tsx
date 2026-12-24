import { useState } from "react";
import { enforcement } from "../core/enforcement";
import { PRIVATE_MODE_AVAILABLE, erasePrivateData, getMode, lockNow, switchMode } from "../core/boot";
import { setPreferences } from "../core/preferences";
import { useObservable } from "../hooks";
import { ThemeButton } from "../components/Layout";
import { Link } from "react-router-dom";

export function Settings() {
  const st = useObservable(enforcement.storage); const mode = getMode(); const priv = enforcement.vault.mode === "private";
  const [confirm, setConfirm] = useState<"" | "clear" | "erase">("");
  const download = () => { const url = URL.createObjectURL(new Blob([enforcement.receipts.exportJson()], { type: "application/json" })); const a = document.createElement("a"); a.href = url; a.download = "consentchain-receipts.json"; a.click(); URL.revokeObjectURL(url); };
  return (
    <>
      <div className="page-head"><div><p className="eyebrow">Account and privacy</p><h1>Settings</h1></div></div>
      <section aria-labelledby="s1"><h2 id="s1" className="h-sm">Where your data lives</h2>
        <dl className="summary-grid">
          <dt>Mode</dt><dd>{priv ? "Private mode: encrypted in this browser" : "Demo mode: fictional data only"}</dd>
          <dt>Saving</dt><dd>{st.ok ? (st.mode === "memory" ? "Not saved: this browser context cannot store data" : "Saved in this browser") : st.message}</dd>
          <dt>Account</dt><dd>None. ConsentChain has no accounts and no servers that hold your data.</dd>
        </dl>
        {!PRIVATE_MODE_AVAILABLE && <p className="notice"><strong>Private mode is turned off in this build.</strong> This public site is for fictional information only. Private mode (encrypted at rest) exists for self-hosted builds and has not yet had an independent security review, so it is not offered here. See <code>docs/STORAGE_ARCHITECTURE.md</code>.</p>}
        {PRIVATE_MODE_AVAILABLE && (priv
          ? <div className="row"><button className="btn" onClick={lockNow}>Lock now</button><button className="btn" onClick={() => switchMode("demo")}>Switch to demo mode</button></div>
          : <div className="row"><button className="btn" onClick={() => switchMode("private")}>Use private mode for my own information</button></div>)}
        {priv && <p className="note-line">Private mode locks itself after 10 idle minutes. There is no password reset: a forgotten passphrase cannot be recovered. Encryption protects stored data while locked; it does not protect against malicious script running inside the app while unlocked.</p>}
      </section>
      <section aria-labelledby="s2"><h2 id="s2" className="h-sm">Your data</h2>
        <div className="row"><button className="btn" onClick={download} disabled={enforcement.receipts.list().length === 0}>Export receipts</button>
          <button className="btn" onClick={() => void enforcement.terminateSession()}>End this session</button>
          <button className="btn" onClick={() => setConfirm("clear")}>Clear stored values</button>
          {priv && <button className="btn danger" onClick={() => setConfirm("erase")}>Erase private data</button>}</div>
        {confirm === "clear" && <div className="notice" role="alertdialog" aria-label="Confirm clear"><p style={{ margin: 0 }}><strong>Clear every stored value from your wallet?</strong> Permissions stay but have nothing to release.</p><div className="row" style={{ marginTop: ".6rem" }}><button className="btn sm danger" onClick={() => { enforcement.vault.clearAll(); setConfirm(""); }}>Clear</button><button className="btn sm" onClick={() => setConfirm("")}>Cancel</button></div></div>}
        {confirm === "erase" && <div className="notice warn" role="alertdialog" aria-label="Confirm erase"><p style={{ margin: 0 }}><strong>Erase the private vault, permissions and receipts?</strong> This cannot be undone and there is no backup.</p><div className="row" style={{ marginTop: ".6rem" }}><button className="btn sm danger" onClick={() => void erasePrivateData()}>Erase everything</button><button className="btn sm" onClick={() => setConfirm("")}>Cancel</button></div></div>}
      </section>
      <section aria-labelledby="s3"><h2 id="s3" className="h-sm">Appearance and help</h2>
        <div className="row"><ThemeButton /><button className="btn" onClick={() => { setPreferences({ onboarded: false }); location.hash = "#/app/welcome"; }}>Show the introduction again</button><Link className="btn" to="/flow">Developer workspace</Link></div>
      </section>
    </>
  );
}

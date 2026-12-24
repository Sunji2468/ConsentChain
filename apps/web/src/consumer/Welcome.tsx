import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { setPreferences } from "../core/preferences";
import { Logo } from "../components/Icons";

const STEPS = [
  { h: "Agents ask. You decide.", body: <><p>AI agents often need a few facts about you to get something done, like a name, a time window or a pickup area. ConsentChain sits between the agent and your information.</p><p>An agent can only <em>ask</em> for fields by name. It never sees your values. You approve each request, one field at a time, for one destination, for as long as you choose.</p></> },
  { h: "What ConsentChain protects", body: <ul className="rules-list"><li>Nothing is sent to an agent you have not approved.</li><li>A permission covers one destination and one purpose, and ends when you say.</li><li>An agent that asks for more than you approved gets nothing.</li><li>Passwords and tokens are never shared.</li><li>You get a receipt for every decision, separating "allowed" from "actually delivered".</li><li>You can end a permission at any time. Helpers lose theirs with it.</li></ul> },
  { h: "What it cannot protect", body: <ul className="rules-list"><li><strong>Anything already delivered.</strong> Ending a permission stops future sharing. It cannot make an agent forget.</li><li><strong>How an agent uses what you shared.</strong> The purpose shown is a limit ConsentChain checks, not proof of what happens next.</li><li><strong>Agents outside ConsentChain.</strong> It protects only requests that pass through it.</li><li><strong>A compromised device or browser.</strong></li><li>This public site is a <strong>demonstration with fictional information</strong>. Do not enter real personal details here.</li></ul> },
];

export function Welcome() {
  const [i, setI] = useState(0); const nav = useNavigate(); const s = STEPS[i]!;
  const done = () => { setPreferences({ onboarded: true }); nav("/app/wallet"); };
  return (
    <main className="welcome" id="main">
      <div className="boot-card" style={{ width: "min(640px, 100%)" }}>
        <p className="brand"><Logo />ConsentChain</p>
        <p className="eyebrow">Step {i + 1} of {STEPS.length}</p>
        <h1 style={{ fontSize: "1.6rem" }}>{s.h}</h1>
        {s.body}
        <div className="row" style={{ marginTop: "1rem" }}>
          {i > 0 && <button className="btn" onClick={() => setI(i - 1)}>Back</button>}
          {i < STEPS.length - 1 ? <button className="btn primary" onClick={() => setI(i + 1)}>Next</button> : <button className="btn primary" onClick={done}>Open my wallet</button>}
          <button className="btn quiet" onClick={done}>Skip</button>
        </div>
      </div>
    </main>
  );
}

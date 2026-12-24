import { Link } from "react-router-dom";
import { RuntimeMount } from "../components/RuntimeMount";
import { RequestCard } from "./RequestCard";
import { enforcement } from "../core/enforcement";
import { useObservable } from "../hooks";

/** Sends a message to the reference runtime's chat box on this page, exactly as if the visitor typed it. */
function ask(text: string) {
  const input = document.querySelector<HTMLInputElement>("#ns-input"); const send = document.querySelector<HTMLButtonElement>("#ns-send");
  if (!input || !send) return;
  input.value = text; input.dispatchEvent(new Event("input", { bubbles: true })); send.click();
}

export const SCENARIOS: Array<{ label: string; text: string; note: string }> = [
  { label: "Arrange my check-up", text: "Arrange my check-up with scheduling, insurance and transport.", note: "Asks three separate agents for different fields." },
  { label: "Plan my trip", text: "Plan my trip: a hotel room and an airport transfer.", note: "Asks a hotel and a transfer desk. The travel scenario." },
  { label: "Try an over-asking agent", text: "Ask the over-asking ride fixture what it needs and request it.", note: "A test agent that asks for a credential. It should get nothing." },
];

export function Assistant() {
  const pending = useObservable(enforcement.pending);
  return (
    <>
      <div className="page-head"><div><p className="eyebrow">Your agents, with you in control</p><h1>Assistant</h1></div></div>
      <p className="note-line">Ask your assistant to do something. It asks other agents on your behalf, and every request for your information shows up as a card below for you to decide.</p>
      <div className="scen" role="group" aria-label="Try a scenario">{SCENARIOS.map((s) => <button key={s.label} className="btn" onClick={() => ask(s.text)} title={s.note}>{s.label}</button>)}</div>
      {pending.length > 0 && (
        <section aria-label="Waiting for you" aria-live="polite" className="rstack" style={{ marginBottom: "1.25rem" }}>
          <h2 className="h-sm" style={{ margin: 0 }}>Waiting for you ({pending.length})</h2>
          {pending.map((p) => <RequestCard key={p.id} item={p} />)}
        </section>
      )}
      <RuntimeMount />
      <p className="note-line">This is fictional. Nothing is booked, insured, ridden or paid. Past decisions are under <Link to="/app/activity">Information activity</Link>.</p>
    </>
  );
}

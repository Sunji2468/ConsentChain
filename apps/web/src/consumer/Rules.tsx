import { enforcement } from "../core/enforcement";
import { preferences, setPreferences } from "../core/preferences";
import { useEngineVersion, useObservable } from "../hooks";
import { durationWords, friendly, list } from "../lib/plain";
import { fieldLabel } from "../lib/fields";

export function Rules() {
  useEngineVersion(); const p = useObservable(preferences);
  const e = enforcement.engine;
  const active = e.listGrants().filter((g) => e.grantStatus(g.id) === "active");
  return (
    <>
      <div className="page-head"><div><p className="eyebrow">How your information is handled</p><h1>Privacy rules</h1></div></div>
      <section aria-labelledby="fx"><h2 id="fx" className="h-sm">Always on</h2>
        <ul className="rules-list">
          <li><strong>Passwords and tokens are never shared.</strong> They cannot be stored or sent through ConsentChain.</li>
          <li><strong>Nothing goes to an agent you have not approved.</strong> New agents are asked about, once, for each destination.</li>
          <li><strong>One permission covers one destination.</strong> A permission for one agent does not cover another, even one on the same website.</li>
          <li><strong>An agent that asks for more than you approved gets nothing.</strong> The whole request is refused; it is never partly filled.</li>
          <li><strong>Every disclosure is confirmed with you.</strong> Before anything is sent, you see where it goes and which fields.</li>
          <li><strong>Helpers get less, never more.</strong> A helper's permission ends when the permission it came from ends.</li>
        </ul>
      </section>
      <section aria-labelledby="df"><h2 id="df" className="h-sm">Your defaults</h2>
        <p className="muted small">These only pre-fill the request form. They never share anything on their own.</p>
        <div className="form-grid">
          <label>Default duration<select value={p.defaultMode} onChange={(e) => setPreferences({ defaultMode: e.target.value as typeof p.defaultMode })}><option value="one_time">Just once</option><option value="session">This session</option><option value="time_limited">For a while</option></select></label>
          {p.defaultMode === "time_limited" && <label>Minutes<select value={p.defaultMinutes} onChange={(e) => setPreferences({ defaultMinutes: Number(e.target.value) })}>{[5, 15, 60, 240].map((m) => <option key={m}>{m}</option>)}</select></label>}
          <label className="check"><input type="checkbox" checked={p.defaultDelegable} onChange={(e) => setPreferences({ defaultDelegable: e.target.checked })} /> Offer to let agents pass part of a permission to a helper</label>
        </div>
      </section>
      <section aria-labelledby="ar"><h2 id="ar" className="h-sm">Rules you created</h2>
        {active.length === 0 ? <p className="muted">None yet. They appear when you approve a request.</p> : (
          <ul className="rules-list">{active.map((g) => (
            <li key={g.id}><strong>{friendly(g.destination.network)}</strong> may receive {list(g.fields.map((f) => fieldLabel(f).toLowerCase()))} to {g.purpose.charAt(0).toLowerCase() + g.purpose.slice(1)}. It is {durationWords(g.mode)}.{g.parentGrantId ? ` (Passed down to ${friendly(g.principal.network)}.)` : ""}
              <button className="btn sm quiet" onClick={() => void enforcement.revoke(g.id)}>End this rule</button></li>
          ))}</ul>
        )}
      </section>
    </>
  );
}

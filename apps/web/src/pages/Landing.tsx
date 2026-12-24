import { Link } from "react-router-dom";
import { HeroNetwork } from "../components/HeroNetwork";
import { Logo } from "../components/Icons";
import { ThemeButton } from "../components/Layout";
import { RuntimeMount } from "../components/RuntimeMount";
import { StorageBanner } from "../components/StorageBanner";

export function Landing() {
  return (
    <div className="land">
      <a className="skip" href="#top">Skip to content</a>
      <header className="land-nav">
        <Link to="/" className="brand"><Logo />ConsentChain</Link>
        <nav aria-label="Site" className="row">
          <Link className="btn sm quiet" to="/flow">Live flow</Link>
          <Link className="btn sm quiet" to="/passport">Passport</Link>
          <Link className="btn sm quiet" to="/developers">Developers</Link>
          <ThemeButton />
        </nav>
      </header>
      <main id="top">
        <StorageBanner />
        <section className="hero2" aria-labelledby="h1">
          <p className="eyebrow">Open Agentic Web · consent layer</p>
          <h1 id="h1">Your information. Your permission. Every step of the way.</h1>
          <p className="lead">Control what AI agents can access, who they can share it with, and when their permission ends.</p>
          <div className="cta">
            <Link className="btn primary" to="/passport">Explore your privacy passport</Link>
            <Link className="btn" to="/flow">Launch interactive demo</Link>
          </div>
          <HeroNetwork />
        </section>

        <section className="section2" aria-labelledby="why">
          <div className="two">
            <div>
              <h2 id="why">An agent can ask for more than you meant to share.</h2>
              <p className="muted">ConsentChain checks every request in code before a value leaves your vault. The model names fields. A deterministic policy decides. You can narrow, review and revoke.</p>
            </div>
            <p className="cite">AgentDojo, a published agent benchmark, includes 97 realistic tasks and 629 security test cases, and reports that prompt injection can hijack tool-using agents. Those numbers describe AgentDojo, not ConsentChain. <a href="https://arxiv.org/abs/2406.13352" target="_blank" rel="noreferrer">arXiv:2406.13352</a></p>
          </div>
        </section>

        <section className="section2" aria-labelledby="diff">
          <h2 id="diff">Narrower than a permission toggle.</h2>
          <ul className="quiet-list">
            <li><b>Field by field</b><span className="muted">A grant names individual fields, one destination network, one operation and one purpose label.</span></li>
            <li><b>Delegation can only shrink</b><span className="muted">A delegate never receives more than its parent, and loses access when the parent is revoked.</span></li>
            <li><b>Allowed is not delivered</b><span className="muted">Receipts record the decision and the delivery outcome separately.</span></li>
          </ul>
          <p className="muted" style={{ marginTop: "1.25rem", fontSize: ".9rem" }}>Limits: it cannot recall data already delivered, purpose labels are not proof of recipient behavior, and it protects only requests that pass through its boundary. <Link to="/developers">Threat model and limitations</Link></p>
        </section>
        <section className="section2" id="assistant" aria-label="Agent network">
          <RuntimeMount defer />
        </section>
      </main>
      <footer className="section2" style={{ fontSize: ".85rem", color: "var(--muted)" }}>
        <p>Open source, Apache-2.0. All demonstration people, insurers and appointments are fictional.</p>
      </footer>
    </div>
  );
}

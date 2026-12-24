import { Link } from "react-router-dom";
import { HeroDemo } from "../components/HeroDemo";
import { Logo } from "../components/Icons";
import { ThemeButton } from "../components/Layout";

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
        <section className="hero" aria-labelledby="h1">
          <div>
            <p className="fiction-tag" style={{ marginBottom: "1rem" }}>Open Agentic Web · privacy layer</p>
            <h1 id="h1">Your information. Your permission. Every agent.</h1>
            <p className="lead">Discover what AI agents request, control what they receive and understand where your information travels.</p>
            <div className="row" style={{ marginTop: "1.25rem" }}>
              <Link className="btn primary" to="/passport">Explore your privacy passport</Link>
              <Link className="btn" to="/flow">Launch interactive demo</Link>
            </div>
            <p style={{ fontSize: ".85rem", color: "var(--muted)", marginTop: "1rem" }}>No account. Every profile, agent and appointment in this demo is fictional.</p>
          </div>
          <HeroDemo />
        </section>

        <section className="section" aria-labelledby="problem">
          <h2 id="problem">When agents talk to agents, who decides what moves?</h2>
          <div className="grid cols-2">
            <div>
              <p>One request to “arrange an appointment” can fan out to a scheduling agent, an insurance agent and a transport agent. Each needs different facts. Without a record at the boundary, nobody can say which agent received which field, or whether a delegate got more than its parent.</p>
              <p>ConsentChain puts a deterministic check between a model's proposal and your data. The model names fields. Code decides. You can see, narrow and revoke the result.</p>
            </div>
            <aside className="notice" aria-labelledby="dojo">
              <h3 id="dojo" style={{ fontSize: "1rem" }}>What published research says</h3>
              <p style={{ marginBottom: ".5rem" }}>AgentDojo (Debenedetti et al., 2024) is an environment for testing agents that run tools over untrusted data. It ships <strong>97 realistic tasks</strong> and <strong>629 security test cases</strong>. Its authors report that prompt injection attacks can hijack agents, and that current models fail many tasks even without an attack.</p>
              <p style={{ margin: 0, fontSize: ".85rem", color: "var(--muted)" }}>These numbers describe AgentDojo, not ConsentChain. ConsentChain publishes its own, separate benchmark. Source: <a href="https://arxiv.org/abs/2406.13352" target="_blank" rel="noreferrer">arXiv:2406.13352</a>.</p>
            </aside>
          </div>
        </section>

        <section className="section" aria-labelledby="diff">
          <h2 id="diff">How this differs from a permission toggle</h2>
          <table className="compare">
            <thead><tr><th scope="col">Question</th><th scope="col">A typical app-level permission</th><th scope="col">ConsentChain grant</th></tr></thead>
            <tbody>
              <tr><th scope="row">How narrow?</th><td data-label="Typical">Often a category or scope.</td><td data-label="ConsentChain">Individual fields, such as <code>insurance.policy_ref</code>.</td></tr>
              <tr><th scope="row">Who receives it?</th><td data-label="Typical">An app or a whole domain.</td><td data-label="ConsentChain">One exact network. Two networks on the same origin hold separate grants.</td></tr>
              <tr><th scope="row">Passed to another agent?</th><td data-label="Typical">Rarely modeled.</td><td data-label="ConsentChain">A delegate's grant can only be narrower than its parent, and falls with it when revoked.</td></tr>
              <tr><th scope="row">How long?</th><td data-label="Typical">Until someone turns it off.</td><td data-label="ConsentChain">One use, this session, or a set time.</td></tr>
              <tr><th scope="row">Evidence?</th><td data-label="Typical">Usually none per request.</td><td data-label="ConsentChain">A receipt per decision, separating "allowed" from "delivered".</td></tr>
            </tbody>
          </table>
        </section>

        <section className="section" aria-labelledby="limits">
          <h2 id="limits">What it does not do</h2>
          <ul>
            <li>It cannot make a recipient forget or delete data once it was delivered.</li>
            <li>Purpose labels are approved constraints, not proof of how a recipient uses data.</li>
            <li>It protects only requests that pass through its enforcement boundary. It does not protect arbitrary websites you visit, compromised browsers or agents outside it.</li>
            <li>It extends the reference runtime's consent, private-context and origin protections. It does not replace them.</li>
          </ul>
          <p><Link to="/developers">Read the limits and threat model</Link></p>
        </section>
      </main>
      <footer className="section" style={{ fontSize: ".85rem", color: "var(--muted)" }}>
        <p>Open source, Apache-2.0. Built for the Open Agentic Web Challenge. All demonstration people, insurers and appointments are fictional.</p>
      </footer>
    </div>
  );
}

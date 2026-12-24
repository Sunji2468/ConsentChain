import { useState } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { enforcement } from "../core/enforcement";
import { useObservable } from "../hooks";
import { IconDirectory, IconKey, IconMore, IconPassport, IconReceipt, IconRoute, IconCode, IconInfo, IconLock, IconLab, Logo } from "../components/Icons";
import { ThemeButton } from "../components/Layout";
import { StorageBanner } from "../components/StorageBanner";
import { Suspense } from "react";

const NAV = [
  { to: "/app/wallet", label: "Privacy wallet", short: "Wallet", icon: <IconPassport /> },
  { to: "/app/requests", label: "Requests", short: "Requests", icon: <IconInfo />, badge: true },
  { to: "/app/assistant", label: "Assistant", short: "Assistant", icon: <IconRoute /> },
  { to: "/app/agents", label: "Connected agents", short: "Agents", icon: <IconDirectory /> },
  { to: "/app/rules", label: "Privacy rules", icon: <IconLab /> },
  { to: "/app/activity", label: "Information activity", icon: <IconReceipt /> },
  { to: "/app/permissions", label: "Permissions", short: "Permissions", icon: <IconKey /> },
  { to: "/app/settings", label: "Account and privacy", icon: <IconLock /> },
];

export function AppLayout() {
  const pending = useObservable(enforcement.pending);
  const [more, setMore] = useState(false);
  const priv = enforcement.vault.mode === "private";
  const badge = pending.length;
  const label = (n: (typeof NAV)[number]) => <>{n.icon}<span>{n.label}</span>{n.badge && badge > 0 && <span className="navbadge" aria-label={`${badge} waiting`}>{badge}</span>}</>;
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <div className="shell">
        <aside className="rail" aria-label="Personal workspace">
          <Link to="/" className="brand"><Logo />ConsentChain</Link>
          <nav aria-label="Personal workspace"><ul className="nav">{NAV.map((n) => <li key={n.to}><NavLink to={n.to}>{label(n)}</NavLink></li>)}</ul></nav>
          <div className="rail-foot">
            <span className="fiction-tag">{priv ? "Private mode" : "Fictional data only"}</span>
            <div className="row"><ThemeButton /></div>
            <Link className="ws-switch" to="/flow"><IconCode className="" /> Developer workspace</Link>
          </div>
        </aside>
        <div>
          <header className="topbar"><Link to="/" className="brand"><Logo size={26} />ConsentChain</Link><div className="row"><span className="fiction-tag">{priv ? "Private" : "Fictional"}</span><ThemeButton /></div></header>
          <main id="main" className="main" tabIndex={-1}>
            <StorageBanner />
            <span className="sr-only" role="status" aria-live="polite">{badge > 0 ? `${badge} request${badge === 1 ? "" : "s"} waiting for your decision` : ""}</span>
            <Suspense fallback={<p role="status">Loading…</p>}><Outlet /></Suspense>
          </main>
        </div>
      </div>
      <nav className="bottomnav" aria-label="Personal workspace, mobile">
        {NAV.filter((n) => n.short).slice(0, 4).map((n) => <NavLink key={n.to} to={n.to} onClick={() => setMore(false)}>{n.icon}{n.short}{n.badge && badge > 0 && <span className="navbadge mini" aria-label={`${badge} waiting`}>{badge}</span>}</NavLink>)}
        <button aria-expanded={more} aria-controls="app-more" onClick={() => setMore((m) => !m)}><IconMore />More</button>
      </nav>
      {more && (
        <div id="app-more" className="paper" style={{ position: "fixed", right: 8, bottom: 64, zIndex: 40, padding: ".5rem", minWidth: 220 }}>
          <ul className="nav">
            {NAV.filter((n) => !["/app/wallet", "/app/requests", "/app/assistant", "/app/agents"].includes(n.to)).map((n) => <li key={n.to}><NavLink to={n.to} onClick={() => setMore(false)}>{n.icon}{n.label}</NavLink></li>)}
            <li><NavLink to="/flow" onClick={() => setMore(false)}><IconCode />Developer workspace</NavLink></li>
          </ul>
        </div>
      )}
    </>
  );
}

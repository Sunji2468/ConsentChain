import { Suspense, useEffect, useState } from "react";
import { NavLink, Outlet, Link } from "react-router-dom";
import { IconCode, IconDirectory, IconKey, IconLab, IconMoon, IconPassport, IconReceipt, IconRoute, IconSun, IconMore, Logo } from "./Icons";
import { ConsentHost } from "./ConsentSheet";
import { StorageBanner } from "./StorageBanner";
import { enforcement } from "../core/enforcement";

const NAV = [
  { to: "/flow", label: "Live flow", icon: <IconRoute /> },
  { to: "/passport", label: "My Privacy Passport", short: "Passport", icon: <IconPassport /> },
  { to: "/directory", label: "Agent directory", short: "Agents", icon: <IconDirectory /> },
  { to: "/grants", label: "Grants & revocation", short: "Grants", icon: <IconKey /> },
  { to: "/receipts", label: "Receipts", icon: <IconReceipt /> },
  { to: "/lab", label: "ConsentLab", icon: <IconLab /> },
  { to: "/benchmark", label: "ConsentBench", icon: <IconReceipt /> },
  { to: "/developers", label: "Developers", icon: <IconCode /> },
];

export function useTheme() {
  const [theme, setTheme] = useState<string>(() => document.documentElement.getAttribute("data-theme") || "light");
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try { localStorage.setItem("consentchain.theme", theme); } catch { /* storage unavailable */ }
  }, [theme]);
  return [theme, () => setTheme((t) => (t === "dark" ? "light" : "dark"))] as const;
}

export function ThemeButton() {
  const [theme, toggle] = useTheme();
  return (
    <button className="btn sm quiet" onClick={toggle} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}>
      {theme === "dark" ? <IconSun className="" /> : <IconMoon className="" />}
      <span className="sr-only">Theme</span>
    </button>
  );
}

export function Layout() {
  const [more, setMore] = useState(false);
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <div className="shell">
        <aside className="rail" aria-label="Primary">
          <Link to="/" className="brand"><Logo />ConsentChain</Link>
          <nav aria-label="Main">
            <ul className="nav">
              {NAV.map((n) => (
                <li key={n.to}><NavLink to={n.to}>{n.icon}{n.label}</NavLink></li>
              ))}
            </ul>
          </nav>
          <div className="rail-foot">
            <span className="fiction-tag">{enforcement.vault.mode === "private" ? "Private mode" : "Fictional data only"}</span>
            <div className="row"><ThemeButton /><Link to="/" className="btn sm quiet">Overview</Link></div>
            <Link className="ws-switch" to="/app">Personal workspace</Link>
            <span>{enforcement.vault.mode === "private" ? "Encrypted at rest. Agents see field names only." : "Local-only demo. Nothing real is booked, insured or paid."}</span>
          </div>
        </aside>
        <div>
          <header className="topbar">
            <Link to="/" className="brand"><Logo size={26} />ConsentChain</Link>
            <div className="row"><span className="fiction-tag">{enforcement.vault.mode === "private" ? "Private" : "Fictional"}</span><ThemeButton /></div>
          </header>
          <main id="main" className="main" tabIndex={-1}><StorageBanner /><Suspense fallback={<p role="status">Loading…</p>}><Outlet /></Suspense></main>
        </div>
      </div>
      <nav className="bottomnav" aria-label="Primary mobile">
        {NAV.slice(0, 4).map((n) => (
          <NavLink key={n.to} to={n.to} onClick={() => setMore(false)}>{n.icon}{n.short ?? n.label}</NavLink>
        ))}
        <button aria-expanded={more} aria-controls="more-menu" onClick={() => setMore((m) => !m)}><IconMore />More</button>
      </nav>
      {more && (
        <div id="more-menu" className="paper" style={{ position: "fixed", right: 8, bottom: 64, zIndex: 40, padding: ".5rem", minWidth: 200 }}>
          <ul className="nav">
            {NAV.slice(4).map((n) => <li key={n.to}><NavLink to={n.to} onClick={() => setMore(false)}>{n.icon}{n.label}</NavLink></li>)}
            <li><NavLink to="/" onClick={() => setMore(false)}>Overview</NavLink></li>
          </ul>
        </div>
      )}
      <ConsentHost />
    </>
  );
}

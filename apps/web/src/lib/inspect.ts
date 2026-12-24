import { FIELD_CATALOG } from "@consentchain/demo-fixtures";
/**
 * Inspects a published agent network without running it. Follows the spec's loading protocol (section 3.2):
 * the network URL's last path segment is the network name; the manifest is at the site base; the manifest's
 * `hocon` value locates the resolved network definition. The caller must have obtained origin consent first.
 * Requests carry no credentials and no cookies.
 */
export interface Check { label: string; ok: boolean; detail?: string }
export interface InspectReport {
  url: string;
  origin: string;
  networkName: string;
  /** Declared by the publisher in its own files. Not evidence of trustworthiness. */
  declared?: { brand?: string; description?: string; tags?: string[]; frontMan?: string; sampleQueries?: string[]; agentCount?: number; toolRefs?: string[]; allowedPeers?: string[]; actions?: string[]; networks?: string[] };
  /** Established by this inspection (fetch succeeded, parsed, matched). Still not proof of trust. */
  /** Field ids named in the publisher's instructions. Declared text, not verified behavior. */
  declaredFields?: string[];
  raw?: { manifestEntry?: unknown; network?: unknown; manifestUrl?: string; networkUrl?: string };
  checks: Check[];
  error?: string;
}

export function parseNetworkUrl(raw: string): { ok: true; url: URL; base: string; name: string } | { ok: false; error: string } {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return { ok: false, error: "That is not a valid URL." }; }
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
  if (u.protocol !== "https:" && !(u.protocol === "http:" && loopback)) return { ok: false, error: "HTTPS is required (HTTP is allowed only for loopback during development)." };
  const parts = u.pathname.split("/").filter(Boolean);
  const name = parts.pop();
  if (!name || !/^[A-Za-z0-9_.-]{1,80}$/.test(name)) return { ok: false, error: "The final path segment must be the published network name." };
  return { ok: true, url: u, base: `${u.origin}/${parts.join("/")}${parts.length ? "/" : ""}`, name };
}

async function getJson(url: string): Promise<{ ok: boolean; status: number; json?: any; error?: string }> {
  try {
    // Spec section 5: a redirect to another origin is a NEW destination that needs its own consent. Inspection never follows redirects.
    const r = await fetch(url, { credentials: "omit", redirect: "manual", cache: "no-store" });
    if (r.type === "opaqueredirect") return { ok: false, status: 0, error: "The server answered with a redirect. Inspection does not follow redirects because the target could be another origin that you have not approved." };
    if (!r.ok) return { ok: false, status: r.status, error: `HTTP ${r.status}` };
    try { return { ok: true, status: r.status, json: await r.json() }; } catch { return { ok: false, status: r.status, error: "Response is not valid JSON." }; }
  } catch (e) {
    return { ok: false, status: 0, error: "The origin is unavailable, or it does not allow this site to read it (CORS)." };
  }
}

export async function inspectNetwork(raw: string): Promise<InspectReport> {
  const p = parseNetworkUrl(raw);
  if (!p.ok) return { url: raw, origin: "", networkName: "", checks: [], error: p.error };
  const rep: InspectReport = { url: raw, origin: p.url.origin, networkName: p.name, checks: [] };
  const mUrl = new URL("agent-manifest.json", p.base).href;
  const m = await getJson(mUrl);
  if (!m.ok) { rep.checks.push({ label: "Manifest reachable", ok: false, detail: m.error }); rep.error = `Could not load ${mUrl}. ${m.error}`; return rep; }
  rep.checks.push({ label: "Manifest reachable with CORS", ok: true, detail: mUrl });
  const man = m.json;
  if (!man || typeof man !== "object" || !Array.isArray(man.networks)) { rep.checks.push({ label: "Manifest has a networks list", ok: false }); rep.error = "Malformed manifest: no networks array."; return rep; }
  rep.checks.push({ label: "Manifest has a networks list", ok: true });
  const entry = man.networks.find((n: any) => n && n.name === p.name);
  rep.declared = { brand: man.brand, networks: man.networks.map((n: any) => n?.name).filter(Boolean), allowedPeers: man.allowed_peers, actions: man.actions?.agentTools };
  if (!entry) { rep.checks.push({ label: `Exact network "${p.name}" listed`, ok: false, detail: "The runtime must fail rather than choose another network." }); rep.error = `The manifest does not publish a network named "${p.name}".`; return rep; }
  rep.checks.push({ label: `Exact network "${p.name}" listed`, ok: true });
  Object.assign(rep.declared, { description: entry.description, tags: entry.tags, frontMan: entry.front_man, sampleQueries: entry.sample_queries });
  if (typeof entry.hocon !== "string") { rep.checks.push({ label: "Definition location declared", ok: false }); rep.error = "Manifest entry has no hocon location."; return rep; }
  const nUrl = new URL(entry.hocon, p.base).href;
  const n = await getJson(nUrl);
  if (!n.ok) { rep.checks.push({ label: "Network definition fetched", ok: false, detail: n.error }); rep.error = `Could not load the network definition. ${n.error}`; return rep; }
  rep.checks.push({ label: "Network definition fetched", ok: true, detail: nUrl });
  rep.raw = { manifestEntry: entry, network: n.json, manifestUrl: mUrl, networkUrl: nUrl };
  const tools = n.json?.tools;
  if (!Array.isArray(tools) || tools.length === 0) { rep.checks.push({ label: "Definition has agents", ok: false }); rep.error = "Malformed definition: no tools array."; return rep; }
  const names = tools.map((t: any) => t?.name);
  const dup = names.length !== new Set(names).size;
  rep.checks.push({ label: "Agent names are unique", ok: !dup });
  const front = names.includes(entry.front_man);
  rep.checks.push({ label: "Front agent exists in the definition", ok: front, detail: entry.front_man });
  const refs: string[] = tools.flatMap((t: any) => (Array.isArray(t?.tools) ? t.tools.filter((x: unknown) => typeof x === "string" && /^https?:\/\//.test(x)) : []));
  const text = JSON.stringify(tools.map((t: any) => t?.instructions ?? ""));
  rep.declaredFields = [...new Set((text.match(/\b[a-z]+\.[a-z_]+\b/g) ?? []).filter((x) => FIELD_CATALOG.some((f) => f.id === x)))];
  rep.declared.agentCount = tools.length;
  rep.declared.toolRefs = refs;
  const unsupported = tools.filter((t: any) => t && (t.class || t.coded_tool)).map((t: any) => t.name);
  rep.checks.push({ label: "Declarative only (no coded-tool classes)", ok: unsupported.length === 0, detail: unsupported.join(", ") || undefined });
  if (dup || !front) rep.error = "The definition would be rejected by a conforming runtime.";
  return rep;
}

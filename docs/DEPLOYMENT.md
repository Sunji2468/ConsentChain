# Deployment

**Status: NOT DEPLOYED. Public interoperability is UNVERIFIED.** Everything below is tested locally, including a rehearsal of `scripts/verify-deployment.mjs` against localhost (`evidence/results/public-interop-rehearsal.json`, labelled rehearsal). It does not count as public verification.

## What you need
Five independent HTTPS origins, each a static site (Cloudflare Pages, Netlify, Vercel or similar; any host that can set response headers):

| Site | Folder after build | Env var |
|---|---|---|
| ConsentChain app | `deploy/main` | `SITE_URL` |
| Clinic scheduling desk | `deploy/clinic_scheduling` | `PEER_SCHEDULING` |
| Care insurance desk | `deploy/care_insurance_desk` | `PEER_INSURANCE` |
| Ride desk (also serves `airport_transfer`) | `deploy/ride_transport` | `PEER_TRANSPORT` |
| Harbor hotel desk | `deploy/harbor_hotel` | `PEER_HOTEL` |

The origins must differ: a permission for one agent must not carry over to another. Subdomains of one host count as different origins, but separate project names or domains make the independence easier to show to a reviewer.

## Build
```bash
git clone https://github.com/<organizer>/agentic-web /tmp/agentic-web   # the organizer's repo, for its build and check scripts
export SITE_URL=https://... PEER_SCHEDULING=https://... PEER_INSURANCE=https://... PEER_TRANSPORT=https://... PEER_HOTEL=https://...
REF=/tmp/agentic-web node scripts/build-deploy.mjs
```
The script rejects localhost, plain http and repeated origins. It regenerates the peers and coordinator for those origins, rebuilds every network with the organizer's builder, builds the app with `VITE_DEV_PROVIDER` empty and private mode off, and checks the output (no scripted-provider or localhost references in config files, peer origins compiled into the bundle, `allowed_peers` equal to the four peer origins). It writes `_headers` (Netlify, Cloudflare Pages) and `vercel.json` into each folder. After building, `git checkout apps/web/public peers` restores the localhost development files.

## Upload
Upload each folder to its own project. No build command is needed on the host. Upload only what is in `deploy/`.

Headers every site needs (already in `_headers` and `vercel.json`): `Access-Control-Allow-Origin: *` on `agent-manifest.json`, `links.json`, `*.network.json`, `*.hocon`, `agent-mcp.json`, `.well-known/*`, `schemas/*` and `bridge/*`; no `X-Frame-Options` on the bridge page; the locked-down CSP on `runtime/sandbox-worker.js`.

## Verify (this is the step that turns "unverified" into "verified")
```bash
REF=/tmp/agentic-web node scripts/verify-deployment.mjs     # same five env vars
```
It runs the organizer's `check_site.mjs` on all five origins and `check_partner.mjs` on all six networks, then checks: an unpublished network is not served, `allowed_peers` matches, CORS on every manifest, the bridge can be framed, the sandbox CSP, no scripted-provider endpoint, no test hook in the production page, private mode off, and that the page and wallet still work when two peers are unreachable. Output goes to `evidence/interop/public/` and `evidence/results/public-interop.json`.

Not covered by that script, and needing a model key: declined consent and prompt injection against the deployed site. Run
```bash
BASE=https://<SITE_URL> node tests/e2e/real-model.e2e.mjs   # credentials: see docs/REAL_MODEL.md
```
Public builds have no test hook, so the harness reads what the Agents page reports.

## Rules for the public site
Fictional data only. The page says so and private mode is compiled out. Do not enable `VITE_ENABLE_PRIVATE_MODE` on a public build until the storage design has had an independent review (docs/STORAGE_ARCHITECTURE.md).

## Known gaps
- Content-Security-Policy for the app is set by a `<meta>` tag in `apps/web/index.html` and allows `https:` connections so a visitor can use any model router. Tighten it if you fix the router.
- Public hosting of the bridge, `.well-known` files and the organizer's S2 HTTPS check are untested until you deploy.
- Source maps are published. Remove them in `apps/web/vite.config.ts` if you do not want that.

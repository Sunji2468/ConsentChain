# Deployment (not verified)

Nothing here has been deployed or tested on a public host.

## Requirements
HTTPS origins for the web app and for each peer site (three more origins, or two origins with the ride desk serving both its networks). CORS `Access-Control-Allow-Origin: *` on `agent-manifest.json`, `*.network.json`, `*.hocon`, `links.json`, `.well-known/*` and `schemas/*` (see `apps/web/public/_headers`; for the peers use the organizer's server rules). No `X-Frame-Options` on `bridge/action-bridge.html`.

## Steps
```bash
export PEER_SCHEDULING=https://sched.example PEER_INSURANCE=https://ins.example PEER_TRANSPORT=https://ride.example
node scripts/scaffold-peers.mjs && node scripts/gen-coordinator.mjs && REF=/path/to/agentic-web scripts/build-networks.sh
VITE_PEER_SCHEDULING=$PEER_SCHEDULING VITE_PEER_INSURANCE=$PEER_INSURANCE VITE_PEER_TRANSPORT=$PEER_TRANSPORT VITE_DEV_PROVIDER= npm run build -w @consentchain/web
npm run bench && npm run secret-scan
```
Upload `apps/web/dist` and each `peers/<site>` folder. Never set `VITE_DEV_PROVIDER` in a hosted build. Then run the organizer's `check_site.mjs` against the public URL and `tests/e2e/real-model.e2e.mjs` with your own credentials.

## Open items
The generated peer HOCON mentions localhost URLs unless the variables above are set. Tighten the CSP in `apps/web/index.html` once the router is fixed. Public hosting of the bridge and `.well-known` files is untested.

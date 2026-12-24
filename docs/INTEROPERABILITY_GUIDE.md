# Interoperability guide

## Publish (what this repo does)
- `apps/web/public/agent-manifest.json` lists `consentchain_coordinator` (front agent `consent_coordinator`), the router, `allowed_peers`, peer policy (closed) and actions.
- `consentchain_coordinator.network.json` is the resolved network. `.hocon` is the source. Generate both with `node scripts/gen-coordinator.mjs && scripts/build-networks.sh` (needs a clone of the reference repo at `$REF`).
- Peer sites: `peers/<site>/`; serve with `tools/vendor/serve_site.mjs` (copied unchanged; sends CORS on public files only).
- For a deployment set `PEER_SCHEDULING`, `PEER_INSURANCE`, `PEER_TRANSPORT` to the peers' HTTPS origins before running the generator, and `VITE_PEER_*` for the web build. Static hosts: `public/_headers` carries the CORS rules.

## Check against the organizer's tools
```bash
cd <agentic-web clone>
node skills/agentify-website/scripts/check_partner.mjs http://localhost:5180/consentchain_coordinator --origin http://localhost:8110
node conformance/check_site.mjs http://localhost:5181/ --local-site    # run against a server WITHOUT the scripted dev provider
```
Recorded output: `evidence/interop/`.

## Let another site run our network
Add to the other site: `allowed_peers: ["https://<our-origin>"]`, the tool `"https://<our-origin>/consentchain_coordinator"`, and a `link_labels` entry. The visitor sees a consent card naming our origin before anything is fetched. Our network then runs in their browser on their model.
What they get: the coordinator's reasoning instructions. What they do not get: our site actions (our bridge shares none), our vault, our grants. The coordinator will report that it cannot disclose anything there. This is tested in `tests/e2e/interop.e2e.mjs`.

## Errors a caller sees (all tested)
| Case | Runtime message |
|---|---|
| Consent declined | "The user declined to contact <origin>." No request to the origin is made |
| Origin down or blocked by CORS | "Failed to fetch" |
| Network name not in the manifest | "No published network named '<name>' at <origin>; refusing to run a different network." |

## Not verified
Execution between sites on different public hosts over HTTPS; a real model; MCP and WebMCP (not used).

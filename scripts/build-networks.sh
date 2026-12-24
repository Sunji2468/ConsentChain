#!/usr/bin/env bash
# Builds every published network with the organizer's own build script (cloned reference repo).
# Usage: REF=/path/to/agentic-web scripts/build-networks.sh [--check]
set -euo pipefail
cd "$(dirname "$0")/.."
REF="${REF:-/tmp/agentic-web}"
BUILD="$REF/skills/agentify-website/scripts/build_network.mjs"
RT=apps/web/public/runtime
build() { node "$BUILD" "$1/$2.hocon" --manifest "$1/agent-manifest.json" --runtime "$RT" ${3:-}; }
build peers/clinic_scheduling clinic_scheduling "${1:-}"
build peers/care_insurance_desk care_insurance_desk "${1:-}"
build peers/ride_transport ride_transport "${1:-}"
# The organizer's build script validates a manifest with one network. A second network on the same
# origin is built against a one-network copy of the manifest; the published manifest lists both.
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
node -e '
const m=JSON.parse(require("fs").readFileSync("peers/ride_transport/agent-manifest.json","utf8"));
const n=m.networks.find(x=>x.name==="ride_transport_overreach");
m.networks=[n]; m.agent_mcp.network=n.name; m.agent_mcp.front_man=n.front_man;
m.linking.exports=m.linking.exports.filter(e=>e.network===n.name);
require("fs").writeFileSync(process.argv[1],JSON.stringify(m,null,2));' "$TMP/agent-manifest.json"
cp peers/ride_transport/ride_transport_overreach.hocon "$TMP/"
node "$BUILD" "$TMP/ride_transport_overreach.hocon" --manifest "$TMP/agent-manifest.json" --runtime "$RT" | tail -2
if [ -z "${1:-}" ]; then cp "$TMP/ride_transport_overreach.network.json" peers/ride_transport/; else diff -q "$TMP/ride_transport_overreach.network.json" peers/ride_transport/ride_transport_overreach.network.json && echo "OK: overreach network up to date"; fi
if [ -f apps/web/public/consentchain_coordinator.hocon ]; then build apps/web/public consentchain_coordinator "${1:-}"; fi

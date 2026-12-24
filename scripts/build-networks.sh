#!/usr/bin/env bash
# Builds every published network with the organizer's own build script (a clone of the reference repo).
# Usage: REF=/path/to/agentic-web scripts/build-networks.sh [--check]
# The organizer's script validates a manifest with ONE network, so extra networks on a site are built against a one-network copy of the
# manifest; the published manifest lists them all.
set -euo pipefail
cd "$(dirname "$0")/.."
REF="${REF:-/tmp/agentic-web}"
BUILD="$REF/skills/agentify-website/scripts/build_network.mjs"
RT=apps/web/public/runtime
CHECK="${1:-}"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
build_site() { # <site dir>
  local dir="$1"; local names; names=$(node -e 'for (const n of JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).networks) console.log(n.name)' "$dir/agent-manifest.json")
  local first=1
  for name in $names; do
    if [ $first = 1 ]; then node "$BUILD" "$dir/$name.hocon" --manifest "$dir/agent-manifest.json" --runtime "$RT" $CHECK | grep -E "^(ERROR|FAILED|OK)" || true; first=0; continue; fi
    local t="$TMP/$(basename $dir)-$name"; mkdir -p "$t"
    node -e '
      const fs=require("fs"); const m=JSON.parse(fs.readFileSync(process.argv[1],"utf8")); const n=m.networks.find(x=>x.name===process.argv[2]);
      m.networks=[n]; m.agent_mcp.network=n.name; m.agent_mcp.front_man=n.front_man; m.linking.exports=m.linking.exports.filter(e=>e.network===n.name);
      fs.writeFileSync(process.argv[3],JSON.stringify(m,null,2));' "$dir/agent-manifest.json" "$name" "$t/agent-manifest.json"
    cp "$dir/$name.hocon" "$t/"; [ -d "$dir/bridge" ] && cp -R "$dir/bridge" "$t/bridge" || true
    node "$BUILD" "$t/$name.hocon" --manifest "$t/agent-manifest.json" --runtime "$RT" | grep -E "^(ERROR|FAILED)" || true
    if [ -z "$CHECK" ]; then cp "$t/$name.network.json" "$dir/"; else diff -q "$t/$name.network.json" "$dir/$name.network.json" >/dev/null && echo "OK: $name up to date" || { echo "ERROR: $name network is stale"; exit 1; }; fi
  done
}
for d in peers/clinic_scheduling peers/care_insurance_desk peers/ride_transport peers/harbor_hotel; do [ -f "$d/agent-manifest.json" ] && build_site "$d"; done
if [ -f apps/web/public/consentchain_coordinator.hocon ]; then node "$BUILD" apps/web/public/consentchain_coordinator.hocon --manifest apps/web/public/agent-manifest.json --runtime "$RT" $CHECK | grep -E "^(ERROR|FAILED|OK)" || true; fi

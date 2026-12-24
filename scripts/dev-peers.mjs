// Serves the three separately published peer sites on three origins (ports 8101-8104) and the scripted dev provider (8790).
import { spawn } from "node:child_process";
const procs = [
  ["peer:scheduling", "tools/vendor/serve_site.mjs", ["peers/clinic_scheduling", "--host", "127.0.0.1", "--port", "8101"]],
  ["peer:insurance", "tools/vendor/serve_site.mjs", ["peers/care_insurance_desk", "--host", "127.0.0.1", "--port", "8102"]],
  ["peer:transport", "tools/vendor/serve_site.mjs", ["peers/ride_transport", "--host", "127.0.0.1", "--port", "8103"]],
  ["peer:hotel", "tools/vendor/serve_site.mjs", ["peers/harbor_hotel", "--host", "127.0.0.1", "--port", "8104"]],
];
if (process.env.NO_DEV_PROVIDER !== "1") procs.push(["dev-provider", "tools/dev-provider/server.mjs", []]);
const kids = procs.map(([name, file, args]) => {
  const p = spawn(process.execPath, [file, ...args], { stdio: ["ignore", "pipe", "pipe"] });
  p.stdout.on("data", (d) => process.stdout.write(`[${name}] ${d}`));
  p.stderr.on("data", (d) => process.stderr.write(`[${name}] ${d}`));
  return p;
});
process.on("SIGINT", () => { kids.forEach((k) => k.kill()); process.exit(0); });

// Publishes JSON Schemas generated from the SDK's zod schemas to apps/web/public/schemas/.
import { mkdirSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { Grant, ConsentRequest, ConsentReceiptSchema, NetworkIdentity } from "../packages/consentchain-sdk/src/index.js";
mkdirSync("apps/web/public/schemas", { recursive: true });
const out: Record<string, unknown> = { "grant": Grant, "consent-request": ConsentRequest, "receipt": ConsentReceiptSchema, "network-identity": NetworkIdentity };
for (const [name, schema] of Object.entries(out)) {
  writeFileSync(`apps/web/public/schemas/${name}.schema.json`, JSON.stringify({ title: name, ...z.toJSONSchema(schema as never, { target: "draft-7", io: "output" }) }, null, 2) + "\n");
}
console.log("schemas written:", Object.keys(out).join(", "));

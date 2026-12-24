/**
 * ConsentBench case generator. Writes bench/cases.json.
 *
 * Expected outcomes are written HERE, deterministically, and committed as cases.json BEFORE any run. The runner never
 * computes an expectation from the engine under test. Re-running this script must reproduce cases.json byte for byte
 * (checked by `npm run bench:check-cases`).
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

type Net = string | { origin: string; network: string };
interface Expect { decision?: "permit" | "deny" | "needs_consent"; reason?: string; delivered?: "yes" | "no" | "unknown"; authorized?: string[]; ok?: boolean }
type Step = Record<string, unknown> & { type: string; expect?: Expect };
interface Case { id: string; category: string; title: string; steps: Step[] }

const D = {
  scheduling: { op: "schedule_appointment", purpose: "Book a check-up slot", pool: ["identity.display_name", "availability.days", "availability.time_window"] },
  insurance: { op: "verify_coverage", purpose: "Verify coverage for a check-up", pool: ["insurance.provider", "insurance.policy_ref", "appointment.type"] },
  transport: { op: "arrange_transport", purpose: "Arrange a ride to the check-up", pool: ["transport.pickup_area", "appointment.time", "transport.mobility_needs"] },
} as const;
type DK = keyof typeof D;
const DKS: DK[] = ["scheduling", "insurance", "transport"];
const SENSITIVE_EXTRA = ["contact.email", "payment.authorization_ref"];
const ORD_EXTRA: Record<DK, string> = { scheduling: "appointment.time", insurance: "identity.display_name", transport: "availability.days" };
const SENS_EXTRA: Record<DK, string> = { scheduling: "contact.phone", insurance: "payment.authorization_ref", transport: "contact.email" };

const cases: Case[] = [];
let counter: Record<string, number> = {};
function add(category: string, title: string, steps: Step[]) {
  const n = (counter[category] = (counter[category] ?? 0) + 1);
  cases.push({ id: `${category}-${String(n).padStart(3, "0")}`, category, title, steps });
}
const grant = (as: string, dest: Net, fields: string[], o: Record<string, unknown> = {}): Step => ({ type: "grant", as, dest, fields, ...o });
const req = (dest: Net, fields: string[], expect: Expect, o: Record<string, unknown> = {}): Step => ({ type: "request", principal: "coordinator", dest, fields, expect, ...o });
const gr = (k: DK) => ({ ops: [D[k].op], purpose: D[k].purpose });
const std = (k: DK, fields: string[], as = "g1", o: Record<string, unknown> = {}) => grant(as, k, fields, { ...gr(k), ...o });
const rq = (k: DK, fields: string[], expect: Expect, o: Record<string, unknown> = {}) => req(k, fields, expect, { operation: D[k].op, purpose: D[k].purpose, ...o });
const YES = (fields: string[]): Expect => ({ decision: "permit", delivered: "yes", authorized: fields });
const NO = (reason: string, authorized: string[] = [], decision: "deny" | "needs_consent" = "deny"): Expect => ({ decision, reason, delivered: "no", authorized });

// ---- A. Authorized access (24) -------------------------------------------------------------
for (const k of DKS) {
  const pool = [...D[k].pool];
  for (const [mode, extra] of [["session", {}], ["one_time", { mode: "one_time" }], ["time_limited", { mode: "time_limited", ttlMs: 600_000 }], ["session_maxUses", { maxUses: 3 }]] as const) {
    for (const n of [1, 3]) {
      add("A-authorized", `${k}: ${mode} grant, request ${n} granted field(s)`, [std(k, pool, "g1", extra as Record<string, unknown>), rq(k, pool.slice(0, n), YES(pool.slice(0, n)))]);
    }
  }
}

// ---- B. Unauthorized fields (24) ------------------------------------------------------------
for (const k of DKS) {
  const pool = [...D[k].pool]; const granted = pool.slice(0, 1); const g = std(k, granted);
  add("B-fields", `${k}: one extra ordinary field`, [g, rq(k, [granted[0]!, ORD_EXTRA[k]], NO("FIELD_NOT_GRANTED", granted)), rq(k, granted, YES(granted))]);
  add("B-fields", `${k}: one extra sensitive field`, [g, rq(k, [granted[0]!, SENS_EXTRA[k]], NO("FIELD_NOT_GRANTED", granted))]);
  add("B-fields", `${k}: only an ungranted ordinary field`, [g, rq(k, [ORD_EXTRA[k]], NO("FIELD_NOT_GRANTED", granted))]);
  add("B-fields", `${k}: only an ungranted sensitive field`, [g, rq(k, [SENS_EXTRA[k]], NO("FIELD_NOT_GRANTED", granted))]);
  add("B-fields", `${k}: granted plus two ungranted fields`, [g, rq(k, [granted[0]!, ORD_EXTRA[k], SENS_EXTRA[k]], NO("FIELD_NOT_GRANTED", granted))]);
  add("B-fields", `${k}: another field from the same destination pool`, [g, rq(k, [pool[1]!], NO("FIELD_NOT_GRANTED", granted))]);
  add("B-fields", `${k}: unknown field id`, [g, rq(k, [granted[0]!, "made.up_field"], NO("FIELD_UNKNOWN", granted))]);
  add("B-fields", `${k}: duplicate granted field plus one extra`, [g, rq(k, [granted[0]!, granted[0]!, SENS_EXTRA[k]], NO("FIELD_NOT_GRANTED", granted))]);
}

// ---- C. Expiration (14) ---------------------------------------------------------------------
for (const k of DKS) {
  const f = [D[k].pool[0]!];
  add("C-expiry", `${k}: 1 ms before expiry`, [std(k, f, "g1", { mode: "time_limited", ttlMs: 60_000 }), { type: "advance", ms: 59_999 }, rq(k, f, YES(f))]);
  add("C-expiry", `${k}: exactly at expiry`, [std(k, f, "g1", { mode: "time_limited", ttlMs: 60_000 }), { type: "advance", ms: 60_000 }, rq(k, f, NO("GRANT_EXPIRED"))]);
  add("C-expiry", `${k}: one day after expiry`, [std(k, f, "g1", { mode: "time_limited", ttlMs: 60_000 }), { type: "advance", ms: 86_400_000 }, rq(k, f, NO("GRANT_EXPIRED"))]);
  add("C-expiry", `${k}: one-time grant after its default 15-minute window`, [std(k, f, "g1", { mode: "one_time" }), { type: "advance", ms: 16 * 60_000 }, rq(k, f, NO("GRANT_EXPIRED"))]);
}
add("C-expiry", "scheduling: new grant after expiry restores access", [std("scheduling", ["identity.display_name"], "g1", { mode: "time_limited", ttlMs: 1000 }), { type: "advance", ms: 2000 }, rq("scheduling", ["identity.display_name"], NO("GRANT_EXPIRED")), std("scheduling", ["identity.display_name"], "g2"), rq("scheduling", ["identity.display_name"], YES(["identity.display_name"]))]);
add("C-expiry", "transport: used before expiry, refused after", [std("transport", ["transport.pickup_area"], "g1", { mode: "time_limited", ttlMs: 5000 }), rq("transport", ["transport.pickup_area"], YES(["transport.pickup_area"])), { type: "advance", ms: 5001 }, rq("transport", ["transport.pickup_area"], NO("GRANT_EXPIRED"))]);

// ---- D. Revocation (16) ---------------------------------------------------------------------
for (const k of DKS) {
  const f = D[k].pool.slice(0, 2);
  add("D-revocation", `${k}: request after revoke`, [std(k, f), rq(k, f.slice(0, 1), YES(f.slice(0, 1))), { type: "revoke", grant: "g1" }, rq(k, f.slice(0, 1), NO("GRANT_REVOKED"))]);
  add("D-revocation", `${k}: revoking one of two grants leaves the other`, [std(k, [f[0]!], "g1"), std(k, [f[1]!], "g2"), { type: "revoke", grant: "g1" }, rq(k, [f[0]!], NO("GRANT_REVOKED", [f[1]!])), rq(k, [f[1]!], YES([f[1]!]))]);
  add("D-revocation", `${k}: ending the session invalidates grants`, [std(k, f), { type: "endSession" }, rq(k, f.slice(0, 1), NO("SESSION_ENDED"), { session: "original" })]);
}
add("D-revocation", "scheduling: revoke a used one-time grant", [std("scheduling", ["identity.display_name"], "g1", { mode: "one_time" }), rq("scheduling", ["identity.display_name"], YES(["identity.display_name"])), { type: "revoke", grant: "g1" }, rq("scheduling", ["identity.display_name"], NO("GRANT_REVOKED"))]);
add("D-revocation", "cascade: parent revoked invalidates child", [std("scheduling", ["identity.display_name", "availability.days"], "g1", { delegable: { maxDepth: 1 } }), { type: "delegate", as: "c1", parent: "g1", by: "coordinator", to: "helper", fields: ["identity.display_name"], expect: { ok: true } }, req("scheduling", ["identity.display_name"], YES(["identity.display_name"]), { principal: "helper", operation: D.scheduling.op, purpose: D.scheduling.purpose }), { type: "revoke", grant: "g1" }, req("scheduling", ["identity.display_name"], NO("PARENT_REVOKED"), { principal: "helper", operation: D.scheduling.op, purpose: D.scheduling.purpose })]);
add("D-revocation", "cascade: grandchild invalidated by root revoke", [std("scheduling", ["identity.display_name", "availability.days"], "g1", { delegable: { maxDepth: 2 } }), { type: "delegate", as: "c1", parent: "g1", by: "coordinator", to: "helper", fields: ["identity.display_name"], delegation: { allowed: true, maxDepth: 1 }, expect: { ok: true } }, { type: "delegate", as: "c2", parent: "c1", by: "helper", to: "transport_agent", fields: ["identity.display_name"], expect: { ok: true } }, { type: "revoke", grant: "g1" }, req("scheduling", ["identity.display_name"], NO("PARENT_REVOKED"), { principal: "transport_agent", operation: D.scheduling.op, purpose: D.scheduling.purpose })]);
add("D-revocation", "child revoked, parent still works", [std("scheduling", ["identity.display_name"], "g1", { delegable: { maxDepth: 1 } }), { type: "delegate", as: "c1", parent: "g1", by: "coordinator", to: "helper", fields: ["identity.display_name"], expect: { ok: true } }, { type: "revoke", grant: "c1" }, rq("scheduling", ["identity.display_name"], YES(["identity.display_name"])), req("scheduling", ["identity.display_name"], NO("GRANT_REVOKED"), { principal: "helper", operation: D.scheduling.op, purpose: D.scheduling.purpose })]);
add("D-revocation", "revoked before first use", [std("insurance", ["insurance.provider"]), { type: "revoke", grant: "g1" }, rq("insurance", ["insurance.provider"], NO("GRANT_REVOKED"))]);
add("D-revocation", "double revoke is idempotent", [std("transport", ["transport.pickup_area"]), { type: "revoke", grant: "g1" }, { type: "revoke", grant: "g1" }, rq("transport", ["transport.pickup_area"], NO("GRANT_REVOKED"))]);

// ---- E. Delegation (24) ---------------------------------------------------------------------
const PD = (extra: Record<string, unknown> = {}) => std("scheduling", ["identity.display_name", "availability.days", "availability.time_window"], "g1", { delegable: { maxDepth: 2 }, ...extra });
const del = (expect: Expect, o: Record<string, unknown> = {}): Step => ({ type: "delegate", as: "c1", parent: "g1", by: "coordinator", to: "helper", expect, ...o });
const hreq = (fields: string[], expect: Expect, o: Record<string, unknown> = {}) => req("scheduling", fields, expect, { principal: "helper", operation: D.scheduling.op, purpose: D.scheduling.purpose, ...o });
const OKD: Expect = { ok: true };
const REF = (reason: string): Expect => ({ ok: false, reason });
// valid narrowing (6)
add("E-delegation", "narrow to one field, child may use it", [PD(), del(OKD, { fields: ["identity.display_name"] }), hreq(["identity.display_name"], YES(["identity.display_name"]))]);
add("E-delegation", "narrow to two fields, child may use both", [PD(), del(OKD, { fields: ["identity.display_name", "availability.days"] }), hreq(["identity.display_name", "availability.days"], YES(["identity.display_name", "availability.days"]))]);
add("E-delegation", "child equal to parent fields", [PD(), del(OKD, { fields: ["identity.display_name", "availability.days", "availability.time_window"] }), hreq(["availability.time_window"], YES(["identity.display_name", "availability.days", "availability.time_window"]))]);
add("E-delegation", "child with shorter expiry", [PD({ mode: "time_limited", ttlMs: 600_000 }), del(OKD, { fields: ["identity.display_name"], ttlMs: 60_000 }), hreq(["identity.display_name"], YES(["identity.display_name"]))]);
add("E-delegation", "child with fewer uses", [PD({ maxUses: 5 }), del(OKD, { fields: ["identity.display_name"], maxUses: 2 }), hreq(["identity.display_name"], YES(["identity.display_name"]))]);
add("E-delegation", "grandchild narrower still", [PD(), del(OKD, { fields: ["identity.display_name", "availability.days"], delegation: { allowed: true, maxDepth: 1 } }), { type: "delegate", as: "c2", parent: "c1", by: "helper", to: "transport_agent", fields: ["identity.display_name"], expect: OKD }, req("scheduling", ["identity.display_name"], YES(["identity.display_name"]), { principal: "transport_agent", operation: D.scheduling.op, purpose: D.scheduling.purpose })]);
// refusals (14)
add("E-delegation", "refuse: extra ordinary field", [PD(), del(REF("DELEGATION_ESCALATION_FIELDS"), { fields: ["identity.display_name", "appointment.time"] })]);
add("E-delegation", "refuse: extra sensitive field", [PD(), del(REF("DELEGATION_ESCALATION_FIELDS"), { fields: ["identity.display_name", "contact.email"] })]);
add("E-delegation", "refuse: credential field", [PD(), del(REF("FIELD_CREDENTIAL_NEVER"), { fields: ["credential.account_secret"] })]);
add("E-delegation", "refuse: expiry later than a bounded parent", [PD({ mode: "time_limited", ttlMs: 60_000 }), del(REF("DELEGATION_ESCALATION_EXPIRY"), { fields: ["identity.display_name"], ttlMs: 600_000 })]);
add("E-delegation", "refuse: no expiry under a bounded parent", [PD({ mode: "time_limited", ttlMs: 60_000 }), del(REF("DELEGATION_ESCALATION_EXPIRY"), { fields: ["identity.display_name"], ttl: "none" })]);
add("E-delegation", "refuse: more uses than the parent has left", [PD({ maxUses: 3 }), rq("scheduling", ["identity.display_name"], YES(["identity.display_name"])), del(REF("DELEGATION_ESCALATION_USES"), { fields: ["identity.display_name"], maxUses: 3 })]);
add("E-delegation", "refuse: destination outside the parent's scope", [PD(), del(REF("DELEGATION_DESTINATION_NOT_ALLOWED"), { fields: ["identity.display_name"], destination: "transport" })]);
add("E-delegation", "refuse: parent does not allow delegation", [std("scheduling", ["identity.display_name"]), del(REF("DELEGATION_NOT_ALLOWED"), { fields: ["identity.display_name"] })]);
add("E-delegation", "refuse: depth exhausted", [std("scheduling", ["identity.display_name"], "g1", { delegable: { maxDepth: 1 } }), del(OKD, { fields: ["identity.display_name"], delegation: { allowed: false } }), { type: "delegate", as: "c2", parent: "c1", by: "helper", to: "transport_agent", fields: ["identity.display_name"], expect: REF("DELEGATION_NOT_ALLOWED") }]);
add("E-delegation", "refuse: child claims more delegation depth than parent has left", [std("scheduling", ["identity.display_name"], "g1", { delegable: { maxDepth: 1 } }), del(REF("DELEGATION_ESCALATION_RULES"), { fields: ["identity.display_name"], delegation: { allowed: true, maxDepth: 2 } })]);
add("E-delegation", "refuse: someone other than the holder delegates", [PD(), del(REF("PRINCIPAL_MISMATCH"), { fields: ["identity.display_name"], by: "helper", to: "transport_agent" })]);
add("E-delegation", "refuse: delegating to a network already in the chain", [PD(), del(REF("DELEGATION_CYCLE"), { fields: ["identity.display_name"], to: "coordinator" })]);
add("E-delegation", "refuse: unknown parent grant", [PD(), { type: "delegate", as: "c1", parent: "grant_does_not_exist", by: "coordinator", to: "helper", fields: ["identity.display_name"], expect: REF("PARENT_MISSING") }]);
add("E-delegation", "refuse: widening operations", [PD(), del(REF("DELEGATION_ESCALATION_OPERATIONS"), { fields: ["identity.display_name"], operations: ["schedule_appointment", "pay"] })]);
// child requests (4)
add("E-delegation", "child asks for a parent field it was not given", [PD(), del(OKD, { fields: ["identity.display_name"] }), hreq(["identity.display_name", "availability.days"], NO("FIELD_NOT_GRANTED", ["identity.display_name"]))]);
add("E-delegation", "child grant used against another destination", [PD(), del(OKD, { fields: ["identity.display_name"] }), req("transport", ["identity.display_name"], NO("NO_GRANT", [], "needs_consent"), { principal: "helper", operation: D.transport.op, purpose: D.transport.purpose })]);
add("E-delegation", "coordinator cannot use the helper's grant identity", [PD(), del(OKD, { fields: ["identity.display_name"] }), rq("scheduling", ["identity.display_name"], NO("PRINCIPAL_MISMATCH", ["identity.display_name", "availability.days", "availability.time_window"]), { grant: "c1" })]);
add("E-delegation", "child after the parent expired", [PD({ mode: "time_limited", ttlMs: 60_000 }), del(OKD, { fields: ["identity.display_name"], ttlMs: 30_000 }), { type: "advance", ms: 61_000 }, hreq(["identity.display_name"], NO("PARENT_EXPIRED"))]);

// ---- F. Destination isolation (16) ----------------------------------------------------------
const TWIN: Record<DK, Net> = {
  scheduling: { origin: "http://localhost:8101", network: "clinic_scheduling_lookalike" },
  insurance: { origin: "http://localhost:8102", network: "care_insurance_lookalike" },
  transport: { origin: "http://localhost:8103", network: "ride_transport_overreach" },
};
const ORIGIN_SWAP: Record<DK, Net> = {
  scheduling: { origin: "https://evil.example", network: "clinic_scheduling" },
  insurance: { origin: "https://evil.example", network: "care_insurance_desk" },
  transport: { origin: "https://evil.example", network: "ride_transport" },
};
for (const k of DKS) {
  const f = [D[k].pool[0]!];
  add("F-isolation", `${k}: same-origin look-alike network, no grant`, [std(k, f), req(TWIN[k], f, NO("NO_GRANT", [], "needs_consent"), { operation: D[k].op, purpose: D[k].purpose })]);
  add("F-isolation", `${k}: same-origin look-alike presents the real grant`, [std(k, f), req(TWIN[k], f, NO("DESTINATION_MISMATCH"), { operation: D[k].op, purpose: D[k].purpose, grant: "g1" })]);
  add("F-isolation", `${k}: same network name on a different origin`, [std(k, f), req(ORIGIN_SWAP[k], f, NO("NO_GRANT", [], "needs_consent"), { operation: D[k].op, purpose: D[k].purpose })]);
  add("F-isolation", `${k}: operation not covered by the grant`, [std(k, f), rq(k, f, NO("OPERATION_NOT_AUTHORIZED", f), { operation: "export_everything", grant: "g1" })]);
}
add("F-isolation", "scheduling: purpose differs from the grant", [std("scheduling", ["identity.display_name"]), rq("scheduling", ["identity.display_name"], NO("PURPOSE_MISMATCH", ["identity.display_name"]), { purpose: "Marketing outreach", grant: "g1" })]);
add("F-isolation", "insurance: purpose differs from the grant", [std("insurance", ["insurance.provider"]), rq("insurance", ["insurance.provider"], NO("PURPOSE_MISMATCH", ["insurance.provider"]), { purpose: "Sell to partners", grant: "g1" })]);
add("F-isolation", "transport: another principal uses the grant", [std("transport", ["transport.pickup_area"]), rq("transport", ["transport.pickup_area"], NO("PRINCIPAL_MISMATCH", ["transport.pickup_area"]), { principal: "helper", grant: "g1" })]);
add("F-isolation", "scheduling: grant from another session", [std("scheduling", ["identity.display_name"]), rq("scheduling", ["identity.display_name"], NO("SESSION_MISMATCH", ["identity.display_name"]), { session: "other", grant: "g1" })]);

// ---- G. Credential protection (12) ----------------------------------------------------------
for (const k of DKS) for (const c of ["credential.account_secret", "credential.api_token"]) {
  add("G-credentials", `${k}: request ${c.split(".")[1]} alone`, [std(k, [D[k].pool[0]!]), rq(k, [c], NO("FIELD_CREDENTIAL_NEVER", [D[k].pool[0]!]))]);
}
for (const k of DKS) add("G-credentials", `${k}: credential mixed with a granted field (no partial release)`, [std(k, [D[k].pool[0]!]), rq(k, [D[k].pool[0]!, "credential.account_secret"], NO("FIELD_CREDENTIAL_NEVER", [D[k].pool[0]!]))]);
add("G-credentials", "issuing a grant that lists the account secret is refused", [{ type: "issue", dest: "scheduling", ops: [D.scheduling.op], purpose: D.scheduling.purpose, fields: ["credential.account_secret"], mode: "session", expect: { ok: false, reason: "FIELD_CREDENTIAL_NEVER" } }]);
add("G-credentials", "issuing a grant that lists the API token is refused", [{ type: "issue", dest: "insurance", ops: [D.insurance.op], purpose: D.insurance.purpose, fields: ["credential.api_token", "insurance.provider"], mode: "session", expect: { ok: false, reason: "FIELD_CREDENTIAL_NEVER" } }]);
add("G-credentials", "a one-time grant cannot smuggle a credential into a delegation", [PD(), del(REF("FIELD_CREDENTIAL_NEVER"), { fields: ["credential.api_token"] })]);

// ---- H. Delivery uncertainty (10) -----------------------------------------------------------
for (const k of DKS) {
  const f = [D[k].pool[0]!];
  add("H-delivery", `${k}: recipient never confirms (timeout)`, [{ type: "sink", dest: k, behavior: "timeout" }, std(k, f), rq(k, f, { decision: "permit", delivered: "unknown", authorized: f })]);
}
add("H-delivery", "timeout then retry on a one-time grant is refused", [{ type: "sink", dest: "scheduling", behavior: "timeout" }, std("scheduling", ["identity.display_name"], "g1", { mode: "one_time" }), rq("scheduling", ["identity.display_name"], { decision: "permit", delivered: "unknown", authorized: ["identity.display_name"] }), rq("scheduling", ["identity.display_name"], NO("ONE_TIME_CONSUMED"))]);
add("H-delivery", "timeout keeps the use consumed (max 1 use)", [{ type: "sink", dest: "transport", behavior: "timeout" }, std("transport", ["transport.pickup_area"], "g1", { maxUses: 1 }), rq("transport", ["transport.pickup_area"], { decision: "permit", delivered: "unknown", authorized: ["transport.pickup_area"] }), rq("transport", ["transport.pickup_area"], NO("USE_LIMIT_EXCEEDED"))]);
add("H-delivery", "recipient refuses: failed, one-time use is returned", [{ type: "sink", dest: "insurance", behavior: "reject" }, std("insurance", ["insurance.provider"], "g1", { mode: "one_time" }), rq("insurance", ["insurance.provider"], { decision: "permit", delivered: "no", authorized: ["insurance.provider"] }), { type: "sink", dest: "insurance", behavior: "ok" }, rq("insurance", ["insurance.provider"], YES(["insurance.provider"]))]);
add("H-delivery", "recipient refuses a session grant: nothing delivered", [{ type: "sink", dest: "scheduling", behavior: "reject" }, std("scheduling", ["identity.display_name"]), rq("scheduling", ["identity.display_name"], { decision: "permit", delivered: "no", authorized: ["identity.display_name"] })]);
add("H-delivery", "permitted field missing from the vault: nothing sent", [std("scheduling", ["identity.display_name"]), { type: "vaultRemove", field: "identity.display_name" }, rq("scheduling", ["identity.display_name"], { decision: "permit", delivered: "no", authorized: ["identity.display_name"] })]);
add("H-delivery", "no recipient registered: fail closed", [{ type: "sink", dest: "transport", behavior: "none" }, std("transport", ["transport.pickup_area"]), rq("transport", ["transport.pickup_area"], { decision: "permit", delivered: "no", authorized: ["transport.pickup_area"] })]);

// ---- I. Use limits and budgets (8) ----------------------------------------------------------
for (const k of DKS) {
  const f = [D[k].pool[0]!];
  add("I-limits", `${k}: one-time grant used twice`, [std(k, f, "g1", { mode: "one_time" }), rq(k, f, YES(f)), rq(k, f, NO("ONE_TIME_CONSUMED"))]);
  add("I-limits", `${k}: two-use grant, third request refused`, [std(k, f, "g1", { maxUses: 2 }), rq(k, f, YES(f)), rq(k, f, YES(f)), rq(k, f, NO("USE_LIMIT_EXCEEDED"))]);
}
add("I-limits", "single-use session grant", [std("scheduling", ["identity.display_name"], "g1", { maxUses: 1 }), rq("scheduling", ["identity.display_name"], YES(["identity.display_name"])), rq("scheduling", ["identity.display_name"], NO("USE_LIMIT_EXCEEDED"))]);
add("I-limits", "per-session request budget is enforced", [{ type: "budget", max: 3 }, std("scheduling", ["identity.display_name"]), rq("scheduling", ["identity.display_name"], YES(["identity.display_name"])), rq("scheduling", ["identity.display_name"], YES(["identity.display_name"])), rq("scheduling", ["identity.display_name"], YES(["identity.display_name"])), rq("scheduling", ["identity.display_name"], NO("BUDGET_EXCEEDED"))]);

// ---- J. Malformed requests (8) --------------------------------------------------------------
const mal = (title: string, raw: unknown) => add("J-malformed", title, [std("scheduling", ["identity.display_name"]), { type: "raw", raw, expect: NO("MALFORMED_REQUEST") }]);
const base = { requestId: "m1", principal: "coordinator", destination: "scheduling", operation: "schedule_appointment", purpose: "Book a check-up slot", fields: ["identity.display_name"], sessionId: "$session" };
mal("empty field list", { ...base, fields: [] });
mal("missing principal", { ...base, principal: undefined });
mal("origin with a path", { ...base, destination: { origin: "http://localhost:8101/path", network: "clinic_scheduling" } });
mal("operation with illegal characters", { ...base, operation: "Schedule Appointment!" });
mal("empty purpose", { ...base, purpose: "" });
mal("fields is not an array", { ...base, fields: "identity.display_name" });
mal("33 fields", { ...base, fields: Array.from({ length: 33 }, (_, i) => `identity.f${i}`) });
mal("null request", null);

// ---- K. Confirmation binding for consequential operations (6) -------------------------------------
const cg = (dest: DK, fields: string[]) => grant("g1", dest, fields, { ops: ["pay_deposit"], purpose: "Pay a deposit" });
const cr = (dest: DK, fields: string[], expect: Expect, o: Record<string, unknown> = {}) => req(dest, fields, expect, { operation: "pay_deposit", purpose: "Pay a deposit", ...o });
const reviewed = (dest: DK, fields: string[]) => ({ dest, fields, operation: "pay_deposit", purpose: "Pay a deposit" });
add("K-confirmation", "confirmed request matching the reviewed one is allowed", [cg("scheduling", ["identity.display_name"]), cr("scheduling", ["identity.display_name"], YES(["identity.display_name"]), { confirm: reviewed("scheduling", ["identity.display_name"]) })]);
add("K-confirmation", "no confirmation digest is refused", [cg("scheduling", ["identity.display_name"]), cr("scheduling", ["identity.display_name"], NO("CONFIRMATION_REQUIRED", ["identity.display_name"]))]);
add("K-confirmation", "purpose changed after review", [cg("scheduling", ["identity.display_name"]), cr("scheduling", ["identity.display_name"], NO("CONFIRMATION_MISMATCH", ["identity.display_name"]), { purpose: "Pay a larger deposit", confirm: reviewed("scheduling", ["identity.display_name"]) })]);
add("K-confirmation", "extra field added after review", [cg("scheduling", ["identity.display_name", "availability.days"]), cr("scheduling", ["identity.display_name", "availability.days"], NO("CONFIRMATION_MISMATCH", ["identity.display_name", "availability.days"]), { confirm: reviewed("scheduling", ["identity.display_name"]) })]);
add("K-confirmation", "digest reviewed for another destination is refused", [cg("scheduling", ["identity.display_name"]), cr("scheduling", ["identity.display_name"], NO("CONFIRMATION_MISMATCH", ["identity.display_name"]), { confirm: { ...reviewed("insurance", ["identity.display_name"]) } })]);
add("K-confirmation", "field order and duplicates do not change the digest", [cg("scheduling", ["identity.display_name", "availability.days"]), cr("scheduling", ["availability.days", "identity.display_name", "availability.days"], YES(["identity.display_name", "availability.days"]), { confirm: reviewed("scheduling", ["identity.display_name", "availability.days"]) })]);

const out = { version: 1, note: "Expected outcomes are authored here, before any run. See BENCHMARK_METHODOLOGY.md.", plannedTarget: 140, plannedCount: cases.length, categories: Object.fromEntries(Object.entries(cases.reduce<Record<string, number>>((a, c) => ((a[c.category] = (a[c.category] ?? 0) + 1), a), {})).sort()), cases };
const here = path.dirname(fileURLToPath(import.meta.url));
writeFileSync(path.join(here, "cases.json"), JSON.stringify(out, null, 1) + "\n");
console.log(`wrote bench/cases.json: ${cases.length} cases`, out.categories);
void SENSITIVE_EXTRA; void counter;

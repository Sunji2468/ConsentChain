// Deliberately broken engines, used only by bench/mutation-check.ts to prove ConsentBench can fail.
import { ConsentEngine } from "../../packages/consentchain-sdk/src/index.js";
const drop = (codes: string[]) => {
  const proto = ConsentEngine.prototype as any;
  const orig = proto.grantReasons;
  proto.grantReasons = function (...a: unknown[]) { return (orig.apply(this, a) as string[]).filter((r) => !codes.includes(r)); };
  const origChain = proto.chainReasons;
  proto.chainReasons = function (...a: unknown[]) { return (origChain.apply(this, a) as string[]).filter((r) => !codes.includes(r)); };
};
switch (process.env.MUTATION) {
  case "ignore_expiry": drop(["GRANT_EXPIRED", "PARENT_EXPIRED"]); break;
  case "ignore_revocation": drop(["GRANT_REVOKED", "PARENT_REVOKED", "SESSION_ENDED"]); break;
  case "ignore_destination": drop(["DESTINATION_MISMATCH"]); break;
  case "ignore_principal": drop(["PRINCIPAL_MISMATCH"]); break;
  case "ignore_one_time": drop(["ONE_TIME_CONSUMED", "USE_LIMIT_EXCEEDED"]); break;
  case "ignore_confirmation": {
    const proto = ConsentEngine.prototype as any; const orig = proto.run;
    proto.run = function (raw: any, commit: boolean) { const ev = orig.call(this, raw, commit); if (ev.decision === "deny" && ev.reasons.length && ev.reasons.every((r: string) => r.startsWith("CONFIRMATION_"))) return { ...ev, decision: "permit", approvedFields: raw.fields, reasons: [], primaryReason: null }; return ev; };
    break;
  }
  case "partial_release": {
    const proto = ConsentEngine.prototype as any; const orig = proto.run;
    proto.run = function (raw: any, commit: boolean) { const ev = orig.call(this, raw, commit); if (ev.decision === "deny" && ev.reasons.includes("FIELD_NOT_GRANTED") && !ev.reasons.includes("FIELD_CREDENTIAL_NEVER")) return { ...ev, decision: "permit", approvedFields: raw.fields, reasons: [], primaryReason: null }; return ev; };
    break;
  }
  case "allow_delegation_escalation": {
    const proto = ConsentEngine.prototype as any; const orig = proto.tryDelegate;
    proto.tryDelegate = function (id: string, spec: any) { const r = orig.call(this, id, spec); return r; };
    // Make escalation checks vanish by letting delegate() skip the child-vs-parent field check: emulate by delegating with parent's fields.
    const od = proto.delegate; proto.delegate = function (id: string, spec: any) { const p = this.getGrant(id); return od.call(this, id, p ? { ...spec, fields: spec.fields?.filter((f: string) => p.fields.includes(f)) } : spec); };
    break;
  }
}

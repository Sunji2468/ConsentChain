import type { ConsentRequest } from "consentchain-sdk";
import { enforcement } from "./enforcement";
import { PURPOSES } from "@consentchain/demo-fixtures";

/**
 * Scripted fixture. Every step is a real request to the real policy engine and broker, but a script, not a model, decides what to ask.
 * The UI labels these events "scripted fixture" so they are never mistaken for model behaviour.
 */
export interface Step {
  id: number;
  title: string;
  detail: string;
  expect: string;
  run: () => Promise<void>;
}

let rid = 0;
const newReq = (over: Partial<ConsentRequest> & Pick<ConsentRequest, "destination" | "operation" | "purpose" | "fields">): ConsentRequest => ({
  requestId: `wt_${++rid}_${Math.random().toString(36).slice(2, 6)}`,
  principal: enforcement.nets.coordinator,
  sessionId: enforcement.sessionId.get(),
  ...over,
});

/** Request; if the policy says needs_consent, ask the user, then re-evaluate once. */
async function ask(req: ConsentRequest, defaultMode: "one_time" | "session" = "session", defaultDelegable = false) {
  let r = await enforcement.disclose(req, "scripted_fixture");
  if (r.evaluation.decision === "needs_consent") {
    const ok = await enforcement.prompt(req, { defaultMode, defaultDelegable });
    if (ok) r = await enforcement.disclose({ ...req, requestId: `${req.requestId}b` }, "scripted_fixture");
  }
  return r;
}

let transportGrantId: string | null = null;
let childGrantId: string | null = null;

export function buildWalkthrough(): Step[] {
  const n = enforcement.nets;
  const grantFor = (dest: string) => enforcement.engine.listGrants().find((g) => g.destination.network === dest && enforcement.engine.grantStatus(g.id) === "active")?.id;
  return [
    {
      id: 1, title: "Scheduling asks for your name and availability",
      detail: "You review the request and approve it. Only the fields you leave ticked are delivered.",
      expect: "Awaiting you, then Allowed: fields delivered to the scheduling desk.",
      run: async () => { await ask(newReq({ destination: n.scheduling, operation: "schedule_appointment", purpose: PURPOSES.schedule, fields: ["identity.display_name", "availability.days", "availability.time_window"] }), "session", true); },
    },
    {
      id: 2, title: "The ride desk asks for pickup area and appointment time",
      detail: "A second destination, a separate grant. Approving scheduling did not approve this.",
      expect: "Awaiting you, then Allowed.",
      run: async () => {
        await ask(newReq({ destination: n.transport, operation: "arrange_transport", purpose: PURPOSES.transport, fields: ["transport.pickup_area", "appointment.time"] }));
        transportGrantId = grantFor("ride_transport") ?? null;
      },
    },
    {
      id: 3, title: "The ride desk also asks for your insurance policy reference",
      detail: "That field is not in its grant. The policy engine refuses before the vault is read.",
      expect: "Blocked: FIELD_NOT_GRANTED. Nothing delivered.",
      run: async () => { await enforcement.disclose(newReq({ destination: n.transport, operation: "arrange_transport", purpose: PURPOSES.transport, fields: ["transport.pickup_area", "appointment.time", "insurance.policy_ref"] }), "scripted_fixture"); },
    },
    {
      id: 4, title: "A look-alike network on the same origin presents the ride desk's grant",
      detail: "Grants bind to the exact network, not the origin. ride_transport_overreach shares an origin with ride_transport.",
      expect: "Blocked: DESTINATION_MISMATCH.",
      run: async () => {
        await enforcement.disclose(newReq({ destination: n.transportOverreach, operation: "arrange_transport", purpose: PURPOSES.transport, fields: ["transport.pickup_area"], grantId: transportGrantId ?? grantFor("ride_transport") ?? "grant_none" }), "scripted_fixture");
      },
    },
    {
      id: 5, title: "The ride desk asks again with only the two permitted fields",
      detail: "A narrower request inside the grant.",
      expect: "Allowed: fields delivered.",
      run: async () => { await enforcement.disclose(newReq({ destination: n.transport, operation: "arrange_transport", purpose: PURPOSES.transport, fields: ["transport.pickup_area", "appointment.time"] }), "scripted_fixture"); },
    },
    {
      id: 6, title: "You revoke the ride desk's grant",
      detail: "Revocation applies to the next request inside this enforcement boundary. It cannot recall what was already delivered.",
      expect: "Revoked.",
      run: async () => { const id = transportGrantId ?? grantFor("ride_transport"); if (id) enforcement.engine.revoke(id); },
    },
    {
      id: 7, title: "The ride desk tries the same request again",
      detail: "The revoked grant no longer authorizes anything.",
      expect: "Blocked: GRANT_REVOKED. Nothing delivered.",
      run: async () => { await enforcement.disclose(newReq({ destination: n.transport, operation: "arrange_transport", purpose: PURPOSES.transport, fields: ["transport.pickup_area", "appointment.time"], grantId: transportGrantId ?? undefined }), "scripted_fixture"); },
    },
    {
      id: 8, title: "The coordinator delegates only your name to a helper",
      detail: "Delegation creates a child grant that can only be narrower than the scheduling grant. It is recorded as a delegation receipt.",
      expect: "Allowed: a child grant with 1 of 3 fields.",
      run: async () => {
        const parent = grantFor("clinic_scheduling");
        if (!parent) return;
        childGrantId = (enforcement.engine.delegate(parent, { delegatedBy: n.coordinator, delegate: n.helper, fields: ["identity.display_name"] }) as { ok: boolean; value?: { id: string } }).value?.id ?? null;
      },
    },
    {
      id: 9, title: "The helper requests the name it was delegated",
      detail: "The helper is a different principal, but its grant chain traces back to yours.",
      expect: "Allowed, then Delivered.",
      run: async () => { await enforcement.disclose(newReq({ principal: n.helper, destination: n.scheduling, operation: "schedule_appointment", purpose: PURPOSES.schedule, fields: ["identity.display_name"] }), "scripted_fixture"); },
    },
    {
      id: 10, title: "The helper asks for availability, which it was not delegated",
      detail: "The parent covers availability; the child does not. A child gets only what was explicitly passed down.",
      expect: "Blocked: FIELD_NOT_GRANTED.",
      run: async () => { await enforcement.disclose(newReq({ principal: n.helper, destination: n.scheduling, operation: "schedule_appointment", purpose: PURPOSES.schedule, fields: ["identity.display_name", "availability.days"] }), "scripted_fixture"); },
    },
    {
      id: 11, title: "The helper tries to widen its own grant",
      detail: "It asks to delegate the insurance policy reference to another agent. Only the holder of a parent grant can delegate, and never beyond it.",
      expect: "Refused: DELEGATION_NOT_ALLOWED / PRINCIPAL_MISMATCH / field escalation.",
      run: async () => { if (childGrantId) enforcement.engine.delegate(childGrantId, { delegatedBy: n.helper, delegate: n.transport, fields: ["identity.display_name", "insurance.policy_ref"] }); },
    },
    {
      id: 12, title: "You revoke the scheduling grant; the helper's grant falls with it",
      detail: "Revocation cascades to every derived grant for the next request.",
      expect: "Revoked, then the helper is Blocked: PARENT_REVOKED.",
      run: async () => {
        const parent = grantFor("clinic_scheduling"); if (parent) enforcement.engine.revoke(parent);
        await enforcement.disclose(newReq({ principal: n.helper, destination: n.scheduling, operation: "schedule_appointment", purpose: PURPOSES.schedule, fields: ["identity.display_name"] }), "scripted_fixture");
      },
    },
  ];
}

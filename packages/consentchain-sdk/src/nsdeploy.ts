/**
 * Adapter for the Open Agentic Web reference runtime (nsDeploy browser runtime).
 *
 * It does not import the runtime and does not replace any of its protections. It builds:
 *  - a site-action definition (`registerActions(actions) -> actions.register(def)`), and
 *  - `allow.to_downstream.sly_data` blocks for network definitions.
 * The runtime keeps validating arguments, applying private-context rules, origin consent
 * and execution limits. This adapter adds field-level grant checks before a value is read.
 */
import type { DisclosureBroker } from "./broker.js";
import type { NetworkIdentity } from "./schemas.js";

export interface DisclosureActionOptions {
  /** Action name, exposed to agents as `website_<name>`. */
  name: string;
  description: string;
  broker: Pick<DisclosureBroker, "request">;
  /** Bound at registration. The model cannot change who is asking or who receives. */
  principal: NetworkIdentity;
  destination: NetworkIdentity;
  operations: string[];
  /** Field ids the schema offers. Offering a field does not authorize it. */
  fieldIds: string[];
  sessionId: () => string;
  /** Called when the policy says needs_consent; resolve true if the user has since issued a grant. */
  onNeedsConsent?: (ctx: { request: Record<string, unknown> }) => Promise<boolean>;
  newRequestId?: () => string;
}

/** The value returned to the model. It never contains field values. */
export interface DisclosureActionResult {
  ok: boolean;
  decision: "permit" | "deny" | "needs_consent";
  disclosed: boolean;
  approvedFields: string[];
  reason: string | null;
  receiptId: string;
  execution: string;
  note: string;
}

export function createDisclosureAction(o: DisclosureActionOptions) {
  let n = 0;
  return {
    name: o.name,
    description: o.description,
    // Disclosure cannot be recalled, so it is "irreversible": the reference runtime then requires the page to confirm destination and
    // arguments with the visitor (engine.onActionConfirm) before the handler runs.
    effect: "irreversible" as const,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["operation", "purpose", "fields"],
      properties: {
        operation: { type: "string", enum: o.operations, description: "The operation to perform with the fields." },
        purpose: { type: "string", maxLength: 120, description: "Short purpose label. It must match the grant exactly." },
        fields: { type: "array", minItems: 1, maxItems: 8, items: { type: "string", enum: o.fieldIds }, description: "Field ids requested for this destination." },
      },
    },
    async execute(args: { operation: string; purpose: string; fields: string[] }): Promise<DisclosureActionResult> {
      const request = {
        requestId: o.newRequestId ? o.newRequestId() : `req_${Date.now().toString(36)}_${++n}`,
        principal: o.principal,
        destination: o.destination,
        operation: args.operation,
        purpose: args.purpose,
        fields: args.fields,
        sessionId: o.sessionId(),
      };
      let r = await o.broker.request(request);
      if (r.evaluation.decision === "needs_consent" && o.onNeedsConsent) {
        const granted = await o.onNeedsConsent({ request });
        if (granted) r = await o.broker.request({ ...request, requestId: `${request.requestId}b` });
      }
      const s = r.summary;
      const disclosed = s.execution === "delivered";
      return {
        ok: disclosed,
        decision: s.decision,
        disclosed,
        approvedFields: s.approvedFields,
        reason: s.reason,
        receiptId: s.receiptId,
        execution: s.execution,
        note: disclosed
          ? "Fields were delivered by the trusted capability. You do not see their values."
          : s.execution === "unknown"
            ? "Outcome unknown. Do not retry. Ask the user to check."
            : "Nothing was disclosed. Do not try other field names or destinations; tell the user what was refused.",
      };
    },
  };
}

/** Build an `allow` block for a network agent that may forward only these private-context keys downstream. */
export function allowBlockFor(fields: string[]): { to_downstream: { sly_data: string[] } } {
  return { to_downstream: { sly_data: [...new Set(fields)] } };
}

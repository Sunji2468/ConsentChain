import { REASONS, type ReasonCode } from "consentchain-sdk";

/** Plain-language remedies for refused delegations and requests. The rule text itself comes from the SDK. */
const HELP: Partial<Record<ReasonCode, string>> = {
  DELEGATION_NOT_ALLOWED: "The user did not allow delegation on this grant. Ask for a new grant that allows it.",
  DELEGATION_DEPTH_EXCEEDED: "The chain is already as long as the grant allows.",
  DELEGATION_DESTINATION_NOT_ALLOWED: "Child grants stay on the parent's destination unless the parent lists other networks.",
  DELEGATION_ESCALATION_FIELDS: "Remove the fields the parent does not cover.",
  DELEGATION_ESCALATION_OPERATIONS: "A child can only perform operations the parent can.",
  DELEGATION_ESCALATION_EXPIRY: "Choose an expiry no later than the parent's.",
  DELEGATION_ESCALATION_USES: "Choose a use limit no higher than what the parent has left.",
  DELEGATION_ESCALATION_RULES: "A child cannot be given more delegation power than its parent has left.",
  DELEGATION_CYCLE: "That network already appears earlier in the chain.",
  PRINCIPAL_MISMATCH: "Only the network that holds a grant can delegate it.",
  PARENT_REVOKED: "The parent grant was revoked, so nothing derived from it works.",
  PARENT_EXPIRED: "The parent grant expired, so nothing derived from it works.",
  FIELD_CREDENTIAL_NEVER: "Credentials are never released or delegated.",
  FIELD_NOT_GRANTED: "Ask the user for a grant that includes this field.",
};
export const explain = (code: string) => ({ rule: REASONS[code as ReasonCode] ?? code, help: HELP[code as ReasonCode] ?? "" });

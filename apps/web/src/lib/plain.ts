import { FRIENDLY_NAMES } from "@consentchain/demo-fixtures";
import { fieldLabel } from "./fields";

export const friendly = (network: string) => FRIENDLY_NAMES[network] ?? network;
export const list = (items: string[]) => (items.length <= 1 ? items.join("") : items.length === 2 ? `${items[0]} and ${items[1]}` : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);
/** "Clinic scheduling desk wants your display name and available days so it can book a check-up slot." */
export function describeRequest(who: string, fields: string[], purpose: string) {
  const p = purpose.charAt(0).toLowerCase() + purpose.slice(1);
  return `${friendly(who)} wants your ${list(fields.map((f) => fieldLabel(f).toLowerCase()))} to ${p}.`;
}
export const durationWords = (mode: string, minutes?: number) => mode === "one_time" ? "used once, then it ends" : mode === "session" ? "until you end this session" : `for ${minutes ?? 15} minutes`;

import { REASONS, type ReasonCode } from "consentchain-sdk";
import type { FlowEvent } from "../core/flow";
/** One plain sentence for an event, written from its recorded fields (never from values). */
export function plainEvent(e: FlowEvent): string {
  const to = e.to ? friendly(e.to.network) : "an agent";
  const fields = list((e.approvedFields?.length ? e.approvedFields : e.fields ?? []).map((f) => fieldLabel(f).toLowerCase()));
  if (e.kind === "delegation") return `${friendly(e.from?.network ?? "Your assistant")} passed part of a permission to ${to}: ${fields}.`;
  if (e.kind === "delegation_refused") return `${to} was refused a wider permission (${REASONS[(e.reasons?.[0] ?? "DELEGATION_NOT_ALLOWED") as ReasonCode] ?? "not allowed"})`;
  switch (e.status) {
    case "delivered": return `${to} received your ${fields}.`;
    case "approved": return e.requestId ? `Your rules allowed sending ${fields} to ${to}.` : `You allowed ${to} to receive ${fields}.`;
    case "requested": return `${friendly(e.from?.network ?? "An agent")} asked ${to} for ${fields}.`;
    case "denied": return e.requestId ? `${to} was refused ${fields}. ${REASONS[(e.reasons?.[0] ?? "NO_GRANT") as ReasonCode] ?? "Not allowed."}` : e.summary.replace(/[a-z]+(_[a-z]+)+/g, (m) => friendly(m));
    case "revoked": return e.requestId ? `A request to ${to} was refused because the permission had ended.` : "You ended a permission. Future requests under it are refused.";
    case "expired": return `A request to ${to} was refused because the permission had expired.`;
    case "awaiting": return `${to} is waiting for your decision on ${fields}.`;
    default: return e.summary.replace(/[a-z]+(_[a-z]+)+/g, (m) => friendly(m));
  }
}

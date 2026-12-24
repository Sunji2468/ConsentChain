import { idKey, type NetworkIdentity } from "consentchain-sdk";
import type { EventStatus, FlowEvent } from "./flow";

export const DEST_STATES: EventStatus[] = ["requested", "approved", "delivered", "denied", "awaiting", "expired", "revoked"];

export interface DestState {
  key: string;
  status: EventStatus | "none";
  count: number;
  allowed: number;
  blocked: number;
  delivered: number;
  last?: FlowEvent;
}

/** Per-destination state, derived only from recorded events. No event, no connection state. */
export function destState(events: readonly FlowEvent[], net: NetworkIdentity): DestState {
  const key = idKey(net);
  const s: DestState = { key, status: "none", count: 0, allowed: 0, blocked: 0, delivered: 0 };
  for (const e of events) {
    if (!e.to || idKey(e.to) !== key || !DEST_STATES.includes(e.status)) continue;
    // Grant issuance and similar events have no request id: they never drive a connection state, except a revocation or a pending prompt.
    if (!e.requestId && e.status !== "revoked" && e.status !== "awaiting") continue;
    s.last = e; s.status = e.status;
    if (!e.requestId) continue;
    if (e.status === "requested") s.count++;
    if (e.status === "approved") s.allowed++;
    if (e.status === "delivered") s.delivered++;
    if (e.status === "denied" || e.status === "expired" || e.status === "revoked") s.blocked++;
  }
  return s;
}

export interface RequestGroup {
  id: string;
  requestId?: string;
  events: FlowEvent[];
  /** The last state this request reached. */
  final: FlowEvent;
  to?: NetworkIdentity;
}

/** Group the requested / decision / delivered events of one request; other events stand alone. */
export function groupRequests(events: readonly FlowEvent[]): RequestGroup[] {
  const out: RequestGroup[] = [];
  const byReq = new Map<string, RequestGroup>();
  for (const e of events) {
    if (e.requestId && ["requested", "approved", "delivered", "denied", "expired", "revoked", "info"].includes(e.status)) {
      let g = byReq.get(e.requestId);
      if (!g) { g = { id: e.id, requestId: e.requestId, events: [], final: e, to: e.to }; byReq.set(e.requestId, g); out.push(g); }
      g.events.push(e); g.final = e;
    } else {
      out.push({ id: e.id, events: [e], final: e, to: e.to });
    }
  }
  return out;
}

export const STATE_WORD: Record<EventStatus | "none", string> = {
  none: "No request", requested: "Requested", approved: "Allowed", delivered: "Delivered", denied: "Blocked",
  awaiting: "Awaiting you", expired: "Expired", revoked: "Revoked", info: "Recorded",
};

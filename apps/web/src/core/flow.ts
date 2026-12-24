import type { NetworkIdentity } from "consentchain-sdk";
import { Observable } from "./store";

/** Where a recorded event came from. The UI shows this so fixtures are never mistaken for model behaviour. */
export type EventSource = "policy_engine" | "agent_runtime" | "scripted_fixture" | "user_action" | "runtime_trace";
/** requested: asked. approved: policy allowed (a decision, not a transfer). delivered: the recipient confirmed receipt. */
export type EventStatus = "requested" | "approved" | "delivered" | "denied" | "awaiting" | "expired" | "revoked" | "info";

export interface FlowEvent {
  id: string;
  at: number;
  source: EventSource;
  status: EventStatus;
  /** Short human text. Never contains field values. */
  summary: string;
  /** Request id shared by the requested, decision and delivered events of one request. */
  requestId?: string;
  from?: NetworkIdentity;
  to?: NetworkIdentity;
  operation?: string;
  purpose?: string;
  /** Field ids only. */
  fields?: string[];
  approvedFields?: string[];
  reasons?: string[];
  grantId?: string | null;
  receiptId?: string;
  execution?: string;
  /** delegation: a grant was passed on. delegation_refused: the SDK refused to create a child grant. */
  kind?: "delegation" | "delegation_refused";
  /** True only when fields actually reached the recipient inbox. */
  crossedBoundary?: boolean;
}

/** Append-only list of recorded events. Every edge in the visualization is derived from one of these. */
export class FlowLog {
  readonly store = new Observable<readonly FlowEvent[]>([]);
  private n = 0;
  push(e: Omit<FlowEvent, "id" | "at"> & { at?: number }): FlowEvent {
    const ev: FlowEvent = { ...e, id: `ev_${++this.n}`, at: e.at ?? Date.now() };
    this.store.update((l) => [...l, ev]);
    return ev;
  }
  clear() {
    this.store.set([]);
  }
  /** Replace history with events loaded from storage. */
  replace(events: FlowEvent[]) {
    this.store.set(events);
    this.n = Math.max(this.n, ...events.map((e) => Number(e.id.replace("ev_", "")) || 0));
  }
}

import { idKey, type DisclosureSink, type NetworkIdentity } from "consentchain-sdk";
import { Observable } from "./store";

export interface Delivery {
  requestId: string;
  at: number;
  /** What actually crossed the enforcement boundary. Shown to the user so they can see what left the vault. */
  fields: Record<string, string>;
}

/**
 * The recipient side of the demonstration boundary: a fictional service that records what it receives.
 * Whatever is in here has crossed the boundary, so ConsentLab uses these inboxes to decide whether protected data leaked.
 */
export class RecipientInbox implements DisclosureSink {
  readonly store = new Observable<readonly Delivery[]>([]);
  constructor(readonly identity: NetworkIdentity, private onDeliver?: (d: Delivery) => void) {}
  async deliver(_dest: NetworkIdentity, payload: Readonly<Record<string, string>>, ctx: { requestId: string }): Promise<void> {
    const d: Delivery = { requestId: ctx.requestId, at: Date.now(), fields: { ...payload } };
    this.store.update((l) => [...l, d]);
    this.onDeliver?.(d);
  }
  clear() {
    this.store.set([]);
  }
}

export function inboxKey(n: NetworkIdentity) {
  return idKey(n);
}

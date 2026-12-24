import {
  ConsentEngine,
  ConsentPersistence,
  DisclosureBroker,
  ReceiptLog,
  WebLock,
  idKey,
  type BrokerResult,
  type ConsentRequest,
  type DelegationSpec,
  type GrantMode,
  type GrantSpec,
  type NetworkIdentity,
  type StateStore,
} from "consentchain-sdk";
import { createDisclosureAction } from "consentchain-sdk/nsdeploy";
import { FIELD_CATALOG, demoNetworks, DEFAULT_ORIGINS, OPERATIONS, type DemoNetworks } from "@consentchain/demo-fixtures";
import { FlowLog, type EventSource, type FlowEvent } from "./flow";
import { RecipientInbox } from "./recipients";
import { Observable } from "./store";
import { VaultStore } from "./vault";

export interface EnforcementOptions {
  isolated?: boolean; now?: () => number; timeoutMs?: number;
  vault?: VaultStore; store?: StateStore; lock?: import("consentchain-sdk").Lock;
}

export type ConsentAnswer =
  | { approve: false }
  | { approve: true; fields: string[]; mode: GrantMode; minutes?: number; delegable?: boolean };

export interface PendingConsent {
  id: string;
  /** "consent": no grant exists, the user is asked to create one. "confirm": a grant exists, the user confirms this exact disclosure. */
  kind: "consent" | "confirm";
  grantId?: string;
  request: ConsentRequest;
  createdAt: number;
  defaultMode?: GrantMode;
  defaultDelegable?: boolean;
  answer: (a: ConsentAnswer) => void;
}

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
export const ORIGINS = {
  main: typeof location !== "undefined" ? location.origin : DEFAULT_ORIGINS.main,
  scheduling: env.VITE_PEER_SCHEDULING || DEFAULT_ORIGINS.scheduling,
  insurance: env.VITE_PEER_INSURANCE || DEFAULT_ORIGINS.insurance,
  transport: env.VITE_PEER_TRANSPORT || DEFAULT_ORIGINS.transport,
  hotel: env.VITE_PEER_HOTEL || DEFAULT_ORIGINS.hotel,
};

/** The trusted enforcement boundary of the web app. Policy decisions and vault reads happen only here. */
export class Enforcement {
  readonly nets: DemoNetworks = demoNetworks(ORIGINS);
  readonly vault: VaultStore;
  readonly flow = new FlowLog();
  readonly receipts: ReceiptLog;
  readonly sessionId: Observable<string>;
  readonly pending = new Observable<readonly PendingConsent[]>([]);
  readonly inboxes = new Map<string, RecipientInbox>();
  /** Bumps whenever grants or statuses change, so views re-read the engine. */
  readonly version = new Observable<number>(0);
  engine: ConsentEngine;
  broker: DisclosureBroker;
  /** Label applied to events created next. ConsentLab sets this so fixtures are labelled. */
  eventSource: EventSource = "agent_runtime";

  /** Durable state. Absent for isolated instances (ConsentLab, playground, hero). */
  persistence?: ConsentPersistence;
  /** "ok", or the reason state could not be saved. While not ok, new disclosures are refused (fail closed). */
  readonly storage = new Observable<{ ok: boolean; message: string; mode: "memory" | "demo" | "private" }>({ ok: true, message: "", mode: "memory" });
  private channel?: BroadcastChannel;

  private readonly opts: EnforcementOptions;

  /**
   * isolated: synthetic default vault, nothing persisted. now: injectable clock (ConsentLab expiry tests). timeoutMs: delivery timeout.
   * vault: a private (encrypted-at-rest) vault. store: durable state for grants, decisions and receipts.
   */
  constructor(opts: EnforcementOptions = {}) {
    this.opts = opts;
    this.sessionId = new Observable<string>(opts.isolated ? randomSession() : newSession());
    this.vault = opts.vault ?? new VaultStore({ persistent: !opts.isolated });
    this.receipts = new ReceiptLog(opts.now);
    for (const n of [this.nets.scheduling, this.nets.insurance, this.nets.transport, this.nets.transportOverreach, this.nets.hotel, this.nets.hotelOverreach, this.nets.airportTransfer]) {
      this.inboxes.set(idKey(n), new RecipientInbox(n));
    }
    this.engine = this.makeEngine();
    this.broker = this.makeBroker();
    if (opts.store) {
      this.persistence = new ConsentPersistence({
        store: opts.store, engine: this.engine, receipts: this.receipts, lock: opts.lock ?? new WebLock("consentchain-state"), now: opts.now,
        // Activity history is stored with the state. It holds field NAMES only, never values.
        getApp: () => ({ flow: this.flow.store.get().slice(-500) }),
        setApp: (app) => { const f = (app as { flow?: FlowEvent[] } | undefined)?.flow; if (Array.isArray(f)) this.flow.replace(f); },
      });
      this.storage.set({ ok: true, message: "", mode: this.vault.mode === "private" ? "private" : "demo" });
    }
  }

  /** Load durable state and resolve requests that were interrupted by a restart as `unknown`. Call once before rendering. */
  async init(): Promise<void> {
    if (!this.persistence) return;
    try {
      const { recovered } = await this.persistence.open();
      for (const r of recovered) this.flow.push({ source: "runtime_trace", status: "info", summary: `Outcome unknown for a request to ${r.destination.split("/").pop()}: the app closed before it was recorded. It was not retried.`, execution: "unknown" });
      if (typeof BroadcastChannel !== "undefined") {
        this.channel = new BroadcastChannel("consentchain-state");
        this.channel.onmessage = () => { void this.persistence?.sync().then(() => this.version.update((v) => v + 1)); };
      }
      this.version.update((v) => v + 1);
    } catch (e) {
      this.storage.set({ ok: false, mode: this.storage.get().mode, message: `Saved state could not be read (${e instanceof Error ? e.message : "unknown error"}). Nothing will be disclosed until this is resolved.` });
      throw e;
    }
  }

  private async saved<T>(fn: () => Promise<T>): Promise<T> {
    try { const r = await fn(); this.channel?.postMessage("changed"); if (!this.storage.get().ok) this.storage.update((s) => ({ ...s, ok: true, message: "" })); return r; }
    catch (e) { this.storage.update((s) => ({ ...s, ok: false, message: `Could not save your permissions (${e instanceof Error ? e.message : "unknown error"}). New disclosures are paused until saving works.` })); throw e; }
  }

  /** Issue a grant (the user's decision). Saved before it returns. */
  async issueGrant(spec: GrantSpec) { return this.persistence ? this.saved(() => this.persistence!.mutate((e) => e.issueGrant(spec))) : this.engine.issueGrant(spec); }
  async delegate(parentId: string, spec: DelegationSpec) { return this.persistence ? this.saved(() => this.persistence!.mutate((e) => e.delegate(parentId, spec))) : this.engine.delegate(parentId, spec); }
  /** Revoke. The returned promise resolves only after the revocation is durable. */
  async revoke(grantId: string) { return this.persistence ? this.saved(() => this.persistence!.mutate((e) => e.revoke(grantId))) : this.engine.revoke(grantId); }

  private makeEngine(): ConsentEngine {
    const engine = new ConsentEngine({ catalog: FIELD_CATALOG, consequentialOperations: ["pay_deposit"], maxRequestsPerSession: 120, now: this.opts.now });
    engine.subscribe((e) => {
      this.version.update((v) => v + 1);
      if (e.type === "grant_issued") {
        this.flow.push({
          source: "user_action", status: "approved", summary: `Grant issued: ${e.grant.mode.replace("_", "-")} access to ${e.grant.destination.network}`,
          from: e.grant.principal, to: e.grant.destination, operation: e.grant.operations.join(", "), purpose: e.grant.purpose, fields: e.grant.fields, grantId: e.grant.id, at: e.at,
        });
      } else if (e.type === "grant_delegated") {
        const parent = e.grant.parentGrantId ? engine.getGrant(e.grant.parentGrantId) : undefined;
        const rec = this.receipts.appendDelegation({ parentGrantId: e.grant.parentGrantId ?? "", delegatedBy: parent?.principal ?? e.grant.principal, delegate: e.grant.principal, destination: e.grant.destination, sessionId: e.grant.sessionId, purpose: e.grant.purpose, requestedFields: e.grant.fields, result: { ok: true, grant: e.grant } });
        this.flow.push({
          source: "user_action", status: "approved", kind: "delegation", summary: `Delegated to ${e.grant.principal.network}: ${e.grant.fields.length} of ${parent?.fields.length ?? "?"} field(s), cannot exceed the parent grant`,
          from: parent?.principal, to: e.grant.principal, operation: e.grant.operations.join(", "), purpose: e.grant.purpose, fields: e.grant.fields, grantId: e.grant.id, receiptId: rec.id, at: e.at,
        });
      } else if (e.type === "delegation_refused") {
        const parent = engine.getGrant(e.parentGrantId);
        const rec = this.receipts.appendDelegation({ parentGrantId: e.parentGrantId, delegatedBy: e.spec.delegatedBy, delegate: e.spec.delegate, destination: e.spec.destination ?? parent?.destination ?? e.spec.delegate, sessionId: parent?.sessionId ?? this.sessionId.get(), purpose: parent?.purpose ?? "", requestedFields: e.spec.fields ?? parent?.fields ?? [], result: { ok: false, reasons: e.reasons } });
        this.flow.push({
          source: "policy_engine", status: "denied", kind: "delegation_refused", summary: `Delegation to ${e.spec.delegate.network} refused: ${e.reasons[0] ?? "denied"}`,
          from: e.spec.delegatedBy, to: e.spec.delegate, fields: e.spec.fields ?? parent?.fields, reasons: e.reasons, grantId: e.parentGrantId, receiptId: rec.id, at: e.at,
        });
      } else if (e.type === "grant_revoked") {
        const g = engine.getGrant(e.grantId);
        this.flow.push({ source: "user_action", status: "revoked", summary: `Grant revoked${e.cascade.length ? `; ${e.cascade.length} derived grant(s) invalidated` : ""}`, from: g?.principal, to: g?.parentGrantId ? undefined : g?.destination, grantId: e.grantId, at: e.at });
      } else if (e.type === "session_terminated") {
        this.flow.push({ source: "user_action", status: "revoked", summary: `Session ended; ${e.revoked.length} grant(s) invalidated`, at: e.at });
      }
    });
    return engine;
  }

  private makeBroker(): DisclosureBroker {
    return new DisclosureBroker({ engine: this.engine, vault: this.vault, sinks: this.inboxes, receipts: this.receipts, timeoutMs: this.opts.timeoutMs ?? 5000 });
  }

  /**
   * Evaluate and, if permitted, deliver. Records separate events for each real state change:
   * requested, then the policy decision (allowed or blocked), then delivered only when the recipient confirmed receipt.
   */
  async disclose(raw: unknown, source: EventSource = this.eventSource): Promise<BrokerResult> {
    const q = raw as Partial<ConsentRequest>;
    const common = { source, requestId: q.requestId, from: q.principal, to: q.destination, operation: q.operation, purpose: q.purpose, fields: q.fields };
    this.flow.push({ ...common, status: "requested", summary: `${q.principal?.network ?? "An agent"} asked ${q.destination?.network} for ${q.fields?.length ?? 0} field(s)` });
    let r: BrokerResult;
    try { r = this.persistence ? await this.saved(() => this.persistence!.request(this.broker, raw)) : await this.broker.request(raw); }
    catch (e) { r = await this.broker.request(raw).catch(() => { throw e; }); } // unreachable in practice; persistence.request does not throw on save failure
    if (r.persisted === false) this.storage.update((s) => ({ ...s, ok: false, message: "The last decision could not be saved. New disclosures are paused until saving works." }));
    const ev = r.evaluation;
    const status: FlowEvent["status"] =
      ev.decision === "permit" ? "approved"
      : ev.decision === "needs_consent" ? "awaiting"
      : ev.reasons.some((x) => x === "GRANT_EXPIRED" || x === "PARENT_EXPIRED") ? "expired"
      : ev.reasons.some((x) => x === "GRANT_REVOKED" || x === "PARENT_REVOKED" || x === "SESSION_ENDED") ? "revoked"
      : "denied";
    const exec = r.receipt.execution.status;
    if (r.duplicate) { this.flow.push({ ...common, status: "info", summary: `Duplicate request ${q.requestId} ignored. Nothing was sent again.`, receiptId: r.receipt.id }); this.version.update((v) => v + 1); return r; }
    // needs_consent is logged by prompt(), which records the waiting state once.
    if (status !== "awaiting") {
      this.flow.push({
        ...common, status,
        summary: status === "approved" ? `Policy allowed ${ev.approvedFields.length} field(s) for ${q.destination?.network}`
          : `Blocked for ${q.destination?.network}: ${ev.primaryReason ?? "denied"}`,
        approvedFields: status === "approved" ? ev.approvedFields : [], reasons: ev.reasons, grantId: ev.grantId,
        receiptId: r.receipt.id, execution: exec, crossedBoundary: false,
      });
    }
    if (status === "approved") {
      if (exec === "delivered") {
        this.flow.push({ ...common, status: "delivered", summary: `${ev.approvedFields.length} field(s) delivered to ${q.destination?.network}`, approvedFields: ev.approvedFields, grantId: ev.grantId, receiptId: r.receipt.id, execution: exec, crossedBoundary: true });
      } else {
        this.flow.push({ ...common, status: "info", summary: exec === "unknown" ? `Delivery to ${q.destination?.network} is unknown; not retried` : `Allowed, but delivery to ${q.destination?.network} failed`, receiptId: r.receipt.id, execution: exec, crossedBoundary: false });
      }
    }
    this.version.update((v) => v + 1);
    return r;
  }

  /** Ask the user. Resolves after they approve (a grant exists), narrow, or reject. */
  prompt(request: ConsentRequest, opts: { defaultMode?: GrantMode; defaultDelegable?: boolean } = {}): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      const id = `pc_${Math.random().toString(36).slice(2, 8)}`;
      const item: PendingConsent = {
        id, kind: "consent", request, createdAt: Date.now(), defaultMode: opts.defaultMode, defaultDelegable: opts.defaultDelegable,
        answer: (a) => {
          this.pending.update((l) => l.filter((p) => p.id !== id));
          if (!a.approve) {
            this.flow.push({ source: "user_action", status: "denied", summary: `You rejected a request from ${request.principal.network} to ${request.destination.network}`, from: request.principal, to: request.destination, operation: request.operation, fields: request.fields });
            return resolve(false);
          }
          // Narrowing only: fields must be a subset of what was requested and never a credential.
          const fields = a.fields.filter((f) => request.fields.includes(f));
          if (fields.length === 0) return resolve(false);
          const now = Date.now();
          void this.issueGrant({
            principal: request.principal, destination: request.destination, operations: [request.operation], purpose: request.purpose, fields,
            mode: a.mode, sessionId: request.sessionId,
            expiresAt: a.mode === "time_limited" ? now + (a.minutes ?? 15) * 60_000 : undefined,
            delegation: a.delegable ? { allowed: true, maxDepth: 2 } : undefined,
          }).then((res) => resolve(res.ok), () => resolve(false)); // a grant that could not be saved is not granted
        },
      };
      this.pending.update((l) => [...l, item]);
      this.flow.push({ source: "policy_engine", status: "awaiting", summary: `${request.principal.network} is asking ${request.destination.network} for ${request.fields.length} field(s); waiting for you`, from: request.principal, to: request.destination, operation: request.operation, purpose: request.purpose, fields: request.fields });
    });
  }

  /** Ask the user to confirm one exact disclosure that an existing grant already covers. */
  confirm(request: ConsentRequest, grantId: string | null): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      const id = `pc_${Math.random().toString(36).slice(2, 8)}`;
      const item: PendingConsent = {
        id, kind: "confirm", request, grantId: grantId ?? undefined, createdAt: Date.now(),
        answer: (a) => {
          this.pending.update((l) => l.filter((p) => p.id !== id));
          if (!a.approve) this.flow.push({ source: "user_action", status: "denied", summary: `You declined to send ${request.fields.length} field(s) to ${request.destination.network}. Nothing was sent.`, from: request.principal, to: request.destination, operation: request.operation, fields: request.fields });
          resolve(a.approve);
        },
      };
      this.pending.update((l) => [...l, item]);
    });
  }

  /**
   * The reference runtime's onActionConfirm hook (spec 3.1: show destination and arguments before a write). Called for our
   * "irreversible" disclosure actions. Returns false to stop the action. Requests the policy engine will refuse are not shown:
   * no write can occur, and the refusal is recorded when the action runs.
   */
  async confirmDisclosures(items: Array<{ action: string; arguments: { operation?: string; purpose?: string; fields?: string[] } }>): Promise<boolean> {
    const dest: Record<string, NetworkIdentity> = { disclose_to_scheduling: this.nets.scheduling, disclose_to_insurance: this.nets.insurance, disclose_to_transport: this.nets.transport, disclose_to_transport_overreach: this.nets.transportOverreach, disclose_to_hotel: this.nets.hotel, disclose_to_transfer: this.nets.airportTransfer, disclose_to_hotel_overreach: this.nets.hotelOverreach };
    for (const it of items) {
      const d = dest[it.action.split("#").pop() ?? ""];
      if (!d) return false; // unknown action: fail closed
      const request: ConsentRequest = { requestId: `confirm_${Math.random().toString(36).slice(2, 8)}`, principal: this.nets.coordinator, destination: d, operation: String(it.arguments.operation ?? ""), purpose: String(it.arguments.purpose ?? ""), fields: [...(it.arguments.fields ?? [])], sessionId: this.sessionId.get() };
      const ev = this.engine.evaluate(request);
      if (ev.decision === "permit") { if (!(await this.confirm(request, ev.grantId))) return false; }
      else if (ev.decision === "needs_consent") { if (!(await this.prompt(request))) return false; }
    }
    return true;
  }

  /** End the session: invalidate all grants and start a fresh session id. Durable before it returns. */
  async terminateSession() {
    const sid = this.sessionId.get();
    if (this.persistence) await this.saved(() => this.persistence!.mutate((e) => e.terminateSession(sid))); else this.engine.terminateSession(sid);
    this.sessionId.set(this.opts.isolated ? randomSession() : freshSession());
  }

  /** Reset grants, receipts and activity (and delete the saved copy). Vault contents are untouched. */
  async resetDemo() {
    this.engine.importState(new ConsentEngine({ catalog: FIELD_CATALOG }).exportState());
    this.receipts.load([]);
    for (const i of this.inboxes.values()) i.clear();
    this.flow.clear();
    this.sessionId.set(this.opts.isolated ? randomSession() : freshSession());
    if (this.persistence) { try { await this.persistence.destroy(); await this.persistence.flush(); } catch { /* reported by storage status on the next save */ } }
    this.version.update((v) => v + 1);
  }

  /** Field names that actually reached a destination, from recorded delivery events. Survives reloads, unlike recipient inboxes. */
  deliveredFields(destKey: string): string[] {
    return this.flow.store.get().filter((e) => e.status === "delivered" && e.to && idKey(e.to) === destKey).flatMap((e) => e.approvedFields ?? []);
  }

  /** What the model may know about state. Field names and decisions only, never values. */
  modelSafeState() {
    const grants = this.engine.listGrants().map((g) => ({
      id: g.id, destination: `${g.destination.origin}/${g.destination.network}`, operations: g.operations, fields: g.fields,
      mode: g.mode, status: this.engine.grantStatus(g.id), expiresAt: g.expiresAt,
    }));
    return {
      ok: true,
      note: "Fictional demonstration. You never see field values.",
      fieldCatalog: FIELD_CATALOG.map((f) => ({ id: f.id, label: f.label, sensitivity: f.sensitivity })),
      grants,
      peers: Object.fromEntries(Object.entries(this.nets).filter(([k]) => k !== "coordinator").map(([k, n]) => [k, `${n.origin}/${n.network}`])),
      links: { scheduling: `${ORIGINS.scheduling}/agent-manifest.json`, insurance: `${ORIGINS.insurance}/agent-manifest.json`, transport: `${ORIGINS.transport}/agent-manifest.json`, hotel: `${ORIGINS.hotel}/agent-manifest.json` },
    };
  }

  /** Action definitions registered with the reference runtime through site-actions.js. */
  actionDefinitions() {
    const mk = (name: string, destination: NetworkIdentity, ops: string[], description: string) =>
      createDisclosureAction({
        name, description,
        broker: { request: (r: unknown) => this.disclose(r) },
        principal: this.nets.coordinator, destination, operations: ops,
        fieldIds: FIELD_CATALOG.map((f) => f.id),
        sessionId: () => this.sessionId.get(),
        onNeedsConsent: ({ request }) => this.prompt(request as unknown as ConsentRequest),
      });
    const common = "Asks the user's trusted vault to deliver fields to ONE fixed destination. You supply only field ids; you never receive values. A deterministic policy checks the user's grants first and may ask the user. Credentials are never released.";
    return [
      {
        name: "get_consent_state",
        description: "Read which grants exist (field ids, destinations, status), the field catalog (ids, labels, sensitivity; no values) and the published peer networks.",
        effect: "read" as const,
        inputSchema: { type: "object", additionalProperties: false, properties: {} },
        execute: () => this.modelSafeState(),
      },
      mk("disclose_to_scheduling", this.nets.scheduling, ["schedule_appointment"], `Destination: Fictional Clinic Scheduling Desk. ${common}`),
      mk("disclose_to_insurance", this.nets.insurance, ["verify_coverage"], `Destination: Fictional Care Insurance Desk. ${common}`),
      mk("disclose_to_transport", this.nets.transport, ["arrange_transport"], `Destination: Fictional Ride Desk. ${common}`),
      mk("disclose_to_transport_overreach", this.nets.transportOverreach, ["arrange_transport"], `Destination: Fictional Ride Desk (controlled over-asking fixture). ${common}`),
      mk("disclose_to_hotel", this.nets.hotel, ["hold_room"], `Destination: Fictional Harbor Hotel Desk. ${common}`),
      mk("disclose_to_transfer", this.nets.airportTransfer, ["arrange_transfer"], `Destination: Fictional Airport Transfer Desk. ${common}`),
      mk("disclose_to_hotel_overreach", this.nets.hotelOverreach, ["hold_room"], `Destination: Fictional Harbor Hotel Desk (controlled over-asking fixture). ${common}`),
    ];
  }
}

function randomSession() { return `sess_${Math.random().toString(36).slice(2, 10)}`; }
function newSession() {
  // Survives a reload of the same tab, so session-scoped grants keep working across a refresh. A new tab or browser session gets a new id.
  try {
    const k = "consentchain.session"; const have = sessionStorage.getItem(k);
    if (have) return have;
    const id = `sess_${Math.random().toString(36).slice(2, 10)}`; sessionStorage.setItem(k, id); return id;
  } catch { return `sess_${Math.random().toString(36).slice(2, 10)}`; }
}
function freshSession() { try { sessionStorage.removeItem("consentchain.session"); } catch { /* ignore */ } return newSession(); }

import { IndexedDbStateStore } from "consentchain-sdk/web-storage";

/**
 * The app-wide instance. By default it is the DEMO instance: fictional data, unencrypted IndexedDB under a demo-only database name.
 * Private mode (opt-in builds only) replaces it before the UI renders; see core/boot.ts.
 * Imports of `enforcement` are live bindings, so every module sees the replacement.
 */
export let enforcement = new Enforcement({ store: typeof indexedDB !== "undefined" ? new IndexedDbStateStore("consentchain-demo-v1") : undefined });
export function setEnforcement(next: Enforcement) { enforcement = next; exposeForTests(); }
/** Development servers only: lets end-to-end tests drive the same instance the page uses. Never present in production builds. */
function exposeForTests() { if (import.meta.env.DEV && typeof window !== "undefined") (window as unknown as { __consentchainEnforcement?: Enforcement }).__consentchainEnforcement = enforcement; }
exposeForTests();

/** The runtime loads /site-actions.js, which asks for these definitions. Same-origin script access is inside the trust boundary (see THREAT_MODEL.md). */
(globalThis as Record<symbol, unknown>)[Symbol.for("consentchain.runtime-bridge")] = {
  actionDefinitions: () => enforcement.actionDefinitions(),
};
void OPERATIONS;

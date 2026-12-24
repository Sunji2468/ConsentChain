import type { ConsentReceipt, ReceiptLog } from "./receipts.js";
import type { ConsentEngine, EngineSnapshot } from "./engine.js";
import type { BrokerResult, DisclosureBroker } from "./broker.js";

/**
 * Durable state for the consent engine. Persists grants, revocations, ended sessions, use counts, receipts, in-flight reservations and
 * request ids so that a refresh or restart cannot bring a revoked, expired or used-up grant back to life.
 *
 * What this module is: serialization, compare-and-set, locking and fail-closed rules. What it is not: encryption (see `EncryptedStateStore`
 * in the web package and docs/STORAGE_ARCHITECTURE.md) or protection against code that runs inside your own application.
 */
export const STATE_FORMAT = "consentchain.state/v1";

export interface InflightRecord { requestId: string; reservationId: string; grantId: string | null; destination: string; operation: string; fields: string[]; at: number }

export interface PersistedState {
  format: typeof STATE_FORMAT;
  /** Strictly increasing. Writers must present the revision they read. */
  revision: number;
  savedAt: number;
  engine: EngineSnapshot;
  receipts: ConsentReceipt[];
  /** Requests that reserved a use but have no recorded outcome. After a restart these are resolved as `unknown` and never retried. */
  inflight: InflightRecord[];
  /** Recorded results by request id, so a duplicate delivery request returns the first result instead of sending again. Bounded. */
  idempotency: Array<[string, BrokerResult]>;
  /** Application data stored alongside (for example, field-name-only activity history). Must not contain protected values. */
  app?: unknown;
}

export class StaleStateError extends Error { constructor() { super("Stored state changed since it was read."); this.name = "StaleStateError"; } }
export class PersistenceError extends Error { constructor(msg: string, readonly detail?: unknown) { super(msg); this.name = "PersistenceError"; } }

/** Minimal storage contract. `write` must be an atomic compare-and-set on `revision`. */
export interface StateStore {
  read(): Promise<PersistedState | null>;
  /** Persist `state` only if the stored revision equals `expectedRevision` (0 when nothing is stored). Throws `StaleStateError` otherwise. */
  write(state: PersistedState, expectedRevision: number): Promise<void>;
  /** Remove everything. */
  clear(): Promise<void>;
}

/** In-memory store with optional fault injection for tests. Values are cloned so callers cannot mutate stored state by reference. */
export class MemoryStateStore implements StateStore {
  private data: string | null = null;
  failNextWrites = 0;
  failReads = false;
  latencyMs = 0;
  writes = 0;
  private wait() { return this.latencyMs ? new Promise((r) => setTimeout(r, this.latencyMs)) : Promise.resolve(); }
  async read() { await this.wait(); if (this.failReads) throw new PersistenceError("read failed"); return this.data ? (JSON.parse(this.data) as PersistedState) : null; }
  async write(state: PersistedState, expectedRevision: number) {
    await this.wait();
    if (this.failNextWrites > 0) { this.failNextWrites--; throw new PersistenceError("write failed"); }
    const cur = this.data ? (JSON.parse(this.data) as PersistedState).revision : 0;
    if (cur !== expectedRevision) throw new StaleStateError();
    this.data = JSON.stringify(state); this.writes++;
  }
  async clear() { this.data = null; }
  /** Test helper: raw stored JSON. */
  raw() { return this.data; }
  static fromRaw(raw: string | null) { const s = new MemoryStateStore(); s.data = raw; return s; }
}

/** Serializes critical sections. Use `navigator.locks` in browsers (cross-tab) and a promise chain elsewhere (same process). */
export interface Lock { run<T>(fn: () => Promise<T>): Promise<T> }
export class MemoryLock implements Lock {
  private tail: Promise<unknown> = Promise.resolve();
  run<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.tail.then(fn, fn);
    this.tail = next.catch(() => undefined);
    return next;
  }
}
/** Cross-tab lock using the Web Locks API when present, else falls back to a per-page chain. */
export class WebLock implements Lock {
  private readonly fallback = new MemoryLock();
  constructor(private readonly name = "consentchain-state") {}
  run<T>(fn: () => Promise<T>): Promise<T> {
    const locks = (globalThis as { navigator?: { locks?: { request<R>(n: string, f: () => Promise<R>): Promise<R> } } }).navigator?.locks;
    return locks ? locks.request(this.name, fn) : this.fallback.run(fn);
  }
}

export interface PersistenceOptions {
  store: StateStore;
  engine: ConsentEngine;
  receipts: ReceiptLog;
  lock?: Lock;
  now?: () => number;
  /** Application data to store with each save, and a hook to receive it after load/sync. */
  getApp?: () => unknown;
  setApp?: (app: unknown) => void;
  maxIdempotency?: number;
}

/**
 * Keeps an engine and receipt log durable.
 *
 * Rules enforced here, each covered by tests:
 *  - A use is saved BEFORE any value is read (`beforeDeliver`). If it cannot be saved, nothing is sent.
 *  - Every request id is handled once. A repeat returns the recorded result and sends nothing.
 *  - If the final save fails, the instance is `degraded` and refuses new requests (PERSISTENCE_FAILURE) until a save succeeds.
 *  - After a crash between reserving and recording, the request is resolved as `unknown`, consumes its use, and is not retried.
 *  - Time never moves backwards across restarts (engine time floor), so an expired grant stays expired if the clock is rolled back.
 *  - Revocations, ended sessions and use counts are durable tombstones.
 */
export class ConsentPersistence {
  readonly lock: Lock;
  degraded = false;
  recovered: InflightRecord[] = [];
  private revision = 0;
  private readonly inflight = new Map<string, InflightRecord>();
  private readonly idem = new Map<string, BrokerResult>();
  private readonly o: PersistenceOptions;
  private readonly now: () => number;

  constructor(o: PersistenceOptions) { this.o = o; this.lock = o.lock ?? new MemoryLock(); this.now = o.now ?? (() => Date.now()); }

  /** Load stored state (if any) and resolve interrupted requests as unknown. Call once at startup. */
  async open(): Promise<{ recovered: InflightRecord[] }> {
    return this.lock.run(async () => {
      await this.importLatest();
      if (this.inflight.size) {
        this.recovered = [...this.inflight.values()];
        for (const rec of this.recovered) {
          this.o.receipts.append({
            request: { requestId: rec.requestId, principal: { origin: "https://recovered.invalid", network: "recovered" }, destination: this.parseDest(rec.destination), operation: rec.operation, purpose: "recovered after interruption", fields: rec.fields.length ? rec.fields : ["recovered.unknown"], sessionId: "recovered" },
            evaluation: { requestId: rec.requestId, decision: "permit", approvedFields: [], suggestedNarrowing: [], reasons: [], primaryReason: null, fieldVerdicts: [], grantId: rec.grantId, chain: rec.grantId ? [rec.grantId] : [], evaluatedAt: this.now() },
            execution: { status: "unknown", detail: "The app was closed or crashed before the outcome was recorded. The use stays consumed and the request is not retried." },
          });
          this.o.engine.settle(rec.reservationId, "unknown");
        }
        this.inflight.clear();
        await this.flushUnlocked();
      }
      return { recovered: this.recovered };
    });
  }

  private parseDest(s: string) { const i = s.lastIndexOf("/"); return { origin: s.slice(0, i), network: s.slice(i + 1) }; }

  private async importLatest(): Promise<boolean> {
    const st = await this.o.store.read();
    if (!st) return false;
    if (st.format !== STATE_FORMAT) throw new PersistenceError(`Unsupported stored state format: ${st.format}`);
    if (st.revision === this.revision) return false;
    this.o.engine.importState(st.engine);
    this.o.receipts.load(st.receipts);
    this.inflight.clear(); for (const r of st.inflight) this.inflight.set(r.requestId, r);
    this.idem.clear(); for (const [k, v] of st.idempotency) this.idem.set(k, v);
    this.revision = st.revision;
    this.o.setApp?.(st.app);
    return true;
  }

  /** Bring this instance up to date with what other tabs or processes saved. Safe to call at any time. */
  sync(): Promise<boolean> { return this.lock.run(() => this.importLatest()); }

  private snapshot(): PersistedState {
    const max = this.o.maxIdempotency ?? 500;
    const idem = [...this.idem.entries()].slice(-max);
    return { format: STATE_FORMAT, revision: this.revision + 1, savedAt: this.now(), engine: this.o.engine.exportState(), receipts: [...this.o.receipts.list()], inflight: [...this.inflight.values()], idempotency: idem, app: this.o.getApp?.() };
  }

  private async flushUnlocked(): Promise<void> {
    const snap = this.snapshot();
    try { await this.o.store.write(snap, this.revision); this.revision = snap.revision; this.degraded = false; }
    catch (e) { this.degraded = true; throw e instanceof StaleStateError || e instanceof PersistenceError ? e : new PersistenceError("Could not save state.", e); }
  }

  /** Save now. Use after any engine change that is not a request (issue, delegate, revoke, end session). Awaiting it is the durability point. */
  flush(): Promise<void> { return this.lock.run(() => this.flushUnlocked()); }

  /** Run a mutation (issue, delegate, revoke, ...) under the lock with fresh state, then save. Throws if the save fails: the caller must tell the user. */
  async mutate<T>(fn: (engine: ConsentEngine) => T): Promise<T> {
    return this.lock.run(async () => {
      await this.importLatest();
      const out = fn(this.o.engine);
      await this.flushUnlocked();
      return out;
    });
  }

  /** The durable disclosure path. */
  async request(broker: DisclosureBroker, raw: unknown): Promise<BrokerResult> {
    return this.lock.run(async () => {
      try { await this.importLatest(); } catch { this.degraded = true; }
      if (this.degraded) { try { await this.flushUnlocked(); } catch { return this.refuse(raw, "PERSISTENCE_FAILURE"); } }
      const rid = (raw as { requestId?: unknown })?.requestId;
      if (typeof rid === "string") {
        const prior = this.idem.get(rid);
        if (prior) return { ...prior, duplicate: true };
      }
      let result: BrokerResult;
      result = await broker.request(raw, {
        beforeDeliver: async ({ request, evaluation }) => {
          this.inflight.set(request.requestId, { requestId: request.requestId, reservationId: evaluation.reservationId!, grantId: evaluation.grantId, destination: `${request.destination.origin}/${request.destination.network}`, operation: request.operation, fields: evaluation.approvedFields, at: this.now() });
          try { await this.flushUnlocked(); } catch (e) { this.inflight.delete(request.requestId); throw e; }
        },
      });
      if (typeof rid === "string") { this.inflight.delete(rid); this.idem.set(rid, result); }
      try { await this.flushUnlocked(); result = { ...result, persisted: true }; }
      catch { result = { ...result, persisted: false }; }
      return result;
    });
  }

  private refuse(raw: unknown, code: "PERSISTENCE_FAILURE"): BrokerResult {
    const r = raw as { requestId?: string };
    const evaluation = { requestId: String(r?.requestId ?? "unknown"), decision: "deny" as const, approvedFields: [], suggestedNarrowing: [], reasons: [code], primaryReason: code, fieldVerdicts: [], grantId: null, chain: [], evaluatedAt: this.now() };
    const receipt = { version: 1 as const, id: "rcpt_not_recorded", timestamp: this.now(), requestId: evaluation.requestId, sessionId: "unknown", requestingNetwork: "unknown", destinationOrigin: "unknown", destinationNetwork: "unknown", operation: "unknown", purpose: "unknown", requestedFields: [], approvedFields: [], decision: "deny" as const, policyReason: { code, text: "The decision could not be recorded durably, so nothing was released." }, reasons: [code], grantRef: null, grantChain: [], evaluation: { completed: true as const }, execution: { status: "not_attempted" as const }, disclosed: false, prevDigest: null, digest: "not-recorded" };
    return { evaluation, receipt, persisted: false, summary: { decision: "deny", approvedFields: [], reason: code, receiptId: receipt.id, execution: "not_attempted", grantId: null } };
  }

  /** Destroy stored state and reset this instance's bookkeeping. The engine is not touched. */
  async destroy(): Promise<void> { await this.lock.run(async () => { await this.o.store.clear(); this.revision = 0; this.inflight.clear(); this.idem.clear(); this.degraded = false; }); }
}

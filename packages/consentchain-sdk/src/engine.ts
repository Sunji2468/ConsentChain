import {
  ConsentRequest,
  FieldDefinition,
  Grant,
  type GrantMode,
  type NetworkIdentity,
} from "./schemas.js";
import { REASONS, type ReasonCode } from "./reasons.js";
import { canonicalJson, sha256Hex } from "./sha256.js";

export const idKey = (n: NetworkIdentity): string => `${n.origin}/${n.network}`;
const sameNet = (a: NetworkIdentity, b: NetworkIdentity) => idKey(a) === idKey(b);

export interface GrantSpec {
  principal: NetworkIdentity;
  destination: NetworkIdentity;
  operations: string[];
  purpose: string;
  fields: string[];
  mode: GrantMode;
  sessionId: string;
  /** Absolute expiry. Required for time_limited; defaults to now + 15 minutes for one_time. */
  expiresAt?: number | null;
  maxUses?: number | null;
  delegation?: { allowed: boolean; maxDepth?: number; allowedDestinations?: NetworkIdentity[] };
}

export interface DelegationSpec {
  /** The network that currently holds the parent grant and is delegating it. Must equal the parent's principal. */
  delegatedBy: NetworkIdentity;
  /** The network receiving the child grant. */
  delegate: NetworkIdentity;
  destination?: NetworkIdentity;
  operations?: string[];
  fields?: string[];
  expiresAt?: number | null;
  maxUses?: number | null;
  delegation?: { allowed: boolean; maxDepth?: number; allowedDestinations?: NetworkIdentity[] };
}

export type Result<T> = { ok: true; value: T } | { ok: false; reasons: ReasonCode[] };

export interface FieldVerdict {
  field: string;
  allowed: boolean;
  reasons: ReasonCode[];
}

export interface Evaluation {
  requestId: string;
  decision: "permit" | "deny" | "needs_consent";
  /** Fields released if the decision is permit; always empty otherwise. No partial release. */
  approvedFields: string[];
  /** Fields from the request that would be allowed on their own. Informational: the UI can offer to narrow. */
  suggestedNarrowing: string[];
  reasons: ReasonCode[];
  /** The first reason, used as the headline "applicable rule". */
  primaryReason: ReasonCode | null;
  fieldVerdicts: FieldVerdict[];
  grantId: string | null;
  chain: string[];
  evaluatedAt: number;
  reservationId?: string;
}

export type EngineEvent =
  | { type: "grant_issued"; grant: Grant; at: number }
  | { type: "grant_delegated"; grant: Grant; at: number }
  | { type: "delegation_refused"; parentGrantId: string; spec: DelegationSpec; reasons: ReasonCode[]; at: number }
  | { type: "grant_revoked"; grantId: string; cascade: string[]; at: number; by: string }
  | { type: "session_terminated"; sessionId: string; revoked: string[]; at: number }
  | { type: "decision"; request: ConsentRequest; evaluation: Evaluation; at: number }
  | { type: "settled"; reservationId: string; outcome: SettleOutcome; at: number };

export type SettleOutcome = "delivered" | "not_delivered" | "unknown";

/** Plain-data snapshot of everything the engine needs to keep its promises across a restart. Contains no field values. */
export interface EngineSnapshot {
  grants: Grant[];
  revoked: Array<[string, { at: number; by: string }]>;
  endedSessions: string[];
  uses: Array<[string, number]>;
  requestCounts: Array<[string, number]>;
  reservations: Array<[string, { grants: string[]; settled: boolean }]>;
  counter: number;
  /** Highest time this engine has ever observed. Restored engines never go back before it, so a rolled-back clock cannot reactivate an expired grant. */
  timeFloor: number;
}

export interface EngineOptions {
  catalog: FieldDefinition[];
  now?: () => number;
  /** Operations whose requests must carry a confirmationDigest equal to bindRequest(request). */
  consequentialOperations?: string[];
  /** Maximum authorize() calls per session. Defaults to 200. */
  maxRequestsPerSession?: number;
  idFactory?: (prefix: string) => string;
}

/** Digest of exactly the details a user reviews. Any change to them changes the digest. */
export function bindRequest(r: Pick<ConsentRequest, "principal" | "destination" | "operation" | "purpose" | "fields" | "sessionId"> & { grantId?: string }): string {
  return sha256Hex(
    canonicalJson({
      p: idKey(r.principal),
      d: idKey(r.destination),
      o: r.operation,
      u: r.purpose,
      f: [...new Set(r.fields)].sort(),
      g: r.grantId ?? null,
      s: r.sessionId,
    }),
  );
}

interface Reservation {
  grants: string[];
  settled: boolean;
}

const DEFAULT_ONE_TIME_TTL_MS = 15 * 60 * 1000;

/**
 * The deterministic policy engine. It owns grant state and makes every decision.
 * Nothing here reads natural language or calls a model.
 */
export class ConsentEngine {
  private readonly catalog = new Map<string, FieldDefinition>();
  private readonly grants = new Map<string, Grant>();
  private readonly revoked = new Map<string, { at: number; by: string }>();
  private readonly endedSessions = new Set<string>();
  private readonly uses = new Map<string, number>();
  private readonly requestCounts = new Map<string, number>();
  private readonly reservations = new Map<string, Reservation>();
  private readonly listeners = new Set<(e: EngineEvent) => void>();
  private readonly clock: () => number;
  private timeFloor = 0;
  private readonly consequential: Set<string>;
  private readonly maxRequests: number;
  private counter = 0;
  private readonly makeId: (p: string) => string;

  constructor(opts: EngineOptions) {
    for (const f of opts.catalog) this.catalog.set(FieldDefinition.parse(f).id, f);
    this.clock = opts.now ?? (() => Date.now());
    this.consequential = new Set(opts.consequentialOperations ?? []);
    this.maxRequests = opts.maxRequestsPerSession ?? 200;
    this.makeId = opts.idFactory ?? ((p) => `${p}_${(++this.counter).toString(36).padStart(4, "0")}${Math.random().toString(36).slice(2, 8)}`);
  }

  /** Current time, never earlier than any time previously observed (see EngineSnapshot.timeFloor). */
  private now = (): number => { const t = Math.max(this.clock(), this.timeFloor); this.timeFloor = t; return t; };

  exportState(): EngineSnapshot {
    return {
      grants: [...this.grants.values()].map((g) => structuredClone(g)), revoked: [...this.revoked.entries()], endedSessions: [...this.endedSessions],
      uses: [...this.uses.entries()], requestCounts: [...this.requestCounts.entries()], reservations: [...this.reservations.entries()].map(([k, v]) => [k, { ...v, grants: [...v.grants] }]),
      counter: this.counter, timeFloor: this.timeFloor,
    };
  }

  /** Replace this engine's state with a snapshot. Subscribers and the object identity are kept. Grants are re-validated by schema. */
  importState(snap: EngineSnapshot): void {
    this.grants.clear(); this.revoked.clear(); this.endedSessions.clear(); this.uses.clear(); this.requestCounts.clear(); this.reservations.clear();
    for (const g of snap.grants) this.grants.set(g.id, Grant.parse(g));
    for (const [k, v] of snap.revoked) this.revoked.set(k, v);
    for (const x of snap.endedSessions) this.endedSessions.add(x);
    for (const [k, v] of snap.uses) this.uses.set(k, v);
    for (const [k, v] of snap.requestCounts) this.requestCounts.set(k, v);
    for (const [k, v] of snap.reservations) this.reservations.set(k, { grants: [...v.grants], settled: v.settled });
    this.counter = Math.max(this.counter, snap.counter);
    this.timeFloor = Math.max(this.timeFloor, snap.timeFloor);
  }

  subscribe(fn: (e: EngineEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit(e: EngineEvent) {
    for (const l of this.listeners) l(e);
  }

  field(id: string): FieldDefinition | undefined {
    return this.catalog.get(id);
  }

  // ---------------------------------------------------------------- issuing

  /** Issue a user grant. Called only by trusted UI code after the user reviewed the request. */
  issueGrant(spec: GrantSpec): Result<Grant> {
    const now = this.now();
    const reasons: ReasonCode[] = [];
    for (const f of spec.fields) {
      const def = this.catalog.get(f);
      if (!def) reasons.push("FIELD_UNKNOWN");
      else if (def.sensitivity === "credential") reasons.push("FIELD_CREDENTIAL_NEVER");
    }
    let expiresAt: number | null = spec.expiresAt ?? null;
    let maxUses = spec.maxUses ?? null;
    if (spec.mode === "one_time") {
      maxUses = 1;
      expiresAt = expiresAt ?? now + DEFAULT_ONE_TIME_TTL_MS;
    } else if (spec.mode === "time_limited") {
      if (expiresAt === null || expiresAt <= now) reasons.push("MALFORMED_REQUEST");
    } else {
      expiresAt = null; // session grants end with the session
    }
    const rule = spec.delegation ?? { allowed: false };
    const candidate = {
      id: this.makeId("grant"),
      issuer: "user" as const,
      principal: spec.principal,
      destination: spec.destination,
      operations: [...new Set(spec.operations)],
      purpose: spec.purpose,
      fields: [...new Set(spec.fields)],
      mode: spec.mode,
      issuedAt: now,
      expiresAt,
      maxUses,
      sessionId: spec.sessionId,
      delegation: { allowed: rule.allowed, maxDepth: rule.allowed ? rule.maxDepth ?? 1 : 0, allowedDestinations: rule.allowedDestinations ?? [] },
      parentGrantId: null,
      depth: 0,
    };
    const parsed = Grant.safeParse(candidate);
    if (!parsed.success) reasons.push("MALFORMED_REQUEST");
    if (reasons.length || !parsed.success) return { ok: false, reasons: [...new Set(reasons)] };
    this.grants.set(parsed.data.id, parsed.data);
    this.emit({ type: "grant_issued", grant: parsed.data, at: now });
    return { ok: true, value: parsed.data };
  }

  /**
   * Create a child grant. The child may only narrow the parent. Agents cannot call this
   * through model text: only trusted code that holds the engine reference can.
   */
  delegate(parentId: string, spec: DelegationSpec): Result<Grant> {
    const res = this.tryDelegate(parentId, spec);
    if (!res.ok) this.emit({ type: "delegation_refused", parentGrantId: parentId, spec, reasons: res.reasons, at: this.now() });
    return res;
  }

  private tryDelegate(parentId: string, spec: DelegationSpec): Result<Grant> {
    const now = this.now();
    const parent = this.grants.get(parentId);
    if (!parent) return { ok: false, reasons: ["PARENT_MISSING"] };
    const reasons: ReasonCode[] = [];
    if (!sameNet(spec.delegatedBy, parent.principal)) reasons.push("PRINCIPAL_MISMATCH");
    reasons.push(...this.chainReasons(parent, now).map((r) => r));
    if (!parent.delegation.allowed) reasons.push("DELEGATION_NOT_ALLOWED");
    else if (parent.delegation.maxDepth < 1) reasons.push("DELEGATION_DEPTH_EXCEEDED");
    if (this.isCycle(parent, spec.delegate)) reasons.push("DELEGATION_CYCLE");

    const destination = spec.destination ?? parent.destination;
    const destOk =
      sameNet(destination, parent.destination) || parent.delegation.allowedDestinations.some((d) => sameNet(d, destination));
    if (!destOk) reasons.push("DELEGATION_DESTINATION_NOT_ALLOWED");

    const fields = [...new Set(spec.fields ?? parent.fields)];
    if (fields.some((f) => !parent.fields.includes(f))) reasons.push("DELEGATION_ESCALATION_FIELDS");
    for (const f of fields) if (this.catalog.get(f)?.sensitivity === "credential") reasons.push("FIELD_CREDENTIAL_NEVER");

    const operations = [...new Set(spec.operations ?? parent.operations)];
    if (operations.some((o) => !parent.operations.includes(o))) reasons.push("DELEGATION_ESCALATION_OPERATIONS");

    const expiresAt = spec.expiresAt === undefined ? parent.expiresAt : spec.expiresAt;
    if (parent.expiresAt !== null && (expiresAt === null || expiresAt > parent.expiresAt)) reasons.push("DELEGATION_ESCALATION_EXPIRY");

    const parentRemaining = parent.maxUses === null ? null : parent.maxUses - (this.uses.get(parent.id) ?? 0);
    const maxUses = spec.maxUses === undefined ? parentRemaining : spec.maxUses;
    if (parentRemaining !== null && (maxUses === null || maxUses > parentRemaining)) reasons.push("DELEGATION_ESCALATION_USES");

    const rule = spec.delegation ?? { allowed: false };
    const childDepthBudget = Math.max(parent.delegation.maxDepth - 1, 0);
    const childRule = {
      allowed: rule.allowed,
      maxDepth: rule.allowed ? rule.maxDepth ?? childDepthBudget : 0,
      allowedDestinations: rule.allowedDestinations ?? [],
    };
    if (
      (childRule.allowed && !parent.delegation.allowed) ||
      childRule.maxDepth > childDepthBudget ||
      childRule.allowedDestinations.some((d) => !parent.delegation.allowedDestinations.some((p) => sameNet(p, d)) && !sameNet(d, parent.destination))
    )
      reasons.push("DELEGATION_ESCALATION_RULES");

    if (reasons.length) return { ok: false, reasons: [...new Set(reasons)] };
    const child = Grant.safeParse({
      id: this.makeId("grant"),
      issuer: "delegation",
      principal: spec.delegate,
      destination,
      operations,
      purpose: parent.purpose,
      fields,
      mode: parent.mode,
      issuedAt: now,
      expiresAt,
      maxUses,
      sessionId: parent.sessionId,
      delegation: childRule,
      parentGrantId: parent.id,
      depth: parent.depth + 1,
    });
    if (!child.success) return { ok: false, reasons: ["MALFORMED_REQUEST"] };
    this.grants.set(child.data.id, child.data);
    this.emit({ type: "grant_delegated", grant: child.data, at: now });
    return { ok: true, value: child.data };
  }

  private isCycle(parent: Grant, delegate: NetworkIdentity): boolean {
    for (let g: Grant | undefined = parent, n = 0; g && n < 16; g = g.parentGrantId ? this.grants.get(g.parentGrantId) : undefined, n++) {
      if (sameNet(g.principal, delegate)) return true;
    }
    return false;
  }

  // -------------------------------------------------------------- revocation

  /** Revoke a grant. Descendants become invalid immediately because evaluation walks the chain. */
  revoke(grantId: string, by = "user"): { ok: boolean; cascade: string[] } {
    if (!this.grants.has(grantId)) return { ok: false, cascade: [] };
    const at = this.now();
    if (!this.revoked.has(grantId)) this.revoked.set(grantId, { at, by });
    const cascade = this.descendants(grantId).map((g) => g.id);
    this.emit({ type: "grant_revoked", grantId, cascade, at, by });
    return { ok: true, cascade };
  }

  terminateSession(sessionId: string): string[] {
    this.endedSessions.add(sessionId);
    const revoked = [...this.grants.values()].filter((g) => g.sessionId === sessionId).map((g) => g.id);
    this.emit({ type: "session_terminated", sessionId, revoked, at: this.now() });
    return revoked;
  }

  descendants(grantId: string): Grant[] {
    const out: Grant[] = [];
    const walk = (id: string) => {
      for (const g of this.grants.values()) if (g.parentGrantId === id) { out.push(g); walk(g.id); }
    };
    walk(grantId);
    return out;
  }

  // -------------------------------------------------------------- inspection

  getGrant(id: string): Grant | undefined {
    return this.grants.get(id);
  }

  /** Status derived at the time of the call. */
  grantStatus(id: string): "active" | "expired" | "revoked" | "ancestor_revoked" | "consumed" | "session_ended" | "unknown" {
    const g = this.grants.get(id);
    if (!g) return "unknown";
    if (this.revoked.has(id)) return "revoked";
    if (this.endedSessions.has(g.sessionId)) return "session_ended";
    const chain = this.chainReasons(g, this.now());
    if (chain.includes("PARENT_REVOKED")) return "ancestor_revoked";
    if (g.expiresAt !== null && this.now() >= g.expiresAt) return "expired";
    if (chain.includes("PARENT_EXPIRED")) return "expired";
    if (g.maxUses !== null && (this.uses.get(id) ?? 0) >= g.maxUses) return "consumed";
    return "active";
  }

  usesOf(id: string): number {
    return this.uses.get(id) ?? 0;
  }

  listGrants(): Grant[] {
    return [...this.grants.values()];
  }

  chainOf(id: string): string[] {
    const out: string[] = [];
    for (let g = this.grants.get(id), n = 0; g && n < 16; g = g.parentGrantId ? this.grants.get(g.parentGrantId) : undefined, n++) out.unshift(g.id);
    return out;
  }

  // -------------------------------------------------------------- evaluation

  /** Pure evaluation: no state changes, no events. */
  evaluate(raw: unknown): Evaluation {
    return this.run(raw, false);
  }

  /**
   * Evaluate, record the decision and, on permit, reserve one use on the grant and every
   * ancestor. Call `settle` after the disclosure attempt. Unknown outcomes keep the use consumed.
   */
  authorize(raw: unknown): Evaluation {
    return this.run(raw, true);
  }

  settle(reservationId: string, outcome: SettleOutcome): boolean {
    const r = this.reservations.get(reservationId);
    if (!r || r.settled) return false;
    r.settled = true;
    // Only a definite "nothing crossed the boundary" returns the use. Unknown stays consumed so a
    // one-time grant cannot be replayed while the first attempt may have succeeded.
    if (outcome === "not_delivered") for (const id of r.grants) this.uses.set(id, Math.max((this.uses.get(id) ?? 1) - 1, 0));
    this.emit({ type: "settled", reservationId, outcome, at: this.now() });
    return true;
  }

  private chainReasons(grant: Grant, now: number): ReasonCode[] {
    const reasons: ReasonCode[] = [];
    const seen = new Set<string>([grant.id]);
    let cur = grant;
    while (cur.parentGrantId) {
      const p = this.grants.get(cur.parentGrantId);
      if (!p) { reasons.push("PARENT_MISSING"); break; }
      if (seen.has(p.id)) { reasons.push("DELEGATION_CYCLE"); break; }
      seen.add(p.id);
      if (this.revoked.has(p.id)) reasons.push("PARENT_REVOKED");
      if (this.endedSessions.has(p.sessionId)) reasons.push("SESSION_ENDED");
      if (p.expiresAt !== null && now >= p.expiresAt) reasons.push("PARENT_EXPIRED");
      cur = p;
    }
    return [...new Set(reasons)];
  }

  private grantReasons(g: Grant, r: ConsentRequest, now: number): ReasonCode[] {
    const reasons: ReasonCode[] = [];
    if (g.sessionId !== r.sessionId) reasons.push("SESSION_MISMATCH");
    if (this.endedSessions.has(g.sessionId)) reasons.push("SESSION_ENDED");
    if (this.revoked.has(g.id)) reasons.push("GRANT_REVOKED");
    reasons.push(...this.chainReasons(g, now));
    if (now < g.issuedAt) reasons.push("GRANT_NOT_YET_VALID");
    if (g.expiresAt !== null && now >= g.expiresAt) reasons.push("GRANT_EXPIRED");
    if (!sameNet(g.principal, r.principal)) reasons.push("PRINCIPAL_MISMATCH");
    if (!sameNet(g.destination, r.destination)) reasons.push("DESTINATION_MISMATCH");
    if (!g.operations.includes(r.operation)) reasons.push("OPERATION_NOT_AUTHORIZED");
    if (g.purpose !== r.purpose) reasons.push("PURPOSE_MISMATCH");
    // use limits on the grant and every ancestor
    for (let cur: Grant | undefined = g, n = 0; cur && n < 16; cur = cur.parentGrantId ? this.grants.get(cur.parentGrantId) : undefined, n++) {
      if (cur.maxUses !== null && (this.uses.get(cur.id) ?? 0) >= cur.maxUses) {
        reasons.push(cur.mode === "one_time" ? "ONE_TIME_CONSUMED" : "USE_LIMIT_EXCEEDED");
        break;
      }
    }
    return [...new Set(reasons)];
  }

  private run(raw: unknown, commit: boolean): Evaluation {
    const now = this.now();
    const parsed = ConsentRequest.safeParse(raw);
    const rid = parsed.success ? parsed.data.requestId : typeof (raw as { requestId?: unknown })?.requestId === "string" ? String((raw as { requestId: string }).requestId) : "malformed";
    const base: Evaluation = {
      requestId: rid, decision: "deny", approvedFields: [], suggestedNarrowing: [], reasons: [], primaryReason: null,
      fieldVerdicts: [], grantId: null, chain: [], evaluatedAt: now,
    };
    const finish = (ev: Evaluation): Evaluation => {
      ev.primaryReason = ev.reasons[0] ?? null;
      if (commit && parsed.success) this.emit({ type: "decision", request: parsed.data, evaluation: ev, at: now });
      return ev;
    };
    if (!parsed.success) return finish({ ...base, reasons: ["MALFORMED_REQUEST"] });
    const req = parsed.data;
    const fields = [...new Set(req.fields)];

    if (commit) {
      const n = (this.requestCounts.get(req.sessionId) ?? 0) + 1;
      this.requestCounts.set(req.sessionId, n);
      if (n > this.maxRequests) return finish({ ...base, reasons: ["BUDGET_EXCEEDED"] });
    }

    // Catalog checks come first: unknown and credential fields can never be granted.
    const verdicts: FieldVerdict[] = fields.map((f) => {
      const def = this.catalog.get(f);
      if (!def) return { field: f, allowed: false, reasons: ["FIELD_UNKNOWN" as ReasonCode] };
      if (def.sensitivity === "credential") return { field: f, allowed: false, reasons: ["FIELD_CREDENTIAL_NEVER" as ReasonCode] };
      return { field: f, allowed: true, reasons: [] as ReasonCode[] };
    });
    const catalogReasons = verdicts.flatMap((v) => v.reasons);

    // Candidate grants.
    let candidates: Grant[];
    if (req.grantId) {
      const g = this.grants.get(req.grantId);
      if (!g) return finish({ ...base, fieldVerdicts: verdicts, reasons: ["GRANT_NOT_FOUND", ...catalogReasons] });
      candidates = [g];
    } else {
      candidates = [...this.grants.values()].filter((g) => sameNet(g.principal, req.principal) && sameNet(g.destination, req.destination) && g.sessionId === req.sessionId);
    }
    if (candidates.length === 0) {
      return finish({ ...base, decision: catalogReasons.length ? "deny" : "needs_consent", fieldVerdicts: verdicts, reasons: [...catalogReasons, "NO_GRANT"] });
    }

    let best: { g: Grant; reasons: ReasonCode[]; uncovered: string[] } | null = null;
    for (const g of candidates) {
      const reasons = this.grantReasons(g, req, now);
      const uncovered = fields.filter((f) => !g.fields.includes(f));
      // Credential and unknown-field reasons come first: they cannot be fixed by any grant, so they are the most useful headline.
      const all: ReasonCode[] = [...catalogReasons, ...reasons];
      if (uncovered.length) all.push("FIELD_NOT_GRANTED");
      if (this.consequential.has(req.operation)) {
        if (!req.confirmationDigest) all.push("CONFIRMATION_REQUIRED");
        else if (req.confirmationDigest !== bindRequest(req)) all.push("CONFIRMATION_MISMATCH");
      }
      const uniq = [...new Set(all)];
      if (uniq.length === 0) { best = { g, reasons: [], uncovered }; break; }
      if (!best || uniq.length < best.reasons.length || (uniq.length === best.reasons.length && g.issuedAt > best.g.issuedAt)) best = { g, reasons: uniq, uncovered };
    }
    const chosen = best!;
    const chain = this.chainOf(chosen.g.id);
    const finalVerdicts = verdicts.map((v) => (v.allowed && chosen.uncovered.includes(v.field) ? { ...v, allowed: false, reasons: ["FIELD_NOT_GRANTED" as ReasonCode] } : v));

    if (chosen.reasons.length === 0) {
      const ev: Evaluation = { ...base, decision: "permit", approvedFields: fields, fieldVerdicts: finalVerdicts, grantId: chosen.g.id, chain };
      if (commit) {
        const ids: string[] = [];
        for (let cur: Grant | undefined = chosen.g, n = 0; cur && n < 16; cur = cur.parentGrantId ? this.grants.get(cur.parentGrantId) : undefined, n++) {
          this.uses.set(cur.id, (this.uses.get(cur.id) ?? 0) + 1);
          ids.push(cur.id);
        }
        ev.reservationId = this.makeId("rsv");
        this.reservations.set(ev.reservationId, { grants: ids, settled: false });
      }
      return finish(ev);
    }
    // Deny. Narrowing hint only if the grant itself is valid for everything except the extra fields.
    const grantLevelOk = this.grantReasons(chosen.g, req, now).length === 0;
    const suggested = grantLevelOk ? finalVerdicts.filter((v) => v.allowed).map((v) => v.field) : [];
    return finish({
      ...base, decision: "deny", reasons: chosen.reasons, fieldVerdicts: finalVerdicts, grantId: chosen.g.id, chain, suggestedNarrowing: suggested,
    });
  }
}

export { REASONS };

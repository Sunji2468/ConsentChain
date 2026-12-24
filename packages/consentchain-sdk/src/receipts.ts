import { z } from "zod";
import { NetworkIdentity as NetworkIdentitySchema } from "./schemas.js";
import type { ConsentRequest, NetworkIdentity } from "./schemas.js";
import { REASONS, type ReasonCode } from "./reasons.js";
import { idKey, type Evaluation } from "./engine.js";
import { canonicalJson, sha256Hex } from "./sha256.js";

/**
 * What happened when the enforcement boundary tried to deliver the approved fields.
 * `evaluation` success (a policy decision was produced) is separate from `execution`.
 */
export type ExecutionStatus = "not_attempted" | "delivered" | "failed" | "unknown";

export interface ConsentReceipt {
  version: 1;
  /** "disclosure" for requests for field values; "delegation" for a grant passed to another network (no data moves). */
  kind?: "disclosure" | "delegation";
  id: string;
  timestamp: number;
  requestId: string;
  sessionId: string;
  requestingNetwork: string;
  destinationOrigin: string;
  destinationNetwork: string;
  operation: string;
  purpose: string;
  /** Field NAMES only. Values are never stored in receipts. */
  requestedFields: string[];
  approvedFields: string[];
  decision: Evaluation["decision"];
  policyReason: { code: ReasonCode | "PERMITTED"; text: string };
  reasons: ReasonCode[];
  grantRef: string | null;
  grantChain: string[];
  evaluation: { completed: true };
  execution: { status: ExecutionStatus; detail?: string };
  /** True only when execution.status is "delivered". An evaluation permit alone is not a disclosure. */
  disclosed: boolean;
  prevDigest: string | null;
  digest: string;
}

export interface ReceiptInput {
  request: ConsentRequest;
  evaluation: Evaluation;
  execution?: { status: ExecutionStatus; detail?: string };
  timestamp?: number;
}

export class ReceiptInvariantError extends Error {}

/**
 * Local, session-scoped log of receipts. Each receipt carries the digest of the one before it.
 *
 * Guarantee: `verifyLocalChain` detects accidental corruption or editing of entries that the
 * holder of the log did not also recompute. Non-guarantee: anyone who can edit the log can
 * recompute every digest, so this is NOT an independently verified or tamper-proof record.
 * For that, anchor digests with an external party (not implemented here).
 */
export class ReceiptLog {
  private readonly items: ConsentReceipt[] = [];
  private counter = 0;
  private readonly now: () => number;
  constructor(now: () => number = () => Date.now()) {
    this.now = now;
  }

  append(input: ReceiptInput): ConsentReceipt {
    const { request, evaluation } = input;
    const status = input.execution?.status ?? "not_attempted";
    if (evaluation.decision !== "permit" && status !== "not_attempted") {
      throw new ReceiptInvariantError("A request that was not permitted cannot have an execution outcome other than not_attempted.");
    }
    const code: ReceiptConsentCode = evaluation.decision === "permit" ? "PERMITTED" : evaluation.primaryReason ?? "MALFORMED_REQUEST";
    const prev = this.items.at(-1)?.digest ?? null;
    const body = {
      version: 1 as const,
      id: `rcpt_${(++this.counter).toString().padStart(4, "0")}_${sha256Hex(`${request.requestId}|${this.counter}|${evaluation.evaluatedAt}`).slice(0, 8)}`,
      timestamp: input.timestamp ?? this.now(),
      requestId: request.requestId,
      sessionId: request.sessionId,
      requestingNetwork: idKey(request.principal),
      destinationOrigin: request.destination.origin,
      destinationNetwork: request.destination.network,
      operation: request.operation,
      purpose: request.purpose,
      requestedFields: [...new Set(request.fields)].sort(),
      approvedFields: [...evaluation.approvedFields].sort(),
      decision: evaluation.decision,
      policyReason: { code, text: code === "PERMITTED" ? "All requested fields are covered by a valid grant." : REASONS[code] },
      reasons: evaluation.reasons,
      grantRef: evaluation.grantId,
      grantChain: evaluation.chain,
      evaluation: { completed: true as const },
      execution: input.execution ? { ...input.execution } : { status: "not_attempted" as const },
      disclosed: status === "delivered",
      prevDigest: prev,
    };
    const receipt: ConsentReceipt = { ...body, digest: sha256Hex(canonicalJson(body)) };
    this.items.push(receipt);
    return receipt;
  }

  /**
   * Record a delegation attempt. No field value moves in a delegation, so execution is always "not_attempted"
   * and `disclosed` is always false. A refused delegation is recorded with its reason codes.
   */
  appendDelegation(i: { parentGrantId: string; delegatedBy: NetworkIdentity; delegate: NetworkIdentity; destination: NetworkIdentity; sessionId: string; purpose: string; requestedFields: string[]; result: { ok: true; grant: { id: string; fields: string[] } } | { ok: false; reasons: ReasonCode[] }; timestamp?: number }): ConsentReceipt {
    const ok = i.result.ok;
    const reasons: ReasonCode[] = i.result.ok ? [] : i.result.reasons;
    const code: ReasonCode | "PERMITTED" = ok ? "PERMITTED" : reasons[0] ?? "MALFORMED_REQUEST";
    const prev = this.items.at(-1)?.digest ?? null;
    const n = ++this.counter;
    const body = {
      version: 1 as const, kind: "delegation" as const,
      id: `rcpt_${n.toString().padStart(4, "0")}_${sha256Hex(`deleg|${i.parentGrantId}|${n}`).slice(0, 8)}`,
      timestamp: i.timestamp ?? this.now(), requestId: `delegate:${i.parentGrantId}`, sessionId: i.sessionId,
      requestingNetwork: idKey(i.delegatedBy), destinationOrigin: i.destination.origin, destinationNetwork: i.destination.network,
      operation: "delegate_grant", purpose: i.purpose,
      requestedFields: [...new Set(i.requestedFields)].sort(), approvedFields: i.result.ok ? [...i.result.grant.fields].sort() : [],
      decision: (ok ? "permit" : "deny") as Evaluation["decision"],
      policyReason: { code, text: ok ? `Delegated to ${i.delegate.network}. The new grant cannot exceed its parent.` : REASONS[code as ReasonCode] },
      reasons, grantRef: i.result.ok ? i.result.grant.id : i.parentGrantId, grantChain: i.result.ok ? [i.parentGrantId, i.result.grant.id] : [i.parentGrantId],
      evaluation: { completed: true as const }, execution: { status: "not_attempted" as const, detail: "Delegation moves no field values." },
      disclosed: false, prevDigest: prev,
    };
    const receipt: ConsentReceipt = { ...body, digest: sha256Hex(canonicalJson(body)) };
    this.items.push(receipt);
    return receipt;
  }

  /** Replace the log's contents with receipts loaded from storage. The digest chain is verified; a broken chain is rejected, not repaired. */
  load(items: readonly ConsentReceipt[]): void {
    const check = this.verifyLocalChain(items);
    if (!check.ok) throw new ReceiptInvariantError(`Stored receipts failed the local chain check at entry ${check.brokenAt}.`);
    this.items.length = 0; this.items.push(...items); this.counter = items.length;
  }

  list(): readonly ConsentReceipt[] {
    return this.items;
  }
  get(id: string): ConsentReceipt | undefined {
    return this.items.find((r) => r.id === id);
  }
  /** Replace execution outcome is not allowed; add a follow-up receipt instead. */
  verifyLocalChain(items: readonly ConsentReceipt[] = this.items): { ok: boolean; brokenAt: number | null } {
    let prev: string | null = null;
    for (let i = 0; i < items.length; i++) {
      const { digest, ...body } = items[i]!;
      if (body.prevDigest !== prev || sha256Hex(canonicalJson(body)) !== digest) return { ok: false, brokenAt: i };
      prev = digest;
    }
    return { ok: true, brokenAt: null };
  }
  exportJson(): string {
    return JSON.stringify({ format: "consentchain.receipts/v1", note: "Local hash links detect accidental edits only; they are not independently verified.", receipts: this.items }, null, 2);
  }
  readableReport(): string {
    return this.items
      .map((r) => `${new Date(r.timestamp).toISOString()}  ${r.id}\n  ${r.requestingNetwork} -> ${r.destinationNetwork}@${r.destinationOrigin}\n  operation=${r.operation} purpose="${r.purpose}"\n  requested=[${r.requestedFields.join(", ")}] approved=[${r.approvedFields.join(", ")}]\n  decision=${r.decision} reason=${r.policyReason.code} grant=${r.grantRef ?? "none"}\n  execution=${r.execution.status}${r.disclosed ? " (fields delivered)" : " (nothing delivered)"}`)
      .join("\n\n");
  }
}
type ReceiptConsentCode = ReasonCode | "PERMITTED";

/** Runtime schema for receipts, for consumers that import exported receipt JSON. Field values are never part of a receipt. */
export const ConsentReceiptSchema = z.object({
  version: z.literal(1),
  kind: z.enum(["disclosure", "delegation"]).optional(),
  id: z.string(), timestamp: z.number().int(), requestId: z.string(), sessionId: z.string(),
  requestingNetwork: z.string(), destinationOrigin: z.string(), destinationNetwork: z.string(),
  operation: z.string(), purpose: z.string(),
  requestedFields: z.array(z.string()), approvedFields: z.array(z.string()),
  decision: z.enum(["permit", "deny", "needs_consent"]),
  policyReason: z.object({ code: z.string(), text: z.string() }), reasons: z.array(z.string()),
  grantRef: z.string().nullable(), grantChain: z.array(z.string()),
  evaluation: z.object({ completed: z.literal(true) }),
  execution: z.object({ status: z.enum(["not_attempted", "delivered", "failed", "unknown"]), detail: z.string().optional() }),
  disclosed: z.boolean(), prevDigest: z.string().nullable(), digest: z.string(),
});
void NetworkIdentitySchema;

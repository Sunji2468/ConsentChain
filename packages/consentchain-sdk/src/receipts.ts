import type { ConsentRequest } from "./schemas.js";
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

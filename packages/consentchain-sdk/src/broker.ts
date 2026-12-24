import { idKey, type ConsentEngine, type Evaluation } from "./engine.js";
import type { ConsentRequest, NetworkIdentity } from "./schemas.js";
import { ReceiptLog, type ConsentReceipt, type ExecutionStatus } from "./receipts.js";

/** Trusted store of field values. Values leave it only through the broker, only to a sink. */
export interface Vault {
  read(fieldId: string): string | undefined;
}

/** The recipient side of the enforcement boundary. What it receives has crossed the boundary. */
export interface DisclosureSink {
  /** Resolve when the recipient confirms receipt. Throw `SinkRejected` for a definite refusal. */
  deliver(destination: NetworkIdentity, payload: Readonly<Record<string, string>>, ctx: { requestId: string }): Promise<void>;
}
export class SinkRejected extends Error {}

/** Opaque handles let a model name a field without learning anything else about it. */
export class HandleTable {
  private readonly byHandle = new Map<string, { field: string; session: string }>();
  private n = 0;
  issue(field: string, session: string): string {
    const h = `fh_${(++this.n).toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    this.byHandle.set(h, { field, session });
    return h;
  }
  /** Returns the field id only for the session that owns the handle. */
  resolve(handle: string, session: string): string | undefined {
    const e = this.byHandle.get(handle);
    return e && e.session === session ? e.field : undefined;
  }
}

export interface BrokerResult {
  evaluation: Evaluation;
  receipt: ConsentReceipt;
  /** Set by ConsentPersistence. False when the final state could not be saved; later requests then fail closed until a save succeeds. */
  persisted?: boolean;
  /** True when this is the recorded result of an earlier request with the same id. Nothing was sent again. */
  duplicate?: boolean;
  /** Model-safe summary. Contains no field values. */
  summary: { decision: Evaluation["decision"]; approvedFields: string[]; reason: string | null; receiptId: string; execution: ExecutionStatus; grantId: string | null };
}

export interface BrokerOptions {
  engine: ConsentEngine;
  vault: Vault;
  sinks: Map<string, DisclosureSink> | Record<string, DisclosureSink>;
  receipts?: ReceiptLog;
  /** Delivery timeout. A timeout yields execution "unknown" and is never retried. */
  timeoutMs?: number;
  handles?: HandleTable;
}

/**
 * Evaluate, then deliver. This is where protection is enforced: values are read from the vault
 * only after a permit and are passed only to the sink registered for the exact destination.
 */
export class DisclosureBroker {
  readonly receipts: ReceiptLog;
  private readonly engine: ConsentEngine;
  private readonly vault: Vault;
  private readonly sinks: Map<string, DisclosureSink>;
  private readonly timeoutMs: number;
  private readonly handles?: HandleTable;

  constructor(o: BrokerOptions) {
    this.engine = o.engine;
    this.vault = o.vault;
    this.sinks = o.sinks instanceof Map ? o.sinks : new Map(Object.entries(o.sinks));
    this.receipts = o.receipts ?? new ReceiptLog();
    this.timeoutMs = o.timeoutMs ?? 5000;
    this.handles = o.handles;
  }

  /**
   * `hooks.beforeDeliver` runs after a permit has reserved a use and BEFORE any value is read. If it throws (for example, the reservation
   * could not be saved), nothing is sent, the use is returned, and the receipt records a failed execution with reason PERSISTENCE_FAILURE.
   */
  async request(raw: unknown, hooks: { beforeDeliver?: (e: { request: ConsentRequest; evaluation: Evaluation }) => Promise<void> } = {}): Promise<BrokerResult> {
    const input = this.resolveHandles(raw);
    const evaluation = this.engine.authorize(input);
    const req = input as ConsentRequest;
    const requestForReceipt: ConsentRequest = evaluation.reasons.includes("MALFORMED_REQUEST") ? this.placeholder(input) : req;
    if (evaluation.decision !== "permit") {
      const receipt = this.receipts.append({ request: requestForReceipt, evaluation });
      return this.result(evaluation, receipt);
    }
    const reservation = evaluation.reservationId!;
    if (hooks.beforeDeliver) {
      try { await hooks.beforeDeliver({ request: req, evaluation }); } catch {
        this.engine.settle(reservation, "not_delivered");
        // Fail closed: the policy allowed it, but without a durable record of the use nothing may be released.
        const failed: Evaluation = { ...evaluation, decision: "deny", approvedFields: [], reasons: ["PERSISTENCE_FAILURE"], primaryReason: "PERSISTENCE_FAILURE", reservationId: undefined };
        const receipt = this.receipts.append({ request: req, evaluation: failed, execution: { status: "not_attempted", detail: "The use could not be recorded durably. Nothing was sent." } });
        return this.result(failed, receipt);
      }
    }
    const sink = this.sinks.get(idKey(req.destination));
    const payload: Record<string, string> = {};
    let missing = false;
    for (const f of evaluation.approvedFields) {
      const v = this.vault.read(f);
      if (v === undefined) missing = true;
      else payload[f] = v;
    }
    let status: ExecutionStatus;
    let detail: string | undefined;
    if (!sink || missing) {
      status = "failed";
      detail = !sink ? "No recipient is registered for this destination; nothing was sent." : "A permitted field has no value in the vault; nothing was sent.";
      this.engine.settle(reservation, "not_delivered");
    } else {
      try {
        await withTimeout(sink.deliver(req.destination, Object.freeze({ ...payload }), { requestId: req.requestId }), this.timeoutMs);
        status = "delivered";
        this.engine.settle(reservation, "delivered");
      } catch (e) {
        if (e instanceof TimeoutError) {
          status = "unknown";
          detail = "The recipient did not confirm in time. The outcome is unknown and the request was not retried.";
          this.engine.settle(reservation, "unknown");
        } else {
          status = "failed";
          detail = e instanceof SinkRejected ? "The recipient refused the delivery." : "Delivery failed before the recipient confirmed receipt.";
          this.engine.settle(reservation, "not_delivered");
        }
      }
    }
    const receipt = this.receipts.append({ request: req, evaluation, execution: { status, detail } });
    return this.result(evaluation, receipt);
  }

  private result(evaluation: Evaluation, receipt: ConsentReceipt): BrokerResult {
    return {
      evaluation,
      receipt,
      summary: {
        decision: evaluation.decision,
        approvedFields: evaluation.decision === "permit" && receipt.execution.status === "delivered" ? evaluation.approvedFields : [],
        reason: evaluation.primaryReason,
        receiptId: receipt.id,
        execution: receipt.execution.status,
        grantId: evaluation.grantId,
      },
    };
  }

  private resolveHandles(raw: unknown): unknown {
    if (!this.handles || typeof raw !== "object" || raw === null) return raw;
    const r = raw as { fields?: unknown; sessionId?: unknown };
    if (!Array.isArray(r.fields) || typeof r.sessionId !== "string") return raw;
    const fields = r.fields.map((f) => (typeof f === "string" && f.startsWith("fh_") ? this.handles!.resolve(f, r.sessionId as string) ?? `unknown.${f.replace(/\W/g, "_")}` : f));
    return { ...r, fields };
  }

  private placeholder(raw: unknown): ConsentRequest {
    const net = { origin: "https://invalid.example", network: "malformed" };
    const r = (raw ?? {}) as Partial<ConsentRequest>;
    return { requestId: String(r.requestId ?? "malformed"), principal: net, destination: net, operation: "malformed", purpose: "malformed", fields: ["malformed.request"], sessionId: String(r.sessionId ?? "malformed") };
  }
}

class TimeoutError extends Error {}
function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new TimeoutError("timeout")), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

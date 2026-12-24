import { describe, expect, it } from "vitest";
import { ConsentEngine, ConsentPersistence, DisclosureBroker, MemoryLock, MemoryStateStore, ReceiptLog, idKey, type DisclosureSink } from "../src/index.js";
import { baseSpec, catalog, coordinator, scheduling, SESSION } from "./helpers.js";

const VALUES: Record<string, string> = { "identity.name": "Avery Quinn", "availability.days": "Tue" };
function node(store: MemoryStateStore, opts: { lock?: MemoryLock; clock?: { t: number }; sink?: DisclosureSink } = {}) {
  const clock = opts.clock ?? { t: 1_000_000 };
  const engine = new ConsentEngine({ catalog, now: () => clock.t });
  const receipts = new ReceiptLog(() => clock.t);
  const delivered: string[][] = [];
  const sink: DisclosureSink = opts.sink ?? { async deliver(_d, p) { delivered.push(Object.keys(p)); } };
  const broker = new DisclosureBroker({ engine, vault: { read: (f) => VALUES[f] }, sinks: { [idKey(scheduling)]: sink }, receipts, timeoutMs: 200 });
  const p = new ConsentPersistence({ store, engine, receipts, lock: opts.lock, now: () => clock.t });
  return { engine, receipts, broker, p, delivered, clock };
}
const R = (id: string, fields = ["identity.name"], o: object = {}) => ({ requestId: id, principal: coordinator, destination: scheduling, operation: "schedule", purpose: "book", fields, sessionId: SESSION, ...o });

describe("grants cannot come back to life after a restart", () => {
  it("revoked stays revoked, ended sessions stay ended, used one-time grants stay used", async () => {
    const store = new MemoryStateStore();
    const a = node(store); await a.p.open();
    const g1 = await a.p.mutate((e) => e.issueGrant(baseSpec())); const g2 = await a.p.mutate((e) => e.issueGrant(baseSpec({ mode: "one_time", sessionId: "s-other" })));
    if (!g1.ok || !g2.ok) throw new Error("grant");
    await a.p.request(a.broker, R("r1")); await a.p.request(a.broker, R("r2", ["identity.name"], { sessionId: "s-other" }));
    await a.p.mutate((e) => e.revoke(g1.value.id));
    const b = node(store); await b.p.open(); // "refresh"
    expect(b.engine.grantStatus(g1.value.id)).toBe("revoked");
    expect((await b.p.request(b.broker, R("r3"))).evaluation.reasons).toContain("GRANT_REVOKED");
    expect((await b.p.request(b.broker, R("r4", ["identity.name"], { sessionId: "s-other" }))).evaluation.reasons).toContain("ONE_TIME_CONSUMED");
    expect(b.delivered).toEqual([]);
  });
  it("an expired grant stays expired even if the clock is rolled back", async () => {
    const store = new MemoryStateStore(); const clock = { t: 1_000_000 };
    const a = node(store, { clock }); await a.p.open();
    await a.p.mutate((e) => e.issueGrant(baseSpec({ mode: "time_limited", expiresAt: 1_000_000 + 60_000 })));
    expect((await a.p.request(a.broker, R("r1"))).receipt.disclosed).toBe(true);
    clock.t += 61_000; expect((await a.p.request(a.broker, R("r2"))).evaluation.reasons).toContain("GRANT_EXPIRED");
    const rolledBack = { t: 1_000_000 }; // device clock set back before expiry
    const b = node(store, { clock: rolledBack }); await b.p.open();
    expect((await b.p.request(b.broker, R("r3"))).evaluation.reasons).toContain("GRANT_EXPIRED");
  });
  it("rejects stored receipts whose hash chain is broken instead of repairing them", async () => {
    const store = new MemoryStateStore(); const a = node(store); await a.p.open();
    await a.p.mutate((e) => e.issueGrant(baseSpec())); await a.p.request(a.broker, R("r1")); await a.p.request(a.broker, R("r2"));
    const st = JSON.parse(store.raw()!); st.receipts[0].operation = "tampered";
    const bad = node(MemoryStateStore.fromRaw(JSON.stringify(st)));
    await expect(bad.p.open()).rejects.toThrow(/chain/);
  });
});

describe("concurrency", () => {
  it("25 parallel requests on a one-time grant deliver exactly once", async () => {
    const store = new MemoryStateStore(); store.latencyMs = 1; const a = node(store); await a.p.open();
    await a.p.mutate((e) => e.issueGrant(baseSpec({ mode: "one_time" })));
    const rs = await Promise.all(Array.from({ length: 25 }, (_, i) => a.p.request(a.broker, R(`c${i}`))));
    expect(rs.filter((r) => r.receipt.disclosed).length).toBe(1);
    expect(a.delivered.length).toBe(1);
    expect(rs.filter((r) => r.evaluation.reasons.includes("ONE_TIME_CONSUMED")).length).toBe(24);
  });
  it("two tabs sharing one lock and one store also deliver exactly once", async () => {
    const store = new MemoryStateStore(); const lock = new MemoryLock();
    const a = node(store, { lock }); const b = node(store, { lock }); await a.p.open(); await b.p.open();
    await a.p.mutate((e) => e.issueGrant(baseSpec({ mode: "one_time" })));
    const rs = await Promise.all([...Array.from({ length: 10 }, (_, i) => a.p.request(a.broker, R(`a${i}`))), ...Array.from({ length: 10 }, (_, i) => b.p.request(b.broker, R(`b${i}`)))]);
    expect(rs.filter((r) => r.receipt.disclosed).length).toBe(1);
    expect(a.delivered.length + b.delivered.length).toBe(1);
  });
  it("without any lock, compare-and-set still stops a stale writer from double-spending a one-time grant", async () => {
    const store = new MemoryStateStore(); store.latencyMs = 2;
    const a = node(store, { lock: new MemoryLock() }); const b = node(store, { lock: new MemoryLock() }); await a.p.open(); await b.p.open();
    await a.p.mutate((e) => e.issueGrant(baseSpec({ mode: "one_time" }))); await b.p.sync();
    const rs = await Promise.all([a.p.request(a.broker, R("x1")), b.p.request(b.broker, R("x2"))]);
    expect(a.delivered.length + b.delivered.length).toBeLessThanOrEqual(1);
    expect(rs.filter((r) => r.receipt.disclosed).length).toBeLessThanOrEqual(1);
  });
  it("a revoke that has completed is never followed by a delivery, whatever the interleaving", async () => {
    const store = new MemoryStateStore(); store.latencyMs = 1; const a = node(store); await a.p.open();
    const g = await a.p.mutate((e) => e.issueGrant(baseSpec())); if (!g.ok) throw new Error();
    const early = Array.from({ length: 15 }, (_, i) => a.p.request(a.broker, R(`e${i}`)));
    const revoke = a.p.mutate((e) => e.revoke(g.value.id));
    await revoke;
    const after = await Promise.all(Array.from({ length: 10 }, (_, i) => a.p.request(a.broker, R(`l${i}`))));
    await Promise.all(early);
    expect(after.every((r) => !r.receipt.disclosed && r.evaluation.reasons.includes("GRANT_REVOKED"))).toBe(true);
    const total = a.delivered.length; expect(total).toBeLessThanOrEqual(15);
  });
});

describe("duplicate deliveries", () => {
  it("the same request id is delivered once, in parallel and after a restart", async () => {
    const store = new MemoryStateStore(); const a = node(store); await a.p.open();
    await a.p.mutate((e) => e.issueGrant(baseSpec()));
    const [x, y] = await Promise.all([a.p.request(a.broker, R("same")), a.p.request(a.broker, R("same"))]);
    expect(a.delivered.length).toBe(1);
    expect([x.duplicate, y.duplicate].filter(Boolean).length).toBe(1);
    const b = node(store); await b.p.open();
    const z = await b.p.request(b.broker, R("same"));
    expect(z.duplicate).toBe(true); expect(b.delivered.length).toBe(0);
  });
});

describe("persistence failures fail closed", () => {
  it("if the reservation cannot be saved, nothing is sent and the one-time use is not lost", async () => {
    const store = new MemoryStateStore(); const a = node(store); await a.p.open();
    await a.p.mutate((e) => e.issueGrant(baseSpec({ mode: "one_time" })));
    store.failNextWrites = 1;
    const r = await a.p.request(a.broker, R("f1"));
    expect(a.delivered.length).toBe(0); expect(r.receipt.disclosed).toBe(false); expect(r.evaluation.reasons).toContain("PERSISTENCE_FAILURE");
    const ok = await a.p.request(a.broker, R("f2")); // storage recovered; the grant was not consumed by the failed attempt
    expect(ok.receipt.disclosed).toBe(true); expect(a.delivered.length).toBe(1);
  });
  it("if the final save fails after delivery, the instance degrades and refuses new requests until it can save again", async () => {
    const store = new MemoryStateStore(); const a = node(store); await a.p.open();
    await a.p.mutate((e) => e.issueGrant(baseSpec()));
    const origWrite = store.write.bind(store); let n = 0;
    store.write = async (s, rev) => { n++; if (n === 2) throw new Error("disk full"); return origWrite(s, rev); }; // 1st write: reservation, 2nd: final
    const first = await a.p.request(a.broker, R("d1"));
    expect(first.receipt.disclosed).toBe(true); expect(first.persisted).toBe(false); expect(a.p.degraded).toBe(true);
    store.write = async () => { throw new Error("still down"); };
    const second = await a.p.request(a.broker, R("d2"));
    expect(second.evaluation.reasons).toContain("PERSISTENCE_FAILURE"); expect(a.delivered.length).toBe(1);
    store.write = origWrite;
    const third = await a.p.request(a.broker, R("d3"));
    expect(third.receipt.disclosed).toBe(true); expect(a.p.degraded).toBe(false);
  });
  it("a failed save of a revoke is reported to the caller instead of silently succeeding", async () => {
    const store = new MemoryStateStore(); const a = node(store); await a.p.open();
    const g = await a.p.mutate((e) => e.issueGrant(baseSpec())); if (!g.ok) throw new Error();
    store.failNextWrites = 1;
    await expect(a.p.mutate((e) => e.revoke(g.value.id))).rejects.toThrow();
  });
  it("an unreadable store at startup is an error, not an empty state", async () => {
    const store = new MemoryStateStore(); store.failReads = true; const a = node(store);
    await expect(a.p.open()).rejects.toThrow();
  });
});

describe("crash between reserving and recording", () => {
  it("resolves as unknown after restart, keeps the use consumed and never retries", async () => {
    const store = new MemoryStateStore(); let snapshotAtDelivery: string | null = null;
    const crashSink: DisclosureSink = { async deliver() { snapshotAtDelivery = store.raw(); await new Promise(() => {}); } }; // the process "dies" here
    const a = node(store, { sink: crashSink }); await a.p.open();
    await a.p.mutate((e) => e.issueGrant(baseSpec({ mode: "one_time" })));
    void a.p.request(a.broker, R("crash"));
    await new Promise((r) => setTimeout(r, 50));
    expect(snapshotAtDelivery).not.toBeNull();
    const b = node(MemoryStateStore.fromRaw(snapshotAtDelivery));
    const { recovered } = await b.p.open();
    expect(recovered.length).toBe(1);
    const unknown = b.receipts.list().find((r) => r.execution.status === "unknown");
    expect(unknown?.disclosed).toBe(false);
    const retry = await b.p.request(b.broker, R("retry"));
    expect(retry.evaluation.reasons).toContain("ONE_TIME_CONSUMED"); expect(b.delivered.length).toBe(0);
  });
});

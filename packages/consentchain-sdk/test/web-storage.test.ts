import { describe, expect, it } from "vitest";
import { WrongPassphraseError, createKeyHeader, decryptJson, deriveKey, encryptJson, openKeyHeader } from "../src/web-storage.js";

const ITER = 1000; // low only for test speed; the shipped default is 600,000
describe("encryption at rest codec", () => {
  it("round-trips and does not contain the plaintext", async () => {
    const { key } = await createKeyHeader("correct horse battery staple", ITER);
    const env = await encryptJson(key, { secret: "FMA-DEMO-004217" }, "values");
    expect(JSON.stringify(env)).not.toContain("FMA-DEMO");
    expect(await decryptJson(key, env, "values")).toEqual({ secret: "FMA-DEMO-004217" });
  });
  it("uses a fresh IV every time", async () => {
    const { key } = await createKeyHeader("pw", ITER);
    const a = await encryptJson(key, 1, "x"), b = await encryptJson(key, 1, "x");
    expect(a.iv).not.toBe(b.iv); expect(a.ct).not.toBe(b.ct);
  });
  it("a wrong passphrase is rejected clearly", async () => {
    const { header } = await createKeyHeader("right", ITER);
    await expect(openKeyHeader("wrong", header)).rejects.toBeInstanceOf(WrongPassphraseError);
    await expect(openKeyHeader("right", header)).resolves.toBeTruthy();
  });
  it("tampering with the ciphertext, or moving it to another revision, is detected", async () => {
    const { key } = await createKeyHeader("pw", ITER);
    const env = await encryptJson(key, { a: 1 }, "state:5");
    const flipped = { ...env, ct: env.ct.slice(0, -4) + (env.ct.endsWith("AAAA") ? "BBBB" : "AAAA") };
    await expect(decryptJson(key, flipped, "state:5")).rejects.toBeInstanceOf(WrongPassphraseError);
    await expect(decryptJson(key, env, "state:6")).rejects.toBeInstanceOf(WrongPassphraseError);
  });
  it("keys are not extractable", async () => {
    const key = await deriveKey("pw", new Uint8Array(16), ITER);
    await expect(crypto.subtle.exportKey("raw", key)).rejects.toThrow();
  });
});

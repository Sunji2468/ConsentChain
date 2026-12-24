/**
 * Browser storage for consent state: IndexedDB with atomic compare-and-set, and optional passphrase-based encryption at rest (AES-GCM, PBKDF2).
 * Uses only Web Crypto and IndexedDB. No dependencies.
 *
 * What encryption here protects: data at rest in the browser profile (disk, backups, other users of the profile, a stolen copy of the database)
 * while the app is LOCKED. What it does NOT protect: anything while the app is unlocked. Script running in your page can read the unlocked
 * values, the key (it is non-extractable but usable) and the passphrase as typed. It is not a defense against malicious JavaScript in the
 * same trusted context, a compromised browser, or a weak passphrase. A forgotten passphrase cannot be recovered.
 */
import { PersistenceError, STATE_FORMAT, StaleStateError, type PersistedState, type StateStore } from "./storage.js";

const b64 = (u: Uint8Array) => { let s = ""; for (const x of u) s += String.fromCharCode(x); return btoa(s); };
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const enc = new TextEncoder(), dec = new TextDecoder();

export const KDF = { name: "PBKDF2", hash: "SHA-256", iterations: 600_000 } as const;
export class WrongPassphraseError extends Error { constructor() { super("The passphrase is wrong, or the stored data was altered."); this.name = "WrongPassphraseError"; } }

export interface KeyHeader { v: 1; kdf: "PBKDF2-SHA256"; iterations: number; salt: string; check: Envelope }
export interface Envelope { v: 1; iv: string; ct: string }

/** Derive a non-extractable AES-GCM key from a passphrase. */
export async function deriveKey(passphrase: string, salt: Uint8Array, iterations: number = KDF.iterations): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", enc.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: KDF.hash, salt: salt as BufferSource, iterations }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export async function encryptJson(key: CryptoKey, value: unknown, aad: string): Promise<Envelope> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(aad) }, key, enc.encode(JSON.stringify(value))));
  return { v: 1, iv: b64(iv), ct: b64(ct) };
}
export async function decryptJson<T>(key: CryptoKey, e: Envelope, aad: string): Promise<T> {
  try { return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(e.iv) as BufferSource, additionalData: enc.encode(aad) }, key, unb64(e.ct) as BufferSource))) as T; }
  catch { throw new WrongPassphraseError(); }
}

/** Create a header for a new passphrase, or open an existing one. Returns the key; the passphrase is not kept. */
export async function createKeyHeader(passphrase: string, iterations: number = KDF.iterations): Promise<{ header: KeyHeader; key: CryptoKey }> {
  const salt = crypto.getRandomValues(new Uint8Array(16)); const key = await deriveKey(passphrase, salt, iterations);
  return { key, header: { v: 1, kdf: "PBKDF2-SHA256", iterations, salt: b64(salt), check: await encryptJson(key, "consentchain-check", "check") } };
}
export async function openKeyHeader(passphrase: string, header: KeyHeader): Promise<CryptoKey> {
  const key = await deriveKey(passphrase, unb64(header.salt), header.iterations);
  if ((await decryptJson<string>(key, header.check, "check")) !== "consentchain-check") throw new WrongPassphraseError();
  return key;
}

interface Row { revision: number; plain?: PersistedState; sealed?: Envelope }

/** A tiny IndexedDB key-value wrapper. One object store, atomic read-modify-write inside a single transaction. */
export class IdbKv {
  private dbp: Promise<IDBDatabase> | null = null;
  constructor(readonly dbName: string) {}
  private db(): Promise<IDBDatabase> {
    return (this.dbp ??= new Promise((res, rej) => {
      if (typeof indexedDB === "undefined") return rej(new PersistenceError("IndexedDB is not available in this browser context."));
      const r = indexedDB.open(this.dbName, 1);
      r.onupgradeneeded = () => r.result.createObjectStore("kv");
      r.onsuccess = () => res(r.result); r.onerror = () => rej(new PersistenceError("Could not open the database.", r.error));
    }));
  }
  async get<T>(key: string): Promise<T | undefined> {
    const db = await this.db();
    return new Promise((res, rej) => { const q = db.transaction("kv").objectStore("kv").get(key); q.onsuccess = () => res(q.result as T | undefined); q.onerror = () => rej(new PersistenceError("read failed", q.error)); });
  }
  /** Atomic compare-and-set on the row's `revision` field. */
  async cas(key: string, expectedRevision: number, next: Row): Promise<void> {
    const db = await this.db();
    return new Promise((res, rej) => {
      const tx = db.transaction("kv", "readwrite"); const os = tx.objectStore("kv");
      const g = os.get(key);
      g.onsuccess = () => {
        const cur = (g.result as Row | undefined)?.revision ?? 0;
        if (cur !== expectedRevision) { rej(new StaleStateError()); tx.abort(); return; }
        try { os.put(next, key); } catch (e) { rej(new PersistenceError("write failed", e)); try { tx.abort(); } catch { /* already finished */ } }
      };
      g.onerror = () => rej(new PersistenceError("read failed", g.error));
      tx.oncomplete = () => res();
      tx.onerror = () => rej(new PersistenceError("write failed", tx.error));
      // An aborted transaction must never leave the caller waiting: a save that did not happen is a failure.
      tx.onabort = () => rej(new PersistenceError("write aborted", tx.error));
    });
  }
  async put(key: string, value: unknown): Promise<void> {
    const db = await this.db();
    return new Promise((res, rej) => { const tx = db.transaction("kv", "readwrite"); try { tx.objectStore("kv").put(value, key); } catch (e) { rej(new PersistenceError("write failed", e)); return; } tx.oncomplete = () => res(); tx.onerror = () => rej(new PersistenceError("write failed", tx.error)); tx.onabort = () => rej(new PersistenceError("write aborted", tx.error)); });
  }
  async delete(key: string): Promise<void> {
    const db = await this.db();
    return new Promise((res, rej) => { const tx = db.transaction("kv", "readwrite"); tx.objectStore("kv").delete(key); tx.oncomplete = () => res(); tx.onerror = () => rej(new PersistenceError("delete failed", tx.error)); });
  }
  async destroyDatabase(): Promise<void> {
    if (this.dbp) { (await this.dbp).close(); this.dbp = null; }
    await new Promise<void>((res, rej) => { const r = indexedDB.deleteDatabase(this.dbName); r.onsuccess = () => res(); r.onerror = () => rej(new PersistenceError("delete failed", r.error)); r.onblocked = () => res(); });
  }
}

/** Unencrypted IndexedDB store. For fictional demonstration data only. */
export class IndexedDbStateStore implements StateStore {
  protected kv: IdbKv;
  constructor(dbName: string) { this.kv = new IdbKv(dbName); }
  async read(): Promise<PersistedState | null> { const row = await this.kv.get<Row>("state"); return row?.plain ?? null; }
  async write(state: PersistedState, expectedRevision: number): Promise<void> { await this.kv.cas("state", expectedRevision, { revision: state.revision, plain: state }); }
  async clear(): Promise<void> { await this.kv.delete("state"); }
}

/** Encrypted IndexedDB store. The revision is stored in the clear (needed for compare-and-set) and bound into the ciphertext as authenticated data. */
export class EncryptedIndexedDbStateStore implements StateStore {
  private kv: IdbKv;
  constructor(dbName: string, private readonly key: CryptoKey) { this.kv = new IdbKv(dbName); }
  async read(): Promise<PersistedState | null> {
    const row = await this.kv.get<Row>("state"); if (!row?.sealed) return null;
    const st = await decryptJson<PersistedState>(this.key, row.sealed, `state:${row.revision}`);
    if (st.format !== STATE_FORMAT || st.revision !== row.revision) throw new PersistenceError("Stored state does not match its revision.");
    return st;
  }
  async write(state: PersistedState, expectedRevision: number): Promise<void> { await this.kv.cas("state", expectedRevision, { revision: state.revision, sealed: await encryptJson(this.key, state, `state:${state.revision}`) }); }
  async clear(): Promise<void> { await this.kv.delete("state"); }
}

/**
 * Passphrase-protected key-value area for values (the private vault). Values are decrypted into memory only while unlocked.
 * `lock()` drops the key and the plaintext. There is no recovery: lose the passphrase and the data is gone.
 */
export class SecureVaultStorage {
  private kv: IdbKv; private key: CryptoKey | null = null;
  constructor(readonly dbName: string) { this.kv = new IdbKv(dbName); }
  async exists(): Promise<boolean> { return !!(await this.kv.get<KeyHeader>("header")); }
  get unlocked() { return this.key !== null; }
  async create(passphrase: string, iterations?: number): Promise<void> {
    if (await this.exists()) throw new PersistenceError("A private vault already exists. Unlock it or erase it first.");
    const { header, key } = await createKeyHeader(passphrase, iterations); await this.kv.put("header", header); this.key = key;
  }
  async unlock(passphrase: string): Promise<void> {
    const header = await this.kv.get<KeyHeader>("header"); if (!header) throw new PersistenceError("No private vault exists yet.");
    this.key = await openKeyHeader(passphrase, header);
  }
  lock() { this.key = null; }
  keyOrThrow(): CryptoKey { if (!this.key) throw new PersistenceError("The private vault is locked."); return this.key; }
  async load(): Promise<Record<string, string>> { const row = await this.kv.get<Envelope>("values"); return row ? decryptJson(this.keyOrThrow(), row, "values") : {}; }
  async save(values: Record<string, string>): Promise<void> { await this.kv.put("values", await encryptJson(this.keyOrThrow(), values, "values")); }
  stateStore(dbName = `${this.dbName}-state`): EncryptedIndexedDbStateStore { return new EncryptedIndexedDbStateStore(dbName, this.keyOrThrow()); }
  /** Irreversibly delete the vault, its state and its header. */
  async erase(stateDbName = `${this.dbName}-state`): Promise<void> { this.key = null; await this.kv.destroyDatabase(); await new IdbKv(stateDbName).destroyDatabase(); }
}

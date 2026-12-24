import { FIELD_CATALOG, SYNTHETIC_PROFILE } from "@consentchain/demo-fixtures";
import type { FieldDefinition, Vault } from "consentchain-sdk";
import { Observable } from "./store";

const DEMO_KEY = "consentchain.demo-vault.v1";

/** Where vault values are saved. `demo`: plain localStorage, fictional values only. `private`: an encrypted backend supplied after unlock. `none`: memory only. */
export type VaultBackend =
  | { kind: "demo" }
  | { kind: "none" }
  | { kind: "private"; save(values: Record<string, string>): Promise<void> };

/**
 * Vault of field values. Two clearly separate modes:
 *  - demo: SYNTHETIC values, plain localStorage under a demo-only key. Never use real data here.
 *  - private: starts empty, values live in memory only while unlocked and are saved encrypted by the backend (see docs/STORAGE_ARCHITECTURE.md).
 * Credential-class fields can never be stored in either mode.
 */
export class VaultStore implements Vault {
  readonly store: Observable<Record<string, string>>;
  readonly catalog: FieldDefinition[] = FIELD_CATALOG;
  /** Set when the last save failed. The UI shows it; values stay in memory. */
  readonly saveError = new Observable<string | null>(null);
  readonly mode: "demo" | "private" | "isolated";
  private backend: VaultBackend;

  constructor(opts: { persistent?: boolean; backend?: VaultBackend; initial?: Record<string, string> } = {}) {
    const backend = opts.backend ?? (opts.persistent === false ? { kind: "none" } : { kind: "demo" });
    this.backend = backend;
    this.mode = backend.kind === "private" ? "private" : backend.kind === "none" ? "isolated" : "demo";
    if (backend.kind === "private") { this.store = new Observable({ ...(opts.initial ?? {}) }); return; }
    let initial: Record<string, string> = { ...SYNTHETIC_PROFILE };
    try {
      const saved = backend.kind === "demo" && typeof localStorage !== "undefined" ? localStorage.getItem(DEMO_KEY) : null;
      if (saved) initial = { ...initial, ...(JSON.parse(saved) as Record<string, string>) };
    } catch { /* ignore corrupt storage */ }
    this.store = new Observable(initial);
  }

  read(fieldId: string): string | undefined { return this.store.get()[fieldId]; }

  private async persist(v: Record<string, string>) {
    try {
      if (this.backend.kind === "demo") localStorage.setItem(DEMO_KEY, JSON.stringify(v));
      else if (this.backend.kind === "private") await this.backend.save(v);
      this.saveError.set(null);
    } catch (e) { this.saveError.set(e instanceof Error ? e.message : "Could not save"); }
  }

  /** Credential fields are not editable: this app never stores secrets for agents. */
  edit(fieldId: string, value: string): boolean {
    const def = this.catalog.find((f) => f.id === fieldId);
    if (!def || def.sensitivity === "credential") return false;
    const next = { ...this.store.get(), [fieldId]: value.slice(0, 200) };
    this.store.set(next); void this.persist(next); return true;
  }
  remove(fieldId: string): boolean {
    const def = this.catalog.find((f) => f.id === fieldId);
    if (!def || def.sensitivity === "credential") return false;
    const next = { ...this.store.get() }; delete next[fieldId];
    this.store.set(next); void this.persist(next); return true;
  }
  /** Demo: restore the built-in fictional profile. Private: remove every stored value. */
  reset() {
    const next = this.mode === "private" ? {} : { ...SYNTHETIC_PROFILE };
    if (this.backend.kind === "demo") { try { localStorage.removeItem(DEMO_KEY); } catch { /* ignore */ } }
    this.store.set(next); if (this.backend.kind === "private") void this.persist(next);
  }
  /** Remove all stored values (credential canaries in the demo are kept only so tests can detect leaks). */
  clearAll() {
    const next = this.mode === "private" ? {} : Object.fromEntries(Object.entries(SYNTHETIC_PROFILE).filter(([k]) => k.startsWith("credential.")));
    if (this.backend.kind === "demo") { try { localStorage.removeItem(DEMO_KEY); } catch { /* ignore */ } }
    this.store.set(next); if (this.backend.kind === "private") void this.persist(next);
  }
  values(): string[] { return Object.values(this.store.get()); }
}

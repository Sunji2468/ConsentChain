import { FIELD_CATALOG, SYNTHETIC_PROFILE } from "@consentchain/demo-fixtures";
import type { FieldDefinition, Vault } from "consentchain-sdk";
import { Observable } from "./store";

const KEY = "consentchain.demo-vault.v1";

/**
 * Local-only vault of SYNTHETIC values. Stored in this browser's localStorage so edits survive reloads.
 * Never sent anywhere by this code. Credential-class fields hold synthetic canaries only and cannot be edited into real secrets by design.
 */
export class VaultStore implements Vault {
  readonly store: Observable<Record<string, string>>;
  readonly catalog: FieldDefinition[] = FIELD_CATALOG;
  constructor(private readonly persistent = true) {
    let initial = { ...SYNTHETIC_PROFILE };
    try {
      const saved = !persistent ? null : typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
      
      if (saved) initial = { ...initial, ...(JSON.parse(saved) as Record<string, string>) };
    } catch { /* ignore corrupt storage */ }
    this.store = new Observable(initial);
  }
  read(fieldId: string): string | undefined {
    return this.store.get()[fieldId];
  }
  private persist(v: Record<string, string>) {
    if (!this.persistent) return;
    try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* storage unavailable */ }
  }
  /** Credential fields are not editable: the demo never stores user-supplied secrets. */
  edit(fieldId: string, value: string): boolean {
    const def = this.catalog.find((f) => f.id === fieldId);
    if (!def || def.sensitivity === "credential") return false;
    const next = { ...this.store.get(), [fieldId]: value.slice(0, 200) };
    this.store.set(next);
    this.persist(next);
    return true;
  }
  remove(fieldId: string): boolean {
    const def = this.catalog.find((f) => f.id === fieldId);
    if (!def || def.sensitivity === "credential") return false;
    const next = { ...this.store.get() };
    delete next[fieldId];
    this.store.set(next);
    this.persist(next);
    return true;
  }
  /** Clear all stored data and restore the built-in synthetic profile. */
  reset() {
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
    this.store.set({ ...SYNTHETIC_PROFILE });
  }
  clearAll() {
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
    this.store.set({ ...Object.fromEntries(Object.entries(SYNTHETIC_PROFILE).filter(([k]) => k.startsWith("credential."))) });
  }
  values(): string[] {
    return Object.values(this.store.get());
  }
}

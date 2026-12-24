import { SecureVaultStorage, WrongPassphraseError } from "consentchain-sdk/web-storage";
import { Enforcement, enforcement, setEnforcement } from "./enforcement";
import { VaultStore } from "./vault";

/**
 * Storage modes.
 *  demo    : fictional data. Plain localStorage vault and unencrypted IndexedDB state under demo-only names. Always available. Public builds use only this.
 *  private : for real information. Vault values and state are encrypted at rest with a passphrase-derived key. Disabled unless the build sets
 *            VITE_ENABLE_PRIVATE_MODE=1. NOT enabled in public demonstrations: the protections are implemented but have not had independent review.
 */
export type Mode = "demo" | "private";
const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
export const PRIVATE_MODE_AVAILABLE = env.VITE_ENABLE_PRIVATE_MODE === "1";
const MODE_KEY = "consentchain.mode";
const PRIVATE_DB = "consentchain-private-v1";
const AUTO_LOCK_MS = 10 * 60_000;

export function getMode(): Mode {
  if (!PRIVATE_MODE_AVAILABLE) return "demo";
  try { return localStorage.getItem(MODE_KEY) === "private" ? "private" : "demo"; } catch { return "demo"; }
}
/** Switching modes reloads the page so one mode's in-memory data can never leak into the other. */
export function switchMode(mode: Mode) {
  if (mode === "private" && !PRIVATE_MODE_AVAILABLE) return;
  try { localStorage.setItem(MODE_KEY, mode); } catch { /* ignore */ }
  location.reload();
}

const vaultStorage = new SecureVaultStorage(PRIVATE_DB);
export const privateVaultExists = () => vaultStorage.exists();

export type BootResult = { ok: true } | { ok: false; reason: "locked" | "unreadable"; message: string };

/** Demo boot: load the saved demo state. If storage is unavailable the app still works in memory and says so. */
export async function bootDemo(): Promise<BootResult> {
  try { await enforcement.init(); return { ok: true }; }
  catch (e) {
    if (e instanceof Error && /IndexedDB is not available/.test(e.message)) { enforcement.persistence = undefined; enforcement.storage.set({ ok: true, mode: "memory", message: "This browser context cannot save permissions, so they will be lost on reload." }); return { ok: true }; }
    return { ok: false, reason: "unreadable", message: e instanceof Error ? e.message : "Saved state could not be read." };
  }
}

/** Private boot: create or unlock the encrypted vault, then replace the app-wide instance. The passphrase is not stored. */
export async function bootPrivate(passphrase: string, create: boolean): Promise<BootResult> {
  try {
    if (create) await vaultStorage.create(passphrase); else await vaultStorage.unlock(passphrase);
    const values = await vaultStorage.load();
    const vault = new VaultStore({ backend: { kind: "private", save: (v) => vaultStorage.save(v) }, initial: values });
    const next = new Enforcement({ vault, store: vaultStorage.stateStore() });
    await next.init();
    setEnforcement(next);
    armAutoLock();
    return { ok: true };
  } catch (e) {
    vaultStorage.lock();
    return { ok: false, reason: e instanceof WrongPassphraseError ? "locked" : "unreadable", message: e instanceof Error ? e.message : "Could not open the private vault." };
  }
}

/** Locking reloads the page: the key and decrypted values exist only in memory, so a reload discards them. */
export function lockNow() { vaultStorage.lock(); location.reload(); }
function armAutoLock() {
  let t = window.setTimeout(lockNow, AUTO_LOCK_MS);
  const bump = () => { window.clearTimeout(t); t = window.setTimeout(lockNow, AUTO_LOCK_MS); };
  for (const ev of ["pointerdown", "keydown", "visibilitychange"]) window.addEventListener(ev, bump, { passive: true });
}
/** Irreversibly erase the private vault and its saved state. */
export async function erasePrivateData() { await vaultStorage.erase(); try { localStorage.removeItem(MODE_KEY); } catch { /* ignore */ } location.reload(); }

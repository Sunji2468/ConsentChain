import type { GrantMode } from "consentchain-sdk";
import { Observable } from "./store";

/** The user's default sharing rules. Defaults only pre-fill the consent form: they never grant anything by themselves and cannot widen a request. */
export interface Preferences { defaultMode: GrantMode; defaultMinutes: number; defaultDelegable: boolean; onboarded: boolean }
const KEY = "consentchain.prefs.v1";
const DEFAULTS: Preferences = { defaultMode: "one_time", defaultMinutes: 15, defaultDelegable: false, onboarded: false };
function load(): Preferences { try { return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Preferences>) }; } catch { return DEFAULTS; } }
export const preferences = new Observable<Preferences>(load());
export function setPreferences(p: Partial<Preferences>) { const next = { ...preferences.get(), ...p }; preferences.set(next); try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage unavailable */ } }

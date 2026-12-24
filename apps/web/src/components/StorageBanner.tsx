import { enforcement } from "../core/enforcement";
import { useObservable } from "../hooks";

/** Shown only when something about saving matters to the user: it failed, or this context cannot save at all. */
export function StorageBanner() {
  const st = useObservable(enforcement.storage);
  if (st.ok && st.mode !== "memory") return null;
  if (st.ok && !st.message) return null;
  return <p role={st.ok ? "status" : "alert"} className={`notice ${st.ok ? "" : "warn"} storage-banner`}><strong>{st.ok ? "Not saved." : "Saving problem."}</strong> {st.message}</p>;
}

import { useSyncExternalStore } from "react";
import type { Observable } from "./core/store";
import { enforcement } from "./core/enforcement";

export function useObservable<T>(o: Observable<T>): T {
  return useSyncExternalStore(o.subscribe, o.get, o.get);
}
/** Re-render when grants or statuses change in the engine. */
export function useEngineVersion(): number {
  return useObservable(enforcement.version);
}

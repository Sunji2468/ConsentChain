/** Tiny observable store usable with useSyncExternalStore. */
export class Observable<T> {
  private listeners = new Set<() => void>();
  constructor(private value: T) {}
  get = (): T => this.value;
  set(next: T) {
    this.value = next;
    for (const l of this.listeners) l();
  }
  update(fn: (v: T) => T) {
    this.set(fn(this.value));
  }
  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };
}

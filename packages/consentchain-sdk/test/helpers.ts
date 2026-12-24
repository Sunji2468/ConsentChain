import { ConsentEngine, type FieldDefinition, type NetworkIdentity, type GrantSpec } from "../src/index.js";

export const catalog: FieldDefinition[] = [
  { id: "identity.name", label: "Name", category: "Identity", sensitivity: "ordinary" },
  { id: "availability.days", label: "Days", category: "Availability", sensitivity: "ordinary" },
  { id: "insurance.policy_ref", label: "Policy", category: "Insurance", sensitivity: "sensitive" },
  { id: "insurance.provider", label: "Provider", category: "Insurance", sensitivity: "ordinary" },
  { id: "transport.pickup_area", label: "Pickup", category: "Transport", sensitivity: "ordinary" },
  { id: "credential.secret", label: "Secret", category: "Credentials", sensitivity: "credential" },
];
export const net = (origin: string, network: string): NetworkIdentity => ({ origin, network });
export const coordinator = net("https://hub.test", "coordinator");
export const scheduling = net("https://sched.test", "scheduling");
export const transport = net("https://ride.test", "transport");
export const transportOther = net("https://ride.test", "transport_other"); // same origin, different network
export const helper = net("https://helper.test", "helper");
export const SESSION = "sess-1";

export function makeClock(start = 1_000_000) {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; }, set: (v: number) => { t = v; } };
}
export function setup(opts: { consequential?: string[]; maxRequests?: number } = {}) {
  const clock = makeClock();
  const engine = new ConsentEngine({ catalog, now: clock.now, consequentialOperations: opts.consequential, maxRequestsPerSession: opts.maxRequests });
  return { engine, clock };
}
export const baseSpec = (over: Partial<GrantSpec> = {}): GrantSpec => ({
  principal: coordinator, destination: scheduling, operations: ["schedule"], purpose: "book", fields: ["identity.name", "availability.days"],
  mode: "session", sessionId: SESSION, ...over,
});
export const req = (over: Record<string, unknown> = {}) => ({
  requestId: `r${Math.random().toString(36).slice(2)}`, principal: coordinator, destination: scheduling, operation: "schedule",
  purpose: "book", fields: ["identity.name"], sessionId: SESSION, ...over,
});

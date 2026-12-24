import { z } from "zod";

/** Sensitivity classes. `credential` fields can never be released through a grant. */
export const Sensitivity = z.enum(["ordinary", "sensitive", "credential"]);
export type Sensitivity = z.infer<typeof Sensitivity>;

const fieldId = z.string().regex(/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/, "field ids look like category.name");
const opName = z.string().regex(/^[a-z][a-z0-9_]{0,63}$/);
const timestamp = z.number().int().nonnegative(); // epoch milliseconds

/**
 * A network identity. Per the Open Agentic Web spec a peer network is identified by
 * its site base plus its published network name, not by origin alone. Two networks on
 * the same origin are different destinations.
 */
export const NetworkIdentity = z.object({
  origin: z.string().refine((u) => {
    try {
      const p = new URL(u);
      return (p.protocol === "https:" || p.protocol === "http:") && p.origin === u;
    } catch {
      return false;
    }
  }, "origin must be http(s)://host[:port] with no path"),
  network: z.string().regex(/^[A-Za-z0-9_.-]{1,80}$/),
});
export type NetworkIdentity = z.infer<typeof NetworkIdentity>;

export const FieldDefinition = z.object({
  id: fieldId,
  label: z.string().min(1).max(80),
  category: z.string().min(1).max(40),
  sensitivity: Sensitivity,
});
export type FieldDefinition = z.infer<typeof FieldDefinition>;

export const GrantMode = z.enum(["one_time", "session", "time_limited"]);
export type GrantMode = z.infer<typeof GrantMode>;

export const DelegationRule = z.object({
  /** Whether the holder may pass any part of this grant to another principal. */
  allowed: z.boolean(),
  /** Maximum number of delegation hops below this grant. */
  maxDepth: z.number().int().min(0).max(5).default(0),
  /** Networks a child grant may name as its destination. The parent's own destination is always allowed when delegation is allowed. */
  allowedDestinations: z.array(NetworkIdentity).default([]),
});
export type DelegationRule = z.infer<typeof DelegationRule>;

/** A user-issued (or delegated) grant. Immutable once issued; status lives in the store. */
export const Grant = z.object({
  id: z.string().min(1),
  issuer: z.enum(["user", "delegation"]),
  /** The network that is allowed to ask. */
  principal: NetworkIdentity,
  /** The exact network that may receive the fields. */
  destination: NetworkIdentity,
  operations: z.array(opName).min(1),
  purpose: z.string().min(1).max(120),
  fields: z.array(fieldId).min(1),
  mode: GrantMode,
  issuedAt: timestamp,
  /** null only for `session` grants, which end with the session. */
  expiresAt: timestamp.nullable(),
  /** null means unlimited within the validity window. One-time grants are forced to 1. */
  maxUses: z.number().int().positive().nullable(),
  sessionId: z.string().min(1),
  delegation: DelegationRule,
  parentGrantId: z.string().nullable().default(null),
  depth: z.number().int().min(0).max(5).default(0),
});
export type Grant = z.infer<typeof Grant>;

export const ConsentRequest = z.object({
  requestId: z.string().min(1),
  principal: NetworkIdentity,
  destination: NetworkIdentity,
  operation: opName,
  purpose: z.string().min(1).max(120),
  fields: z.array(z.string()).min(1).max(32),
  /** The grant the caller claims. Optional: the engine will look for one. */
  grantId: z.string().optional(),
  sessionId: z.string().min(1),
  /**
   * For consequential operations: digest of the exact reviewed request, produced by
   * `bindRequest` when the user approved it.
   */
  confirmationDigest: z.string().optional(),
});
export type ConsentRequest = z.infer<typeof ConsentRequest>;

export const Decision = z.enum(["permit", "deny", "needs_consent"]);
export type Decision = z.infer<typeof Decision>;

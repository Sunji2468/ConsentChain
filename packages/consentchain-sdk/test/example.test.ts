import { describe, expect, it } from "vitest";
import { run } from "../../../examples/minimal-agent/agent";

describe("minimal third-party agent example", () => {
  it("shows the documented behavior using only the public API", async () => {
    const r = await run();
    expect(r.steps.first.decision).toBe("needs_consent");
    expect(r.steps.allowed.execution).toBe("delivered");
    expect(r.steps.overreach.decision).toBe("deny");
    expect(r.steps.secret.reason).toBe("FIELD_CREDENTIAL_NEVER");
    expect(r.steps.widenDelegation).toContain("DELEGATION_ESCALATION_FIELDS");
    expect(r.steps.afterRevoke.reason).toBe("GRANT_REVOKED");
    expect(r.receivedByRecipient).toEqual(["identity.name"]); // nothing else ever crossed
    expect(JSON.stringify(r)).not.toContain("Avery Quinn");
    expect(JSON.stringify(r)).not.toContain("never-released");
  });
});

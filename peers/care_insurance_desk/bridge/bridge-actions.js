// Shares this site's public, fictional read with other agent sites through the action bridge.
// It returns only what the public page already shows, so every site may call it ("*"). Nothing personal, no writes.
import { SiteData } from "../site-data.js";
export class BridgeActions {
  static registerActions(actions) {
    actions.register({
      name: "get_accepted_plans",
      description: "Read the fictional insurance desk's accepted plans. Public data. Verifies nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: { type: "object", additionalProperties: false, properties: {} },
      execute: () => ({ fictional: true, plans: SiteData.plans }),
    });
  }
}
export const registerActions = BridgeActions.registerActions;

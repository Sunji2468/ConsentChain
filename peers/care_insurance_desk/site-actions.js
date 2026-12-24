// Registers this site's read action with the reference runtime for its own page.
import { SiteData } from "./site-data.js";
export class SiteActions {
  static registerActions(actions) {
    actions.register({
      name: "get_accepted_plans",
      description: "Read the fictional insurance desk's accepted plans. Public data. Verifies nothing.",
      effect: "read",
      inputSchema: { type: "object", additionalProperties: false, properties: {} },
      execute: () => ({ fictional: true, plans: SiteData.plans }),
    });
  }
}
export const registerActions = SiteActions.registerActions;

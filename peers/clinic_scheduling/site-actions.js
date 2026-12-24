// Registers this site's read action with the reference runtime for its own page.
import { SiteData } from "./site-data.js";
export class SiteActions {
  static registerActions(actions) {
    actions.register({
      name: "get_open_slots",
      description: "Read the fictional clinic's open check-up slots (day, time, kind). Public data. Books nothing.",
      effect: "read",
      inputSchema: { type: "object", additionalProperties: false, properties: {} },
      execute: () => ({ fictional: true, slots: SiteData.slots }),
    });
  }
}
export const registerActions = SiteActions.registerActions;

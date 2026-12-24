// Registers this site's read action with the reference runtime for its own page.
import { SiteData } from "./site-data.js";
export class SiteActions {
  static registerActions(actions) {
    actions.register({
      name: "get_rooms",
      description: "Read the fictional hotel's room types and indicative nightly rates (made-up numbers). Public data. Books nothing.",
      effect: "read",
      inputSchema: { type: "object", additionalProperties: false, properties: {} },
      execute: () => ({ fictional: true, rooms: SiteData.rooms }),
    });
  }
}
export const registerActions = SiteActions.registerActions;

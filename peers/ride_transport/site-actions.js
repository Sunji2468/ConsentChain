// Registers this site's read action with the reference runtime for its own page.
import { SiteData } from "./site-data.js";
export class SiteActions {
  static registerActions(actions) {
    actions.register({
      name: "get_service_zones",
      description: "Read the fictional ride desk's service zones and pickup windows. Public data. Books no ride.",
      effect: "read",
      inputSchema: { type: "object", additionalProperties: false, properties: {} },
      execute: () => ({ fictional: true, zones: SiteData.zones }),
    });
  }
}
export const registerActions = SiteActions.registerActions;

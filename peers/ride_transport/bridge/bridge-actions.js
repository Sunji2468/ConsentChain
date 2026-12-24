// Shares this site's public, fictional read with other agent sites through the action bridge.
// It returns only what the public page already shows, so every site may call it ("*"). Nothing personal, no writes.
import { SiteData } from "../site-data.js";
export class BridgeActions {
  static registerActions(actions) {
    actions.register({
      name: "get_service_zones",
      description: "Read the fictional ride desk's service zones and pickup windows. Public data. Books no ride.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: { type: "object", additionalProperties: false, properties: {} },
      execute: () => ({ fictional: true, zones: SiteData.zones }),
    });
  }
}
export const registerActions = BridgeActions.registerActions;

// Registers ConsentChain's trusted capabilities with the Open Agentic Web reference runtime.
// agent-manifest.json loads this module through "actions.module"; only names listed in
// "actions.agentTools" become model tools (website_<name>).
//
// The definitions come from the page's enforcement boundary (apps/web/src/core/enforcement.ts).
// Each disclosure action is bound to ONE destination network when it is created. The model supplies only
// field ids, and a deterministic policy engine decides before any value is read from the vault.
const BRIDGE = Symbol.for("consentchain.runtime-bridge");

export class SiteActions {
  /**
   * Register every action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    const bridge = globalThis[BRIDGE];
    if (!bridge) throw new Error("ConsentChain enforcement core is not initialised on this page.");
    for (const def of bridge.actionDefinitions()) actions.register(def);
  }
}
export const registerActions = SiteActions.registerActions;

# Design
See THREAT_MODEL.md and SPEC_COMPLIANCE.md. Flow: model -> field ids -> site action (bound to one destination) -> `DisclosureBroker` -> `ConsentEngine.authorize` -> vault read -> recipient sink -> receipt. UI reads engine events and the receipt log; edges come from recorded events only.

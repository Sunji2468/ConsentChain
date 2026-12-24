
## Travel scenario

- The travel scenario is verified end to end only with the scripted development provider, which is deterministic and is not a language model. Behavior with a real model is unverified until `tests/e2e/real-model.e2e.mjs` runs with credentials.
- The hotel and transfer peers return what they need. They hold nothing and book nothing. Receipts show consent decisions and field names delivered, not reservations.
- If a user approves fewer fields than an agent asked for, the whole request is refused, because a grant must cover every requested field. The agent has to ask again with fewer fields.

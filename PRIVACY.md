# Privacy and data handling

| Data | Where it lives | Leaves the browser? |
|---|---|---|
| Profile values | Demo: fictional values in `localStorage`. Private mode (opt-in builds): encrypted in IndexedDB, decrypted in memory only while unlocked | Only to a recipient, only after a policy permit and the visitor's approval. Never to a model, a URL or a log |
| Grants, receipts, activity (field names only) | IndexedDB in this browser: unencrypted in demo mode, encrypted in private mode | No (export is a local download) |
| Receipts | Field names, decisions, reasons, ids, timestamps | No values ever |
| Theme | `localStorage` | No |
| Inference provider settings and key | The reference runtime's own storage (origin-scoped), entered by the visitor | Key goes only to the chosen router. ConsentChain code never reads it |
| Chat text and tool results | The chosen model provider | Yes: the provider receives agent instructions, your messages, and tool results (decisions and field names) |
| Peer manifests and networks | Fetched from the peer origin after your consent | The peer sees an ordinary GET without cookies or credentials |

Use made-up values only. Do not enter real passwords, SSNs, card numbers or health records. Clear data: Passport → *Clear my data*.
Once a recipient has a value, ConsentChain cannot make it forget. Purpose labels are not proof of how a recipient uses data.

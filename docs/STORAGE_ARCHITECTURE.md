# Storage architecture (phase 9)

Status: implemented and tested; **not independently reviewed**. Private mode is therefore disabled in public builds. Public demonstrations stay fictional-only.

## Audit of what existed
Before this phase: the vault was plain `localStorage` (synthetic values); grants, receipts and activity lived only in memory and vanished on reload. Acceptable for a fictional demo, not for real information. A reload also silently reset revocations, which for a real deployment would mean a revoked grant could not be "revoked" in any lasting sense.

## Two modes, kept apart
| | Demo mode (default, public builds) | Private mode (opt-in builds) |
|---|---|---|
| Data | Fictional only | The user's own information |
| Vault values | Plain `localStorage` under a demo-only key | Memory only while unlocked; encrypted in IndexedDB (`consentchain-private-v1`) |
| Grants, receipts, activity | Unencrypted IndexedDB (`consentchain-demo-v1`) | Encrypted IndexedDB (`consentchain-private-v1-state`) |
| Availability | Always | Only if the build sets `VITE_ENABLE_PRIVATE_MODE=1`. A public build ignores the saved mode flag (tested) |
| Switching | Reloads the page, so one mode's memory never reaches the other | same |
The UI says which mode is active. Private mode never shows the fictional profile.

## What is persisted and the rules that hold (SDK `ConsentPersistence`, 18 tests)
Grants and delegation links, revocation tombstones, ended sessions, use counts, request budgets, reservations, receipts (hash chain verified on load; a broken chain is rejected, not repaired), activity (field names only), and recorded results by request id.
1. **Reserve before release.** A use is saved *before* any value is read. If it cannot be saved, nothing is sent and the use is returned.
2. **One request id, one delivery.** A repeat returns the first result (`duplicate`). Survives restarts.
3. **Fail closed.** If the final save fails after a delivery, the instance is `degraded` and refuses new requests (`PERSISTENCE_FAILURE`) until saving works again. An unreadable store at startup is an error, never an empty state.
4. **Crash recovery.** A request that reserved a use but has no recorded outcome is resolved as `unknown` on the next start, keeps its use consumed and is never retried.
5. **Monotonic time.** The engine remembers the latest time it saw. Rolling the device clock back cannot re-activate an expired grant.
6. **Serialization.** One lock per state (Web Locks across tabs; a promise chain in tests) plus compare-and-set on a revision, so even a writer without the lock cannot overwrite newer state. Each request first imports the latest saved state, so a revocation made in another tab is seen before the next decision.
Tested: 25 parallel requests on a one-time grant deliver once; two tabs deliver once; stale writers cannot double-spend; revoke-then-request never delivers; duplicates; save failures; crash between reserve and record; clock rollback; tampered receipts. Four deliberate sabotages of these rules each made tests fail. In Chrome (`persistence.e2e.mjs`): reload, second tab, injected save failure, corrupt storage.
Not covered: truly simultaneous writes from separate browser profiles (not a supported setup); an attacker with write access to the profile who restores an *older valid copy* of the database (rollback, see below).

## Encryption at rest (private mode)
- Key: passphrase → PBKDF2-SHA-256, 600,000 iterations, random 16-byte salt → AES-GCM-256 CryptoKey, **non-extractable**, held in memory only.
- Each record is AES-GCM with a fresh 12-byte IV. State records bind their revision as authenticated data, so ciphertext cannot be moved to another revision.
- The passphrase is checked with an encrypted known value, so a wrong passphrase fails clearly. The passphrase itself is never stored.
- Plaintext values are decrypted into memory only while unlocked. **Lock** and auto-lock (10 minutes idle) reload the page, which discards the key and plaintext.
- Credential-class fields (passwords, tokens) cannot be stored in either mode.

## Session handling
The app session id lives in `sessionStorage`: it survives a reload of the same tab and ends with the tab. Grants are bound to the session that issued them, so a new tab or browser session sees earlier grants as stored but cannot use them (a new request asks again). This is deliberate: "this session" means this browsing session.

## What this does and does not protect
Protects: stored data at rest while locked (disk, browser-profile backup, another OS user, copy of the database) against someone without the passphrase.
Does **not** protect:
- Anything while unlocked. Script running in the same page can read plaintext values, call the registered actions and use the key. **Encryption does not defend against malicious JavaScript in the same trusted application context**, a compromised browser, a malicious extension, or malware.
- A weak passphrase (offline guessing is limited only by PBKDF2 cost).
- Rollback: someone with profile write access can restore an older valid database copy (for example, to bring back a revoked grant). The monotonic clock and revision binding do not stop this. A server-side or hardware-backed counter would be needed.
- Metadata: database names, record sizes, revision counters and timestamps are visible.
- Network exposure: values delivered to a recipient are outside this system.

## Trusted execution boundary
Inside the boundary (trusted to hold plaintext and enforce policy): the browser tab running the ConsentChain app origin, its JavaScript (including the SDK and every dependency in the bundle), the Web Crypto implementation, and the user's browser profile and operating system while the vault is unlocked.

Outside the boundary (never given vault values by ConsentChain, and not trusted to behave): the language model and its router, peer agent sites, the runtime's sandbox worker, and any agent. They see field names and decisions. Values leave the boundary only through a disclosure action to one destination after a policy permit and, for irreversible disclosures, user confirmation.

Same-origin code is inside the boundary by construction: the runtime loads `/site-actions.js` from this origin and those actions can read the vault. A cross-site-scripting flaw, a malicious dependency or a hostile extension therefore defeats both encryption and policy. Content-Security-Policy and a pinned dependency set reduce that risk but do not remove it. This has had no independent security review.

## Key management and recovery
No server, no escrow, no recovery. A forgotten passphrase means the encrypted data is unrecoverable; the user can only erase and start again (**Erase private data** deletes the databases). There is no passphrase change flow yet, no WebAuthn/PRF key wrapping, no encrypted backup export. These are listed as future work, not implied.

## Review status and rule for public demonstrations
Until an independent review of this design and code is complete, public demonstrations and the hosted site use demo mode only, with fictional information. `PRIVATE_MODE_AVAILABLE` is false unless a builder explicitly opts in.

# Changelog
## 0.1.0 (unreleased, not published)
- Policy engine, delegation, revocation, brokered disclosure, receipts, nsDeploy action adapter.
- `ConsentPersistence` with `StateStore`, `MemoryStateStore`, `MemoryLock`, `WebLock`; reason codes `PERSISTENCE_FAILURE` and `DUPLICATE_REQUEST`.
- `consentchain-sdk/web-storage`: `IndexedDbStateStore`, `EncryptedIndexedDbStateStore`, `SecureVaultStorage`.
- Depends on `zod` 4 (zod 3 releases carry advisory GHSA-mrhx-c7xc-m3w5, which has no 3.x fix).
- ESM only.

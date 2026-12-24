# Requirements (EARS summary)
1. When an agent requests fields, the system shall evaluate them deterministically against user grants before any value is read.
2. If a request is missing a grant, uses an expired or revoked grant, names a different destination network, operation or purpose, or lists an ungranted field, then the system shall deny it and deliver nothing.
3. The system shall never release credential-class fields.
4. When a grant is delegated, the child shall not exceed the parent in fields, operations, destination, expiry, uses, depth or delegation rights.
5. When a grant is revoked, the system shall deny the next request using it or any descendant.
6. The system shall record a receipt per decision that separates evaluation from delivery and holds no values.
7. If a delivery outcome is unknown, then the system shall report unknown and shall not retry.
8. The site shall publish a conforming manifest and network and run them in the unmodified reference runtime.
9. The UI shall support keyboard, screen readers, reduced motion, 320-1440px, light and dark, and never rely on color alone.

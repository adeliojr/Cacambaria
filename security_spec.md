# Security Specification — Caçambaria Firestore Rules

## 1. Data Invariants

1. **PII Isolation (LGPD)**: Documents in `/visitors/{visitorId}` and `/visits/{visitId}` contain sensitive PII (`cpf`, `whatsapp`, `email`, `fullName`). Reads (`get`, `list`) are strictly restricted to verified admins (`isAdmin()`) or the authenticated owner (`resource.data.ownerId == request.auth.uid`). Blanket `isSignedIn()` reads are forbidden.
2. **Relational Integrity (Master Gate)**: A `/visits/{visitId}` document cannot exist without referencing an existing `/visitors/{visitorId}` document owned by the caller (or created by an admin).
3. **LGPD Consent Mandate**: Every `/visitors/{visitorId}` document must have `lgpdAccepted == true`.
4. **Temporal Integrity**: `createdAt` on create and `updatedAt` on update must strictly equal `request.time`. Client-forged timestamps are rejected.
5. **Immutable Ownership & Audit Fields**: `ownerId`, `cpf`, `lgpdAccepted`, and `createdAt` cannot be modified after creation by non-admin users.
6. **Strict Schema & Size Bounds**: Every string field enforces exact `minLength`/`maxLength` and regex patterns matching `firebase-blueprint.json`. Shadow fields are blocked via `hasOnly()`.
7. **Admin Protection**: Only verified admins (`email == 'adeliojr@gmail.com' && email_verified == true`, or existing doc in `/admins/{uid}`) can read/write `/admins/{adminId}` or manage other users' records.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Class | Target | Adversarial Payload / Action | Expected Result |
|---|--------------|--------|------------------------------|-----------------|
| 1 | Unauthenticated Read | `GET /visitors/v1` | No auth token | `PERMISSION_DENIED` |
| 2 | Cross-User PII Leak | `GET /visitors/other-user-doc` | Verified user `uid-B` reading doc with `ownerId: "uid-A"` | `PERMISSION_DENIED` |
| 3 | Blanket List Scraping | `LIST /visitors` (no `ownerId` filter) | Verified non-admin user querying all visitors | `PERMISSION_DENIED` |
| 4 | Identity Spoofing | `CREATE /visitors/v-spoof` | User `uid-A` sets `ownerId: "uid-B"` | `PERMISSION_DENIED` |
| 5 | Shadow Field Injection | `CREATE /visitors/v-shadow` | Valid Visitor payload + `"isAdmin": true` | `PERMISSION_DENIED` |
| 6 | LGPD Bypass | `CREATE /visitors/v-nolgpd` | Valid Visitor payload with `"lgpdAccepted": false` | `PERMISSION_DENIED` |
| 7 | Client Timestamp Spoofing | `CREATE /visitors/v-time` | `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` | `PERMISSION_DENIED` |
| 8 | Resource Poisoning (ID) | `CREATE /visitors/<150-char-invalid-id!@#>` | Malformed or oversized document ID | `PERMISSION_DENIED` |
| 9 | Orphaned Visit | `CREATE /visits/vis-orphan` | `visitorId: "non-existent-visitor"` | `PERMISSION_DENIED` |
| 10 | Invalid Environment Enum | `CREATE /visits/vis-bad-env` | `environmentId: "sala-secreta"` | `PERMISSION_DENIED` |
| 11 | Email Spoofing (Admin) | `LIST /visitors` | Unverified token `email: "adeliojr@gmail.com", email_verified: false` | `PERMISSION_DENIED` |
| 12 | Self-Privilege Escalation | `CREATE /admins/uid-attacker` | Non-admin user creating own admin doc `{ role: "admin" }` | `PERMISSION_DENIED` |

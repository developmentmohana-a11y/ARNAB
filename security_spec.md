# Security Specification — ARNAB Project Monitoring Portal

## 1. Data Invariants
1. **Verified Identity**: All reads/writes require `request.auth != null && request.auth.token.email_verified == true`.
2. **Bootstrapped Admin Only**: Only `developmentmohana@gmail.com` (verified) or a UID present in `/admins/{uid}` may perform admin actions (create/delete/edit core projects, approve/reject tokens, manage employees/GP allotments, manage schemes/addresses, list all records).
3. **No Self-Assigned Roles**: A non-admin creating `/users/{uid}` must have `role == 'engineer'`. Updates cannot escalate `role`.
4. **Master Gate on Subcollections**: `/projects/{projectId}/history/{historyId}` verifies parent `/projects/{projectId}` exists and caller is either admin or `assignedEmail`.
5. **Project Query Enforcement**: Non-admin list queries on `/projects`, `/expenditureLogs`, and `/media` must enforce `assignedEmail == request.auth.token.email` (or `uploadedByUid == request.auth.uid`).
6. **Media Payload Ceiling**: Every `/media/{mediaId}` document limits `dataUrl.size() <= 900000` bytes and restricts `kind` to `['before', 'during', 'after', 'ra_bill']`.
7. **Immutable Terminal Status on Tokens**: Once `/updateRequests/{reqId}` reaches `'Approved'` or `'Rejected'`, non-admins cannot mutate it; only admins can review pending tokens.
8. **Strict Server Timestamps**: `createdAt == request.time` on creates and `updatedAt == request.time` on updates.

## 2. Dirty Dozen Attack Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read on `/projects/proj_1`.
2. Unverified email spoof of `developmentmohana@gmail.com` (`email_verified: false`) writing `/projects/proj_1`.
3. Engineer self-escalating `/users/eng1` with `{ role: "admin" }`.
4. Shadow field injection on `/projects/proj_1` create with extra key `{ isApprovedByGovt: true }`.
5. ID poisoning on `/projects/` + 200-char ID string.
6. Non-admin deleting `/projects/proj_1`.
7. Engineer creating `/updateRequests/req_1` with `{ status: "Approved" }`.
8. Engineer updating `/projects/proj_1` to change `sanctionedRs` directly instead of submitting a token.
9. Engineer listing `/projects` without scoping to their own `assignedEmail`.
10. Oversized media upload on `/media/m1` with `dataUrl` length > 900000.
11. Cross-user PII read on `/users/other_uid`.
12. Fake client timestamp `createdAt: "2020-01-01T00:00:00Z"` on `/expenditureLogs/exp_1`.

# ExamPress Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document under `/users/{userId}/papers/{paperId}`, `/users/{userId}/templates/{templateId}`, and `/users/{userId}/settings/{settingId}` belongs strictly to `userId` (`request.auth.uid == userId`). No user may read, list, create, update, or delete another user's documents.
2. **Email Verification Required**: All write operations require `request.auth != null && request.auth.token.email_verified == true`.
3. **Immutable Ownership & Creation Timestamp**: `ownerId` and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must strictly equal `request.time`.
4. **No Shadow Fields**: Every `create` checks `keys().hasAll(...)` and `keys().hasOnly(...)`; every `update` checks `diff(existing()).affectedKeys().hasOnly(...)`.
5. **Path & Value Hardening**: All document IDs (`userId`, `paperId`, `templateId`, `settingId`) match `^[a-zA-Z0-9_\-]+$` with length `<= 128`. Strings, maps, and arrays enforce explicit `.size()` bounds. `settingId` is restricted to `'preferences'`.
6. **Bounded Arrays**: `sections.size() <= 25`, `questions.size() <= 200` (with first element type-checked when non-empty).

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read/write**: Reading `/users/u1/papers/p1` with `auth: null`.
2. **Cross-user read**: Authenticated `u2` reading `/users/u1/papers/p1`.
3. **Cross-user list**: Authenticated `u2` listing `/users/u1/papers`.
4. **Owner spoofing on create**: Authenticated `u1` creating `/users/u1/papers/p1` with `ownerId: "u2"`.
5. **Unverified email write**: Authenticated `u1` (`email_verified: false`) creating a paper.
6. **Shadow field on create**: Authenticated `u1` adding `isAdmin: true` to a paper payload.
7. **Shadow field on update**: Authenticated `u1` adding `extraField: "x"` during update.
8. **Mutating immutable ownerId**: Authenticated `u1` updating `ownerId` to `"u2"`.
9. **Spoofed timestamp**: Authenticated `u1` submitting client Date instead of `request.time` for `updatedAt`.
10. **ID poisoning**: Creating paper at `/users/u1/papers/bad$id!with*spaces` or length > 128.
11. **Oversized title/logo**: Creating a paper with `title` > 160 chars or `logoDataUrl` > 140000 chars.
12. **Unbounded array / wrong type**: Creating a paper with `questions` containing > 200 items or `totalMarks: "100"` (string instead of number).

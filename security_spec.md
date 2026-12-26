# CSM-Hub Security Specification (Phase 0 TDD)

## 1. Data Invariants

1. **Identity Ownership**: `/csmProfiles/{userId}` and `/csmProfilesPrivate/{userId}` can only be read, created, updated, or deleted when `request.auth != null`, `request.auth.uid == userId`, and `isValidId(userId)` is true.
2. **Verified Google Sign-In Writes**: All create/update/delete operations require `request.auth.token.email_verified == true`.
3. **PII Isolation (Split Collection)**: Email addresses are stored exclusively in `/csmProfilesPrivate/{userId}`. `/csmProfiles/{userId}` and `/bilogSchedule/{docId}` strictly forbid shadow keys such as `email` or `phone`.
4. **No Blanket Reads or Listing**: `allow list: if false;` on all collections prevents enumeration or scraping. Default-deny catch-all blocks every other path.
5. **Immutable Identity & Timestamps**: `uid`, `csmIdCode`, and `createdAt` cannot change on update. `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
6. **Atomic Creation & Deletion**: Creating `/csmProfiles/{userId}` requires `existsAfter(/databases/$(database)/documents/csmProfilesPrivate/$(userId))` and vice versa. Deleting requires `!existsAfter(...)` on the companion doc.
7. **Admin-Only Upcoming Bilog Schedule**: `/bilogSchedule/next` is readable publicly (non-PII teaser title and schedule time only) via `allow get` on the fixed document ID `'next'`, and writable/deletable solely by a verified admin (`email_verified == true` and bootstrapped studio owner email or `/admins/{uid}` entry).
8. **Strict Validation Synchronicity**: Every field type, string length, enum allowlist, and regex pattern in `firestore.rules` matches `firebase-blueprint.json` verbatim.
9. **Owner-Only Bilog Bookmarks (`これすき`)**: `/csmBookmarks/{userId}/articles/{articleId}` can only be read (`get`/`list` with `resource.data.uid == request.auth.uid`), created, or deleted by the owning user (`isOwner(userId)`). Writes require `email_verified == true`, numeric `articleId` matching payload `articleId`, HTTPS-only `link`/`thumbnailUrl`, exact keys, and `createdAt == request.time`. Updates are forbidden (toggle add/remove only).
10. **Studio Submissions Mailbox (`/studioSubmissions/{submissionId}`)**: Verified users (`email_verified == true`) can create submissions with exact keys, strict lengths, `status == 'new'`, `agreedToPolicy == true`, `uid == request.auth.uid`, and server timestamps. Only the submitting user (`existing().uid == request.auth.uid`) or a verified admin (`isAdmin()`) can `get`/`list` submissions. Only a verified admin can `update` (strictly `status` and `updatedAt` only) or `delete` submissions (including cleanup of expired present-campaign personal addresses).

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)

1. **Unauthenticated Write**: Create `/csmProfiles/userA`, `/bilogSchedule/next`, `/csmBookmarks/userA/articles/101`, or `/studioSubmissions/subA` with `auth = null`.
2. **Cross-User Spoofing (Path)**: Authenticated as `userB`, attempt to read/create/update/delete `/csmProfiles/userA`, `/csmBookmarks/userA/articles/101`, or read `/studioSubmissions/subA` owned by `userA`.
3. **Cross-User Spoofing (Payload UID)**: Authenticated as `userA`, write `/csmProfiles/userA`, `/csmBookmarks/userA/articles/101`, or `/studioSubmissions/subA` with `uid: "userB"`, or `/bilogSchedule/next` with `updatedBy: "userB"`.
4. **Unverified Email Bypass**: Authenticated with `email_verified: false`, even if email matches studio admin, attempt write to `/bilogSchedule/next`, `/csmProfiles/{uid}`, `/csmBookmarks/{uid}/articles/101`, or `/studioSubmissions/subA`.
5. **Shadow / Ghost Field Injection**: Write `/csmProfiles/userA`, `/bilogSchedule/next`, `/csmBookmarks/userA/articles/101`, or `/studioSubmissions/subA` with extra field `isAdmin: true`.
6. **Non-Admin Broadcast / Inbox Overwrite**: Authenticated regular user attempts create/update/delete on `/bilogSchedule/next`, or update/delete on `/studioSubmissions/subA`.
7. **Cross-User Private PII Read**: Authenticated as `userB`, attempt `get` on `/csmProfilesPrivate/userA` or `/studioSubmissions/subA` (belonging to `userA`).
8. **Collection Scraping (List)**: Run `list` query against `/csmProfiles`, `/csmProfilesPrivate`, `/bilogSchedule`, `/csmBookmarks/userA/articles`, or `/studioSubmissions` without `uid == auth.uid` (unless verified admin for `/studioSubmissions`).
9. **Resource / Value Poisoning**: Set `bio` to 300 chars, `title` on `/bilogSchedule/next` to 150 chars, `publishTime: "99:99"`, bookmark `link: "javascript:alert(1)"`, or submission `body` to 2000 chars / `status: "replied"` on create / `agreedToPolicy: false`.
10. **ID Poisoning**: Write to `/bilogSchedule/otherDoc`, `/csmProfiles/bad$id!`, `/csmBookmarks/userA/articles/not_numeric`, or `/studioSubmissions/bad$id!`.
11. **Immortal Field Tampering**: Update `/csmProfiles/userA` attempting to alter `csmIdCode`, `uid`, or `createdAt`, attempt any update on `/csmBookmarks/userA/articles/101`, or admin update on `/studioSubmissions/subA` modifying `body`, `email`, or `createdAt`.
12. **Timestamp Spoofing & Orphaned Create**: Client-forged `updatedAt`/`createdAt` or creating `/csmProfiles/userA` without `/csmProfilesPrivate/userA` in the same batch.

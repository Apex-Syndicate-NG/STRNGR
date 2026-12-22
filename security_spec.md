# STRNGR Security Specification (Payload-First TDD)

## 1. Core Data Invariants
1. **Strict PII Isolation**: Emails and birth years exist exclusively inside `/users/{userId}/private/info`, readable and writable only by the owning user or verified admins.
2. **Age-Group Matching Barrier**: Users in `13-17` can only list `/matchQueue` entries with `ageGroup == '13-17'`, only create conversations matching their own `ageGroup`, and only access `ageTier == 'teen'` group rooms. Adults (`18-24`, `25-34`, `35+`) can only list/match within their own `ageGroup` and access `ageTier == 'adult'` group rooms.
3. **No Self-Assigned Privileges**: Creating a `/users/{userId}` document forces `role == 'user'`. Updating a profile cannot modify `role`, `uid`, `ageGroup`, or `createdAt`.
4. **Participant-Only Conversations**: Only `p1Uid` and `p2Uid` can read a conversation, post messages, update typing status, or end the session.
5. **Terminal State Locking**: Once a conversation reaches `status == 'ended'`, non-admin clients cannot reopen it or send additional messages.
6. **Temporal & Schema Integrity**: Every create/update enforces exact allowed keys, strict string/list size caps, regex ID validation, and `request.time` timestamps.

## 2. The Dirty Dozen Adversarial Payloads
1. **Role Escalation on Signup**: `POST /users/{uid}` with `{ role: "admin" }` -> DENIED.
2. **Shadow Field Injection on Profile**: `PATCH /users/{uid}` with `{ displayName: "Alex", isVerified: true }` -> DENIED.
3. **Cross-User Private PII Read**: `GET /users/{otherUid}/private/info` -> DENIED.
4. **Cross-Age Queue Scraping**: Teen (`13-17`) runs `LIST /matchQueue` where `ageGroup == '18-24'` -> DENIED.
5. **Cross-Age Conversation Creation**: Teen (`13-17`) creates `/conversations/{id}` with `ageGroup: '18-24'` -> DENIED.
6. **Oversized Message Bomb**: `POST /conversations/{id}/messages/{msgId}` with 5,000-character `text` -> DENIED.
7. **Post After Conversation Ended**: Send message when parent conversation has `status == 'ended'` -> DENIED.
8. **Spoofed Sender Identity**: `POST /rooms/{roomId}/messages/{msgId}` with `senderUid: "other_user"` -> DENIED.
9. **Cross-Tier Room Access**: Adult (`25-34`) attempts to post in `ageTier: 'teen'` room -> DENIED.
10. **Forged Client Timestamp**: `POST /reports/{id}` with backdated `createdAt` != `request.time` -> DENIED.
11. **Report Hijacking**: Non-admin reads or resolves another user's `/reports/{reportId}` -> DENIED.
12. **ID Poisoning**: Document path ID with special chars or length > 128 -> DENIED.

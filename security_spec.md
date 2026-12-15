# Nour Firestore Zero-Trust Security Specification

## 1. Separated Security Domain Architecture

All collections in database `ai-studio-3392e467-63ce-4439-aef4-8e45c7c4d7ed` are rebuilt from zero into **6 isolated security domains** behind a global default-deny catch-all (`match /{document=**} { allow read, write: if false; }`):

1. **Domain 1 — Tiered RBAC & Admin Governance (`/admins/{uid}`)**
   - **Tier 0 (`isRootAdmin`)**: Verified permanent owner (`uid == 'dHp2afTTBfQqtrkVdNxaBedXdO82'` or verified lowercase email `ywsfkrt300@gmail.com`). Exclusive rights to manage `/admins`, list/inspect `/users`, and purge audit logs (`visits`, `supportTickets`, `surveys/responses`).
   - **Tier 1 (`hasAdminScope(scope)`)**: Verified, non-suspended co-admin in `/admins/{uid}` with granular boolean `permissions` scopes:
     - `appearance`: `/appConfig/appearance`, `/appConfig/navIcons`, `/appConfig/officialPlatforms`, `/customIcons`
     - `reciters`: `/reciterPortraits`
     - `prayer`: `/appConfig/prayerConfig`, `/prayerAudioAssets`, `/prayerAudioAssets/chunks`
     - `releases`: `/appConfig/appUpdate`, `/appConfig/appDownload`, `/appReleases`, `/appPackages`, `/appPackages/chunks`
     - `communications`: `/appNotifications`, `/surveys`, `/surveys/responses` (read)
     - `ai`: `/appConfig/aiConfig`
     - `support`: `/supportTickets`, `/supportTickets/messages` (opt-in only; denied unless explicitly granted in `permissions`)
     - `analytics`: `/visits` (read)

2. **Domain 2 — Private User Identity, PII Isolation & Personal Ledger (`/users/{uid}/...`)**
   - `/users/{uid}` contains PII (`email`); reads are restricted exclusively to `isOwner(uid)` or `isRootAdmin()` (co-admins are blocked).
   - Writes on `/users/{uid}` require `isVerifiedOwner(uid)`; co-admins and even root admin cannot overwrite a user's personal profile or Khatma stats.
   - Subcollections (`/bookmarks`, `/memorization`, `/favoriteRadios`, `/aiQuota`) enforce the **Master Gate** (`exists(/databases/$(database)/documents/users/$(uid))`) on writes, owner-only scope checks on reads, and immutable/monotonic cooldown invariants on `/aiQuota` (`delete: if false`).

3. **Domain 3 — Public App Configuration & Visual Assets (`/appConfig`, `/customIcons`, `/reciterPortraits`)**
   - `/appConfig` separates `get` (public with `isValidId(configId)`) from `list` (`false`, blocking enumeration) and isolates write authority per document (`appearance`/`navIcons`/`officialPlatforms` vs `appUpdate`/`appDownload` vs `prayerConfig` vs `aiConfig`).

4. **Domain 4 — Releases, Installer Packages & Prayer Audio Assets (`/appReleases`, `/appPackages`, `/prayerAudioAssets`)**
   - `/appReleases` reads and writes are restricted strictly to `hasAdminScope('releases')` with `affectedKeys().hasOnly(['rolloutMode', 'status', 'updatedAt'])`.
   - `/appPackages` and `/prayerAudioAssets` separate `get` from `list: if false` and enforce parent `exists` + `uploadedBy == request.auth.uid` on child `/chunks/{chunkId}` docs.

5. **Domain 5 — Broadcast Notifications, Community Surveys & Live Support (`/appNotifications`, `/surveys`, `/supportTickets`)**
   - `/appNotifications` and `/surveys` restrict public `list` queries to active documents via `resource.data` checks (`status == 'active'`).
   - `/surveys/{surveyId}/responses` enforces parent existence & `status == 'active'`, ties authenticated submissions to verified `request.auth.uid`, limits unauthenticated `'guest'` submissions strictly to `source == 'link'`, and restricts `delete` to `isRootAdmin()`.
   - `/supportTickets` enforces verified ownership, immutable `ticketNumber`/`uid`/`description`, terminal state lock (`existing().status != 'closed'`), and Master Gate on `/messages/{messageId}` (`status != 'closed'` and `ticketOwnerUid` consistency).

6. **Domain 6 — Telemetry & Analytics (`/visits/{visitId}`)**
   - Session analytics creation validated strictly by `isValidVisitRecord` + `request.time`.
   - Read access restricted to `hasAdminScope('analytics')`; `update: if false`; `delete` restricted strictly to `isRootAdmin()`.

---

## 2. Data Invariants

1. **Identity & Verification Invariant**: Every persistent user profile write, bookmark/memorization mutation, AI quota update, support ticket action, and admin operation requires `request.auth.token.email_verified == true`.
2. **No Privilege Self-Escalation Invariant**: Users can never create or modify `/admins/{uid}`; even co-admins cannot elevate scopes, remove suspension, or create other admins.
3. **Cross-Domain Scope Separation Invariant**: A co-admin granted only `{ analytics: true }` receives `PERMISSION_DENIED` when writing to `/appConfig/*`, `/surveys/*`, `/appReleases/*`, or reading `/supportTickets/*` or `/users/*`.
4. **Master Gate Orphan Prevention Invariant**: Subcollection writes under `/users/{uid}/*`, `/appPackages/{packageId}/chunks/*`, `/prayerAudioAssets/{assetId}/chunks/*`, `/surveys/{surveyId}/responses/*`, and `/supportTickets/{ticketId}/messages/*` fail if the parent document does not exist.
5. **Immutable Audit & Terminal State Invariant**: Closed support tickets reject further owner edits or replies; support messages, survey responses, visits, and binary chunks reject all updates; AI quota `pointsUsed` cannot decrease within the 17-hour cooldown window.

---

## 3. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Path | Adversarial Payload / Action | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Identity Spoofing** | `/users/victim_uid/bookmarks/2_255` | Authenticated `attacker_uid` tries to create a bookmark with `uid: "victim_uid"` or `"attacker_uid"` under `victim_uid` path | `PERMISSION_DENIED` |
| 2 | **Unverified Email Spoofing (Root Admin)** | `/admins/new_admin` | Unverified user with spoofed email claim `email: "ywsfkrt300@gmail.com"`, `email_verified: false` tries to create admin doc | `PERMISSION_DENIED` |
| 3 | **Shadow Field Injection** | `/users/user_1` | Verified user adds `"isAdmin": true` or `"role": "root"` to profile create payload | `PERMISSION_DENIED` |
| 4 | **PII Blanket / Cross-User Read** | `/users/victim_uid` | Co-admin (non-root) attempts `get` or `list` on `/users` | `PERMISSION_DENIED` |
| 5 | **Cross-Scope Escalation (Content -> Releases)** | `/appConfig/appUpdate` | Co-admin with `{ appearance: true, releases: false }` tries to set `forceUpdate: true` | `PERMISSION_DENIED` |
| 6 | **Suspended Co-Admin Write** | `/appConfig/appearance` | Co-admin with `suspended: true` in `/admins/{uid}` tries to update appearance | `PERMISSION_DENIED` |
| 7 | **AI Quota Cheat & Delete Reset** | `/users/user_1/aiQuota/current` | User attempts to set `pointsUsed: 0` immediately after consuming points (<17h) or `deleteDoc` the quota doc | `PERMISSION_DENIED` |
| 8 | **Terminal State Bypass (Closed Ticket)** | `/supportTickets/tkt_1` & `/messages/m2` | Ticket owner tries to update `lastMessagePreview` or add a reply message after `status == 'closed'` | `PERMISSION_DENIED` |
| 9 | **Orphaned Chunk Write** | `/prayerAudioAssets/missing_asset/chunks/chunk_0` | Prayer admin writes chunk before creating parent `prayerAudioAssets/missing_asset` | `PERMISSION_DENIED` |
| 10 | **Value & ID Poisoning (Denial of Wallet)** | `/visits/bad..id!` or 1MB `country` | Anonymous client creates `/visits` with illegal characters or oversized `country` (>80 chars) or spoofed past `createdAt` | `PERMISSION_DENIED` |
| 11 | **Survey Guest In-App Spoof & Closed Poll Vote** | `/surveys/closed_srv/responses/res_1` | Guest attempts `source: "app"` or votes on a `status: "closed"` survey | `PERMISSION_DENIED` |
| 12 | **Blanket / Unscoped Query Scraping** | `/appConfig`, `/appNotifications`, `/supportTickets` | User attempts unrestricted `list` on `/appConfig`, lists archived notifications, or lists another user's support tickets | `PERMISSION_DENIED` |

---

## 4. Red Team Audit & Conflict Verification Report

| Collection | Identity Spoofing | State Shortcutting | Resource / Value Poisoning | Shadow Fields | Query Trust / PII Isolation | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `/admins/{uid}` | Blocked (`isRootAdmin` + `addedBy == request.auth.uid`) | Blocked (`updatedAt == request.time`, immutable `uid`/`email`/`createdAt`) | Blocked (`isValidId`, bounded strings, strict boolean map) | Blocked (`hasAll` + `hasOnly`) | `list` Root Admin only; `get` self or Root Admin | **HARDENED** |
| `/users/{uid}` | Blocked (`isVerifiedOwner(uid)`) | Blocked (immutable `uid`/`createdAt`, `updatedAt == request.time`) | Blocked (`displayName <= 80`, bounded ints, `weeklyPages.size() == 7`) | Blocked (`hasAll` + `hasOnly` + `affectedKeys().hasOnly`) | PII isolated to Owner or Root Admin (`co-admins` blocked) | **HARDENED** |
| `/users/{uid}/bookmarks` | Blocked (`isVerifiedOwner(uid)` + Master Gate) | Blocked (immutable `verseKey`/`createdAt`) | Blocked (`^[0-9]{1,3}:[0-9]{1,3}$`, `note <= 1000`) | Blocked | Scoped `list` (`resource.data.uid == request.auth.uid`) | **HARDENED** |
| `/users/{uid}/memorization` | Blocked (`isVerifiedOwner(uid)` + Master Gate) | Blocked (`endAyah >= startAyah`, immutable `uid`) | Blocked (bounded ints & date string) | Blocked | Scoped `list` (`resource.data.uid == request.auth.uid`) | **HARDENED** |
| `/users/{uid}/favoriteRadios` | Blocked (`isVerifiedOwner(uid)` + Master Gate) | Blocked (`update: if false`) | Blocked (`name <= 120`, `url <= 300`) | Blocked | Scoped `list` (`resource.data.uid == request.auth.uid`) | **HARDENED** |
| `/users/{uid}/aiQuota` | Blocked (`isVerifiedOwner(uid)` + Master Gate) | Blocked (17h monotonic cooldown, no `cycleLimit` inflation, `delete: if false`) | Blocked (`pointsUsed <= cycleLimit`, regex `dateKey`) | Blocked | Scoped to Owner or Root Admin | **HARDENED** |
| `/appConfig/{configId}` | Blocked (per-doc separated `hasAdminScope`) | Blocked (`updatedAt == request.time`, `delete: if false`) | Blocked (regex URLs, base64 caps, numeric bounds) | Blocked (per-doc `hasAll` + `hasOnly`) | `allow list: if false` (direct `get` only) | **HARDENED** |
| `/customIcons/{iconId}` | Blocked (`hasAdminScope('appearance')`) | Blocked (immutable `iconId`) | Blocked (`targetKey` regex, URL/base64 cap) | Blocked | Scoped `list` (`resource.data.iconId is string`) | **HARDENED** |
| `/reciterPortraits/{reciterId}` | Blocked (`hasAdminScope('reciters')`) | Blocked (immutable `reciterId`) | Blocked (`reciterId` numeric match, cap `<= 180000`) | Blocked | Scoped `list` (`resource.data.reciterId >= 1`) | **HARDENED** |
| `/appReleases/{releaseId}` | Blocked (`hasAdminScope('releases')` + `createdBy`) | Blocked (`affectedKeys().hasOnly(['rolloutMode','status','updatedAt'])`) | Blocked (bounds on version/build/size) | Blocked | Admin `releases` scope only (`get`, `list`, `delete`) | **HARDENED** |
| `/appPackages/{packageId}` (+`/chunks`) | Blocked (`hasAdminScope('releases')` + parent owner) | Blocked (`update: if false`, chunk regex) | Blocked (65MB / 150 chunks caps) | Blocked | `allow list: if false` | **HARDENED** |
| `/prayerAudioAssets/{assetId}` (+`/chunks`) | Blocked (`hasAdminScope('prayer')` + parent owner) | Blocked (`update: if false`, chunk regex) | Blocked (5MB / 12 chunks caps) | Blocked | `allow list: if false` | **HARDENED** |
| `/appNotifications/{id}` | Blocked (`hasAdminScope('communications')`) | Blocked (immutable `createdBy`/`createdAt`) | Blocked (`targetRoute` allowlist, `https://` URLs) | Blocked | Public `list` restricted to `status == 'active'` | **HARDENED** |
| `/surveys/{id}` (+`/responses`) | Blocked (`communications` scope; verified UID or guest link-only) | Blocked (vote only on parent `status == 'active'`; responses immutable) | Blocked (1..15 items, bounded prompts & answers) | Blocked | Public `list` restricted to `active` + `notifyInApp`; response `delete` Root Admin only | **HARDENED** |
| `/supportTickets/{id}` (+`/messages`) | Blocked (`isVerified()` owner or `hasAdminScope('support')`) | Blocked (terminal `status == 'closed'` lock for owner; messages immutable) | Blocked (`description >= 50`, `NOUR-` ticket number, `text <= 3000`) | Blocked | Owner or `support` scope only; ticket `delete` Root Admin only | **HARDENED** |
| `/visits/{visitId}` | Blocked (`isValidVisitRecord` + `request.time`) | Blocked (`update: if false`) | Blocked (`country <= 80`, enum `deviceType`/`language`) | Blocked | Read `analytics` scope only; `delete` Root Admin only | **HARDENED** |

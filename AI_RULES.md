# Firebase & Firestore Rules Guidelines for AI Studio

1. **Admin Permissions (`isAdmin()`)**:
   - For admin-only collections and documents (`appConfig`, `prayerAudioAssets`, and any future admin settings), keep write rules (`create`, `update`, `delete`) simple and strictly reliant on `isAdmin()`.
   - Do **NOT** add strict schema validation functions (`hasOnly`, `hasAll`) or strict server timestamp equality checks (`updatedAt == request.time`, `createdAt == request.time`) on admin-managed paths.

2. **Helper Functions in `firestore.rules`**:
   - **NEVER** reference the global `request` variable (such as `request.auth.uid` or `request.time`) inside custom helper `function` blocks in `firestore.rules`, as Firestore compilation fails or rejects writes when `request` is used inside functions without passing it as an argument.

3. **New Collections**:
   - Whenever adding a new feature that stores admin configuration or assets in Firestore, set its rule to `allow read: if true; allow write: if isAdmin();` (or appropriate read access) without restrictive field checks.

# Security Specification — SMART AI ROUTER

## Data Invariants
1. Every document under `/users/{userId}` contains PII (`email`) and preferences and is strictly readable/writable only by `request.auth.uid == userId`.
2. Every `Trip` under `/users/{userId}/trips/{tripId}` must have `ownerId == request.auth.uid == userId`. `ownerId` and `createdAt` are immutable after creation.
3. Every `TripStop` under `/users/{userId}/trips/{tripId}/stops/{stopId}` must reference an existing parent `Trip` whose `ownerId == request.auth.uid`.
4. Every `SavedPlace` under `/users/{userId}/savedPlaces/{placeId}` must have `ownerId == request.auth.uid == userId` and `createdAt == request.time`.
5. No shadow fields or oversized strings/arrays are permitted; all IDs match `^[a-zA-Z0-9_\-]+$` with max length 128.
6. All `list` operations explicitly verify `resource.data.ownerId == request.auth.uid`.

## Dirty Dozen Test Payloads
1. Cross-user profile read (`userB` reading `/users/userA`) -> `PERMISSION_DENIED`
2. Unauthenticated trip creation -> `PERMISSION_DENIED`
3. Owner spoofing (`ownerId: "victimUid"` on create) -> `PERMISSION_DENIED`
4. Shadow field injection (`role: "admin"` on `/users/{uid}`) -> `PERMISSION_DENIED`
5. Forged `createdAt` timestamp on create -> `PERMISSION_DENIED`
6. Immutable `ownerId` mutation on trip update -> `PERMISSION_DENIED`
7. Oversized `notes` field (`> 1000` chars) on trip -> `PERMISSION_DENIED`
8. Invalid path ID containing special chars (`../bad`) -> `PERMISSION_DENIED`
9. Orphaned `TripStop` under nonexistent `tripId` -> `PERMISSION_DENIED`
10. Cross-user `TripStop` creation inside another user's trip -> `PERMISSION_DENIED`
11. Invalid `preferredLanguage` enum (`"xx"`) -> `PERMISSION_DENIED`
12. Invalid `durationDays` (`999`) or non-numeric `lat` -> `PERMISSION_DENIED`

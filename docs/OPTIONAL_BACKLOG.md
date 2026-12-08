# Optional backlog (after all tracked tickets)

**Status:** intentionally not scheduled. Pick this up only when the open tickets are
closed and there is time left. None of these blocks the current demo workflow.

Recorded: 2026-12-08. Current admin password is intentionally not written here.

## Auth hardening

- [ ] Add email verification for worker accounts.
- [ ] Add password reset (email link or another verified channel).
- [ ] Add MFA for the owner admin account; consider MFA for workers later.
- [ ] Rate-limit admin login attempts and record lockouts.
- [ ] Rotate the admin password away from the credential shared during setup.
- [ ] Define account deletion and data-retention behavior.

## Durable data

- [ ] Replace the HF `/tmp/asha.db` with HF persistent storage, a mounted volume or a
      managed Postgres database.
- [ ] Add backup/restore and a migration/export plan before treating records as durable.
- [ ] Confirm whether activity history should survive database replacement.

## Mobile / release

- [ ] Run the APK on a physical Android phone and verify install, account login, PIN,
      offline save, reconnect sync and the HF backend URL.
- [ ] Produce a signed Play Store build (AAB) instead of the debug demo APK.
- [ ] Automate APK publication from the latest merged commit rather than a manual tag.

## Admin console

- [ ] Add admin roles and an audit export if more than one owner is ever needed.
- [ ] Add CSV/JSON export of account and activity metadata (still no clinical payload).
- [ ] Decide whether admins should see any clinical metadata; keep the current
      metadata-only default unless there is an explicit governance decision.

## Why these are deferred

The demo already has working email/password auth, account-scoped records, the phone
layout, the owner activity overview and an updated APK. These items are production
hardening, not fixes for the current workflow. Do not start them ahead of the remaining
tracked tickets.

- **F3 local audio queue.** Delivered; see Q-007 for the local-only retention and consent
  boundary.

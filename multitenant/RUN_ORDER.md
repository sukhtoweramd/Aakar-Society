# Order of the SQL scripts for a NEW database (the "aanganone" copy) — 24 Nov 2026

Status: **PROVEN on an empty Supabase project ("aanganone", 24 Nov 2026)** with the corrections below: every script ran and every check matched.
Built from each script's "run after" header and from which tables and functions it needs, then corrected by the first full run.
Aakar's live database already has all of this; do not re-run these there.

Every script is run by hand in the Supabase SQL Editor. After each one compare its check result with its own header.

## Not for a new society (Aakar-only data fixes, leave out)
`RENUMBER_B_C.sql`, `SPLIT_B101_B102.sql`, `FIX_4BHK_LABEL.sql`, `sql-security/01_COMMITTEE_ROLE_set.sql` (it expects exactly one role-less login,
which only Aakar had), every `*_UNDO.sql`, and the read-only checks (`FLAT_SETUP_SNAPSHOT.sql`, `KEEPALIVE_CHECK.sql`, `sql-security/00*_read_only.sql`; run these any time).
`KEEPALIVE.sql` is only needed if a keep-alive job is set up for that project.

## Order
| # | Script | Why here |
|---|---|---|
| 0 | `multitenant/BASE_TABLES.sql` | the six core tables (flats, members, notices, events, businesses, maintenance); the original base script is not in the repo |
| 1 | `RESIDENT_ACCESS.sql` | defines `is_committee()` and `my_flat()` and the rules on the core tables (needs 0) |
| 2a | **first committee login** (Authentication > Users > Add user, auto-confirm), then in the SQL Editor: `update auth.users set raw_app_meta_data = coalesce(raw_app_meta_data,'{}'::jsonb) \|\| '{"role":"committee"}'::jsonb where email = '<that email>';` | script 02 refuses to run while no login has the committee role |
| 2 | `sql-security/02_IS_COMMITTEE_strict.sql` | `is_committee()` reads `app_metadata.role` |
| 3 | `MEMBER_SCREENS.sql` | creates `app_settings` (needed by contacts, areas) |
| 4 | `COMMITTEE_ROLES.sql`, `COMMITTEE_PERSON.sql`, `COMMITTEE_PEOPLE.sql` | flat columns for committee roles (in this order) |
| 5 | `PRE_PHASE2_A.sql` | emergency contacts, vehicles, flat documents |
| 6 | `DOB.sql`, `BANNERS.sql` | extra columns on members / notices. **Do NOT run `DIRECTORY_CONSENT.sql` and `TENANTS.sql` on a new database:** their columns are already in BASE_TABLES, `COMMITTEE_ROLES.sql` already made the newer directory views (they fail with "cannot drop columns from view"), and TENANTS would put back an older, weaker flat guard |
| 7 | `BILLING.sql` | billing settings, bills, payments, signatories, `next_doc_numbers()` |
| 8 | `BACKUP_RESTORE.sql` | access log, society_live, backup/restore base |
| 9 | `BILL_DUPLICATE_GUARD.sql`, `BILLING_ANNUAL.sql` | |
| 10 | `LETTERS.sql`, `LETTER_REQUESTS.sql` | |
| 11 | `PAYMENT_REPORTS.sql`, `PAYMENT_AI.sql` | |
| 12 | `COMMITTEE_AMC.sql`, `COMPLAINTS.sql`, `AREAS_BACKUPS.sql` | defines `is_main_admin()`, `can_assign_areas()` |
| 13 | `LETTER_TEMPLATES.sql`, `RESOLUTION_REQUESTS.sql`, `RESOLUTION_FORMAT.sql` | needs letters, requests, areas |
| 14 | `MINUTES.sql`, `EVENT_COMMITTEES.sql`, `EVENT_REGISTRATION.sql`, `EVENT_CHECKINS.sql` | meetings and events (in this order) |
| 15 | `NOMINEES.sql` | `flat_is_rented()` |
| 16 | `HELP_GUIDE.sql`, `STORAGE_STATS.sql`, `CONTACTS.sql` | |
| 17 | `BOOKINGS.sql`, `TENANT_LOGINS.sql` | `my_home_flat()`, `my_tenant_flat()` |
| 18 | `EVENT_ASSISTING.sql`, `BOOKING_CHARGES.sql` | need tenant logins and bookings |
| 19 | `FLAT_SETUP_TABLES.sql` | society_profile, towers |
| 20 | `sql-security/05`, `06`, `11`, `12`, `13`, `15` (in number order) | flat-login guards, head of family, clear-test, flat-empty check |
| 21 | `sql-security/14_RESTORE_flat_setup_tables.sql` | the final restore function; run last of the sql-security scripts |
| 22 | `GRANTS_ALL.sql` | re-applies grants to every table |
| 23 | `multitenant/MT_01_SOCIETIES.sql`, then `MT_02_SOCIETY_ID.sql` | the multi-tenant columns |

`sql-security/03, 04, 07, 08, 09, 10` are older restore lists; script 14 replaces them, so a new database only needs 14.

## Found while reading (to decide before step 4)
- **Flat-login email is fixed to Aakar:** `lib/residents.ts` (`RESIDENT_DOMAIN = flats.aakarsociety.app`) and `app/api/committee/route.ts`.
  Logins are `a101@<domain>`; two societies both having A101 would clash (an email can exist once). Needs a per-society part in the address.
- **One-row / short-key tables:** `society_profile` allows only `id = 1`; `towers` and `flats` use `code` / `id` alone as the key;
  `app_settings`, `billing_settings`, `society_live` hold one shared row. These need `(society_id, ...)` keys in step 4.
- **Unique numbers that are global today:** `bills.bill_no`, `payments.receipt_no`, `letters.ref_no`, `complaints.complaint_no`,
  `flats.flat_no` / `edit_code`, `booking_areas.name`, `letter_templates.name`. Each becomes per society.
- `flats_tower_check` (A, B, C only) must be dropped for a society with other tower codes.

## Found by the first full run (24 Nov 2026)
- `FLAT_SETUP_TABLES.sql` also **inserts Aakar's real society profile** (name, registration, address, web address) into any database where it runs; its starter towers come from the flats. For a new society that seed must be a separate Aakar-only script.
- Starter data that is Aakar's own and lands in every new database: letter prefix `AKR/L/26-27/` (LETTERS.sql), 10 committee areas (COMMITTEE_AMC.sql), 4 booking areas
  "Tower A area / Center area / Tower B area / Main common area" (BOOKING_CHARGES.sql), 6 letter formats and 1 resolution format, the help guide text.
- **Restore is not society-safe:** `restore_society_backup` runs `delete from <table> where true` on every table, and accepts only files labelled `aakar-society`.
  With two societies it would wipe the other one. Step 4 must scope the delete and the file label to one society.
- `sql-security/12_CLEAR_TEST_ALL.sql` (clear test) also clears tables without a society filter; same fix.
- A fully built database has 39 society tables + 3 directory views (checked by GRANTS_ALL.sql: 42 rows, all closed to visitors).

## Step 4d-3 (25 Nov 2026): MT_11 flat lookups
- `MT_11_FLAT_LOOKUPS.sql` after MT_10: the flat / bill / committee lookup functions look in the login's society; `flat_blockers` takes a society. Check table: 11 / yes / yes / true / false / 12. `MT_11_UNDO.sql` puts every function back.
- `MT_11_TEST.sql` on the TEST project only (aanganone): lines 1 - 20 and `21 overall: PASS`. Never on live.
- Run MT_11 on a database BEFORE the app version with the new `/api/flat-remove` is live on it (the route passes `p_society`).

## Step 4d-4 (25 Nov 2026): MT_12 booking actions
- `MT_12_BOOKING_ACTIONS.sql` after MT_11 (it stops and says so if MT_11 is missing): `booked_slots`, `request_booking`, `cancel_booking`, `decide_booking`, `set_booking_charge` act only in the login's society; `decide_booking` writes the notice, bill and bill counter under the booking's own society. Check table: 5 / yes / true / false (the third line only shows who may call `request_booking`, MT_12 does not change it) / 5. `MT_12_UNDO.sql` puts the five back (check: 0 / yes).
- `MT_12_TEST.sql` on the TEST project only (aanganone): lines 1 - 19 and `20 overall: PASS`. Never on live.


## Step 4d-5 (25 Nov 2026): MT_13 event actions
- `MT_13_EVENT_ACTIONS.sql` after MT_12 (it stops and says so if MT_11 is missing): `my_event_role`, `gate_pass`, `gate_undo`, `register_for_event`, `set_event_registration`, `set_event_money_settings`, `submit_event_payment`, `verify_event_payment` act only in the login's society; money rows, check-ins and registrations name their society. Check table: 8 / yes / true / false / 8 (the third line only shows who may call `gate_pass`, MT_13 does not change it) / 8. `MT_13_UNDO.sql` puts the eight back (check: 0).
- `MT_13_TEST.sql` on the TEST project only (aanganone): lines 1 - 25 and `26 overall: PASS`. Never on live.

## Step 4d-6 (26 Nov 2026): MT_14 complaint / letter / meeting / reference actions
- `MT_14_COMPLAINT_LETTER_ACTIONS.sql` after MT_13 (it stops and says so if MT_11 is missing): `update_complaint`, `reassign_complaint`, `withdraw_letter_request`, `mark_my_action_done`, `my_action_points`, `my_committee_meetings`, `my_meeting`, `utr_already_reported` act only in the login's society. Check table: 8 / yes / no / true / false (the last line only shows who may call `update_complaint`; MT_14 does not change it) / 8. `storage_stats` is left as it is on purpose (database-wide sizes only). `MT_14_UNDO.sql` puts the eight back (check: 0).
- `MT_14_TEST.sql` on the TEST project only (aanganone): lines 1 - 30 and `31 overall: PASS`. Never on live.

## Step 4d-7 (26 Nov 2026): MT_15 trigger functions (group D)
- `MT_15_TRIGGERS.sql` after MT_14 (it stops and says so if MT_11 is missing): `tenant_moved_out` (only this society's tenant login is switched off), `committee_areas_guard` (the "on the committee" check and the backup limit use the area's society), `letter_request_before_insert` (the letter format is looked up in the request's society). The triggers stay attached. `event_team_tenant_guard`, `letter_request_guard` and `letters_resolution_guard` are left as they are on purpose (they read no other society's rows). Check table: 3 / 3 / 0 / 3. `MT_15_UNDO.sql` puts the three back (check: 0).
- `MT_15_TEST.sql` on the TEST project only (aanganone): lines 1 - 7 and `8 overall: PASS`. Never on live.

## A second sample society on aanganone (26 Nov 2026)
- `SAMPLE_DATA_SOCIETY2.sql` (aanganone ONLY; it refuses to run where the first society has real owner names): "Sample Gardens" (towers A and B, 24 flats, 24 members) with the SAME flat ids as the first society on purpose. Create two logins first (Authentication > Users, auto-confirm), put their emails in the two EDIT lines (committee login of the second society; flat login of A101 there), then run it. Check: 24 / 24 / 2 / 1 / 12 / 1 and 1. Safe to run again. Not for live Aakar: a second society is added to the real database only after step 4e has been tried on aanganone.

## Society-choice login (26 Nov 2026): MT_16 + the app change
- `MT_16_SOCIETY_PUBLIC.sql` (after MT_03; any time): `society_public(word)` for the login page (anon; name and word of an ACTIVE society only) and `my_society()` (logged-in). Check: aakar / nothing / true / false. `MT_16_UNDO.sql` removes both (the app then simply shows no society check). `MT_16_TEST.sql` on aanganone only: lines 1 - 7 and `8 overall: PASS`.
- App: `/<society word>` (e.g. `/sample-gardens`) or the "society word" box on the plain login page. Flat logins of a society other than the first: `a101@<word>.flats.aakarsociety.app` (`lib/societyWord.ts`); Aakar keeps `a101@flats.aakarsociety.app`. A login that belongs to another society than the address says is signed out with a message. Logins created through `/api/residents` get the creating society's word. NOT done yet: the routes still list users across societies (`tenantUsers`, `byFlat`) - fix in the server-routes step before a society is onboarded for real. The joined-B-tower flat rule is per society since 27 Nov 2026 (`rulesFor` in `lib/residents.ts`; Aakar only).
- To try on aanganone: create a login `a101@sample-gardens.flats.aakarsociety.app` (Authentication > Users, auto-confirm), put it in the `flat_email` line of `SAMPLE_DATA_SOCIETY2.sql` and run it again; then log in at `/sample-gardens` with flat number A-101.

## Step 4d-8 (26 Nov 2026): MT_17 - no more silent "first society" in the database
- Run on aanganone FIRST, then (after a fresh backup download, as always) on live. `MT_17_NO_FALLBACK.sql` stops and changes nothing if a login with a role has no membership, or if a function has a form it does not know (then send me the text).
- It saves the originals (`zz_mt17_function_backup`, `zz_mt17_default_backup`), adds `require_society(uuid)`, rewrites `clear_test_documents`, `flat_blockers`, `restore_society_backup`, `next_doc_numbers`, `is_committee` from their live text, sets every `society_id` default to `active_society()` and drops `current_society_or_first()`. Changes no data. Safe to run again.
- Check table (7 lines): none / 39 / 0 / 3 / true / true / `6 / 39`. `MT_17_UNDO.sql` puts everything back (check: true / 39 / 3 / true).
- `MT_17_TEST.sql` on aanganone ONLY: lines 1 - 9 and `10 overall: PASS` (the red error is expected). Never on live.
- Afterwards: a script or route that inserts into a society table without naming `society_id` fails (by design). MT_06 / MT_08 and their `_TEST` scripts are history: do not run them again after MT_17.

## Step 4e (26 Nov 2026): MT_18_WALLS_TEST.sql - a login of another society tries to cross every wall
- `MT_18_WALLS_TEST.sql` on the TEST project only (aanganone). Never on live. Changes nothing (ends with a deliberate error, read the lines after "RESULT:"). Needs MT_17 run.
- It finds every table with the `society_wall` rule from the database, moves the first committee login into a new empty society and, on each table: looks at the first society's rows (A), tries to change them (B), delete them (C) and insert a copy of one (D). Then: a login with no membership (E), the not-logged-in role (F), the wall rule itself on every table (J), the three directory views (G), owner-rights functions (H), a forged "active society" claim (I).
- Result: `overall: PASS`. A line starting `BAD` is a hole (send it to me at once). A line starting `UNCLEAR` is an insert stopped by a trigger or check instead of the row rule: send it to me, it is not a hole by itself.
- The test was proven locally to catch a weakened wall (read, change, insert and no-membership holes each showed as BAD).

## The demo society on live (26 Nov 2026): DEMO_SOCIETY_LIVE.sql
- Goal: Aakar live, plus "Sample Gardens" (address `/sample-gardens`, same live site) as a demo society with FAKE data. Needs MT_01 - MT_17 on live (MT_16 too). Fresh backup first.
- Create ONE login in Supabase (Authentication > Users > Add user, auto-confirm, strong password), put its email in the EDIT line of `DEMO_SOCIETY_LIVE.sql`, run it. It refuses a login that already has a role or belongs to a society, refuses to run twice, adds only rows that name the new society, and reads a fingerprint of every Aakar row before and after: any difference rolls the whole script back.
- Check table (4 lines): 24 / 24, 2 / 1 / 2 / 3, 1, `aakar, sample-gardens`. Aakar's screens are unchanged (check BILLING / notices after).
- Then open `<live address>/sample-gardens`, log in with the demo committee email; ADMIN > RESIDENT LOGINS creates the demo flat logins (`a101@sample-gardens.flats.aakarsociety.app`) through the app.
- `DEMO_SOCIETY_LIVE_UNDO.sql` removes only Sample Gardens (every delete names its id); then delete the demo login(s) in Supabase. Never run `SAMPLE_DATA_SOCIETY2.sql` on live (it refuses anyway).


## MT_19 - society logo (27 Nov 2026)
- `MT_19_SOCIETY_LOGO.sql` (+ `_UNDO`, `_TEST`): adds `society_profile.logo_image` (data URL, database limit 120 000 characters) and lets the login page's `society_public(word)` return the logo when there is one. aanganone first (run `MT_19_TEST.sql` there; its red RESULT error is expected, read PASS), live after a fresh backup. Never run `MT_19_TEST.sql` on live.
- The app uploads the logo from ADMIN > FLAT SETUP > LOGO (society owner); until the script is run the screen says so and nothing else changes. Without a logo the first society keeps its Om sign, every other society shows the first letter of its name.

## MT_20 - stamp designer and paper background (27 Nov 2026)
- `MT_20_STAMP_BACKGROUND.sql` (+ `_UNDO`, `_TEST`): adds `billing_settings.stamp_design` (small JSON object, limit 2000 chars) and `billing_settings.print_background` (data URL, limit 250 000 chars). aanganone first (`MT_20_TEST.sql`: the red RESULT error is expected, read PASS), live after a fresh backup. Never run `MT_20_TEST.sql` on live.
- The app edits both in BILLING > SETTINGS (stamp design, paper background). Without a design the built-in round blue stamp is printed (identical to before); without a background the first society keeps its building picture and every other society prints plain. An uploaded stamp photo still wins over the design.

## MT_21 - colour theme (28 Nov 2026)
- `MT_21_THEME.sql` (+ `_UNDO`, `_TEST`): adds `society_profile.theme` (empty = Navy & Gold; allowed: navy-gold, forest-green, royal-purple, teal, maroon). aanganone first (`MT_21_TEST.sql`: the red RESULT error is expected, read PASS), live after a fresh backup. Never run `MT_21_TEST.sql` on live. Needs MT_19 run first (same table).
- The society owner picks the theme in ADMIN > FLAT SETUP > COLOUR THEME. Screens only: printed papers, stamp and PDFs keep navy and gold. Until the script is run the picker says so and nothing else changes.

## MT_22 - CLEAR TEST DOCUMENTS clears everything, one society (30 Nov 2026)
- `MT_22_CLEAR_ALL_TEST.sql` (+ `_UNDO`, `_TEST`): replaces `clear_test_documents(integer,integer,integer,integer,uuid)` with the full, society-scoped form (19 tables of test activity, that society's counters, refuses no society and a live society, server key only). Needs MT_17.
- Needed on Aakar's live database (it has the narrow form: bills, receipts, letters only). Harmless on a database that already has the full form. New databases get it from `sql-security/12` + MT_09 and can run this too.
- Never run `sql-security/12_CLEAR_TEST_ALL.sql` on a database that has MT_09: it adds a second, unscoped 4-argument function.
- Check table (5 lines): true, true, false, true, 1. Then re-run the `clears_everything` check: expect true. `MT_22_TEST.sql` on the TEST project only.

## MT_23 - screen style (26 Dec 2026)
- `MT_23_STYLE.sql` (+ `_UNDO`, `_TEST`): adds `society_profile.ui_style` (empty = classic; allowed: classic, soft). aanganone first (`MT_23_TEST.sql`: the red RESULT error is expected, read PASS), live only after a fresh backup and the owner's approval. Never run `MT_23_TEST.sql` on live. Needs MT_21 run first (same table).

## MT_24 - Glass allowed as a style id (26 Dec 2026)
- `MT_24_STYLE_GLASS.sql` (+ `_UNDO`, `_TEST`): widens the `society_profile.ui_style` rule to classic, soft, glass. aanganone first (`MT_24_TEST.sql`: the red RESULT error is expected, read PASS), live only after a fresh backup and the owner's approval. Never run `MT_24_TEST.sql` on live. Needs MT_23 run first.
- The app does not offer Glass yet: nothing changes on any screen until the Glass look is built and approved (mockup first). Undo puts any society set to glass back to classic.

# Legal documents and acceptance records (28 Nov 2026) - how to run PR 1

Nothing here is run by the app or by Claude. You run each script by hand in the Supabase SQL Editor, **test project ("aanganone") first**, live after you are happy.
Nothing in PR 1 changes what members see or can do: it only adds two tables, three functions and a read-only preview in ADMIN -> LEGAL DOCUMENTS.

## Order
| # | Script | Where | What to expect |
|---|---|---|---|
| 1 | `LG_01_LEGAL_TABLES.sql` | test, then live | ends with a check table: tables exist = 2, RLS on both = 2, anon can read either = false, authenticated can write acceptances = false, society wall restrictive = true, functions exist = 3, anon can run accept = false |
| 2 | `LG_02_DOCS_SEED.sql` | test, then live | ends by listing the registry: `society-privacy-notice` v1 draft and `application-terms` v1 draft, with the first 12 characters of each hash |
| 3 | `LG_01_TEST.sql` | **test only** | ends with a red error by design. Read the lines after `RESULT:`: every line says "want ..." and line 18 must say `PASS`. Nothing is kept |
| - | `LG_01_UNDO.sql` | only if needed | removes both tables and the functions; stops if acceptance records exist |

Before running on live: take a full backup from ADMIN -> BACKUP & RESTORE (the scripts touch no existing table, but it is your rule).

## Validation queries (read only, run any time after step 2)
```sql
-- 1. the registry matches the code (compare hash_start with the seed script's check output)
select doc_key, version, status, required_at, audience, left(sha256, 12) as hash_start from public.legal_documents order by doc_key, version;

-- 2. nobody can write acceptances except through the function: expect 0 rows
select grantee, privilege_type from information_schema.role_table_grants
 where table_schema = 'public' and table_name = 'legal_acceptances' and grantee in ('anon', 'authenticated') and privilege_type <> 'SELECT';

-- 3. acceptances recorded so far, per society (empty until a later PR asks members to accept)
select society_id, doc_key, version, count(*) from public.legal_acceptances group by 1, 2, 3 order by 1, 2, 3;
```
Note: `GRANTS_ALL.sql` gives `authenticated` insert / update / delete on every table. Do not run it after this PR without re-running the revoke line of LG_01 (`revoke all on public.legal_acceptances from authenticated; grant select ... to authenticated;`). Row rules would still refuse a write (no insert / update / delete rule exists), but keep the grants tight.

## Changing a document later
1. Edit the text in `lib/legalDocs.ts`. **A published version is never edited**: copy it as `version + 1` and add it to `LEGAL_DOCS`.
2. `npx tsx scripts/legalSeed.ts` rewrites `LG_02_DOCS_SEED.sql`; `npm test` fails if you forget.
3. Run the new seed script (test, then live). It refuses to change a published version.

## Not in this PR (the series)
First-login acceptance screen, per-person family sharing, society onboarding agreement, platform agreements (Service Agreement and Data Processing Agreement), acceptance audit screen. See the PR sequence in the project document "Terms, privacy and consent: PR sequence".


# PR 2 - family privacy per person (29 Nov 2026)

Run order (test project "aanganone" first, live after a full backup): `LG_03_MEMBER_SHARING.sql`, then `LG_03_TEST.sql` (**test only**, ends with a red error by design: read the lines after `RESULT:`; line 36 must say `PASS`). `LG_03_UNDO.sql` only if needed (stops if log rows or people with sharing on exist unless `force` is set).
**Merge and deploy the app PR first, then run LG_03**: the new directory views follow the society's sharing mode, and the app only knows the setting after it is deployed.

Sharing mode (ADMIN -> FLAT SETUP -> FAMILY SHARING, society owner only; column `society_profile.sharing_mode`, default `per_person`):
- `per_person`: each family member has switches (name, mobile, birthday, business) and a recorded "who agreed". The old one tick is no longer read. Children (under 18) are decided only by a parent / guardian.
- `per_flat`: the head ticks once for the flat and declares every adult has agreed (the tick is logged). Exactly the old behaviour. Weaker record; the society's own choice.
**Aakar: right after LG_03 on live, set FAMILY SHARING to "one tick per flat"**, or its 22 existing ticks stop showing family details until heads switch people on. The old ticks themselves stay in the table.

Records: `member_sharing_log` (append only, society wall, committee reads all, a flat reads its own). Not in `BACKUP_TABLES` on purpose (a restore must never wipe evidence). ADMIN -> SHARING RECORDS lists it.
Note: `GRANTS_ALL.sql` gives `authenticated` insert / update / delete on every table; after running it, re-run the two lines in LG_03 that revoke all on `member_sharing_log` from `authenticated` and grant select only.
Open for the lawyer: whether a head's declaration for adult family members is enough under DPDP (the per-person mode records it per person but still cannot verify it), and the exact start date of the notified Rules.


# PR 3 - first-login acceptance (29 Nov 2026)

What members see: right after login (and after the forced first password change) every flat, tenant and committee login sees ONLY the accept page (read both documents, tick, ACCEPT; LOG OUT is the only other button). Accepting opens the normal app. The database also shows an unaccepted login no family or business details of anybody (flat number and owner / tenant name stay). If the status cannot be read the app opens. Emergency switch-off: set the documents' status to `retired` in `legal_documents`. Accepting is once per person per document version; a new version asks again.
Run order (test project "aanganone" first, live after a full backup; **merge and deploy the app PR first**):
1. `LG_02_DOCS_SEED.sql` (regenerated: version 1 of both documents is now `published`).
2. `LG_03_TEST.sql` on aanganone BEFORE LG_04 (it checks the directory views; after LG_04 a login that has not accepted sees none).
3. `LG_04_ACCEPTANCE_GATE.sql`. **Run it last**: from that moment every login must accept once to see the directories. Check table: 2 published documents, `legal_ok()` true / false, gate yes / yes, anon false.
4. `LG_04_TEST.sql` (**test only**, ends with a red error by design; line 20 must say PASS). `LG_04_UNDO.sql` puts the views back exactly as LG_03 made them; acceptance records stay.
Seeing who accepted: ADMIN -> LEGAL DOCUMENTS still only previews texts; a list of acceptances is a later PR (audit screen). Meanwhile: `select login_label, doc_key, version, accepted_at from public.legal_acceptances order by accepted_at desc;`
These texts were prepared without a lawyer; every assumption is listed in the project doc "Legal assumptions register (29 Nov 2026)".


# PR 4 - society onboarding agreement (29 Nov 2026)

What happens: the Society Onboarding Agreement (version 1, for the society owner only) is shown on the accept page right after the owner logs in. The owner accepts it once, on behalf of the society. Until then the server refuses to create committee logins, flat logins and tenant logins, and refuses GO LIVE, with a message that says the owner must accept first (and writes `refused_onboarding_*` to the access log). Existing logins keep working. `/platform` shows per society "accepted on <date>" or "NOT accepted yet".
Run order (test project "aanganone" first, live after a full backup; **merge and deploy the app PR first**):
1. `LG_05_ONBOARDING.sql` (**before the seed**): lets the owner (also a committee-role owner such as Aakar's) accept and see documents for `society_admin`. Check table: both functions know the owner (yes / yes), 2 originals saved, anon false / false, 0 onboarding documents published, 0 acceptances.
2. `LG_02_DOCS_SEED.sql` (regenerated: adds the onboarding agreement as `published`). **From this moment** nobody can create logins or GO LIVE in a society until its owner has accepted. Tell the owner first.
3. `LG_05_TEST.sql` (**test only**, ends with a red error by design; line 10 must say PASS).
Undo: `LG_05_UNDO.sql` puts both functions back; retire the agreement first (below) or the server keeps refusing.
Emergency way out (the server refuses and the owner cannot accept): in the SQL Editor `update public.legal_documents set status = 'retired' where doc_key = 'society-onboarding-agreement';`. A retired version cannot be published again; bring the gate back with version 2.
Who accepted: `select s.slug, a.login_label, a.accepted_at from public.legal_acceptances a join public.societies s on s.id = a.society_id where a.doc_key = 'society-onboarding-agreement' order by a.accepted_at desc;`
Known limit: for the first society the app treats MAIN_ADMIN_EMAIL as the owner, the database treats the oldest committee login as the owner; if they differ, the database owner has to accept (any acceptance in the society counts).
These texts were prepared without a lawyer; see the project doc "Legal assumptions register (29 Nov 2026)".


# PR 5 - platform agreements (29 Nov 2026)

Adds the Society Service Agreement (version 1) and the Data Processing Agreement (version 1) for the society owner, due at onboarding, next to the Onboarding Agreement. No new SQL script: only the registry changes.
Run order: deploy the app PR, then **the regenerated `LG_02_DOCS_SEED.sql`** (test project, then live after a backup). It publishes both. If LG_05 and the seed of PR 4 were already run, a society whose owner has accepted the Onboarding Agreement is asked for these two at the owner's next login, and logins and GO LIVE wait for that. If you have not run the PR 4 seed on live yet, run only this newer seed, so the owner accepts all three once.
Check: the seed ends with the registry list: five rows (two `first_login`, three `onboarding`).
Open for the lawyer (register points B3 to B6): whether GrihSahara is a processor in the legal sense and what a Data Processing Agreement must contain, breach timelines, retention and deletion periods. The texts promise no time limits.


# PR 6 - acceptance audit (29 Nov 2026)
No database script in this PR: nothing to run on Supabase. It only reads `legal_documents` and `legal_acceptances`.
ADMIN -> ACCEPTANCES (society owner only; the server route `/api/legal-audit` checks the owner, a hidden tile is not the check) shows, for the newest published version of each document, how many logins accepted, and per login (flat, tenant, committee, owner) what is accepted (with date) and what is still to do, with "accepted an older version" marked as a re-acceptance. Filters: NOT YET / ACCEPTED / ALL.
- DOWNLOAD CSV: one line per login and document (login, role, flat, document, version, status, accepted time in UTC). Cells that start like a formula are neutralised. The download is written to the access log as "Acceptance list exported".
- COPY REMINDER TEXT: a message for the society's own group listing the flat numbers still to do (never a person's name or login). Nothing is sent by the app.
- Reads ids, emails, roles, flat ids and acceptance records only; no names, phone numbers or family details (`tests/legalAudit.test.ts` lists the tables). Logins come from the owner's own society only (`societyUsers`).
- The owner is counted as owing the owner documents whatever the role of the membership (Aakar's owner is a committee-role login), same rule as `my_legal_status()`.
Same limit as PR 4: for the first society the app's owner (MAIN_ADMIN_EMAIL) can differ from the database's owner; the page is for the app's owner.
Read-only queries for the SQL Editor (same data) are in the manual, Part 29.


# LG_06 - adult consent by the adult themselves (1 Dec 2026; PR 1 of 3, database only)

Run by hand, test project ("aanganone") first, live after a fresh backup. Needs MT_01 - MT_21, LG_01, LG_02, LG_03 (LG_04 / LG_05 do not matter). Safe to run again. Run it BEFORE the screens of PR 2 are deployed: from that moment a flat's login can no longer tick an ADULT (the old "head records that an adult agreed" tick is closed in the database); the head's own switches and the parent / guardian route for a person under 18 (name only) keep working.
1. `LG_06_ADULT_CONSENT.sql`. Check table (10 rows): table RLS true / false / false; secret columns false / false; anon can run the 4 public functions and not create / paper (true / true / true / true / false / false); guard replaced yes / 1; 4 rules; 0 old "adult agreed" ticks; 0 under-18 / unknown-age sensitive switches; N people reset (see the log, via `migration`); privacy contact 0 of N (set in PR 2); latest Privacy Notice version (2 until PR 3 publishes the next).
2. `LG_06_TEST.sql` (**test only**, ends with a red error by design; the last line must say `OVERALL: ALL GOOD`). Needs a society owner login, a flat login and a second flat; a second committee login is used for the "ordinary committee login cannot record a paper form" and "Secretary can" checks (skipped with a note if the project has none).
3. `LG_03_TEST.sql` was written for LG_03 level: after LG_06 its tests 2 and 3 change. Use `LG_06_TEST.sql` from now on.
Undo: `LG_06_UNDO.sql` (stops if consent requests or migration / link / paper log rows exist; copy them out, then set `force` to true). It does NOT switch back on the people LG_06 reset.
What the database now decides: only the head (own details, `self`) and a parent / guardian (person known to be under 18, name only) can be switched on by a flat login. Another adult is switched on only by that adult's own answer on a single-use link (`adult_agreed`) or by a signed paper form recorded by the Chairman / Secretary / society owner (`adult_paper`). Mobile, birthday and business details need the name, and need a known age (not under 18; the head counts as an adult). Switching off is open to the flat's login and any committee login, and cancels waiting links.
Secrets: the link secret and the withdraw secret are shown once and stored only as SHA-256 hashes (`member_consent_requests` holds no secret). The table is read-only for logins (column grant without hashes / device hashes), not in `BACKUP_TABLES`, and not wiped by a restore. After a `GRANTS_ALL.sql` re-run, re-apply the revoke / column grant at the end of LG_06 section 2.
Not in this PR (PR 2 / PR 3): the public `/consent/<secret>` page, the head's "Ask to agree" and QR screens, the committee paper-consent screen, the privacy-contact box in ADMIN, Privacy Notice v3 (device description, link / paper / withdraw wording), the printable paper form, Gujarati / Hindi draft translations with the "English prevails" clause.

## Adult consent screens (2 Dec 2026, PR 2 of 3)
- Public pages `/consent/<secret>` and `/consent/withdraw/<secret>` (no login, public client only). Head: ASK TO AGREE on a family member's card (link shown once, QR, WhatsApp). Committee: ADMIN -> PAPER CONSENT. Society owner: ADMIN -> FLAT SETUP -> PRIVACY CONTACT. Sharing records now show how each change was made (link, paper, withdraw) and the device description.
- Page text is English only; Gujarati / Hindi drafts, the pre-filled printable paper form and Notice v3 come in PR 3. Deploy this PR on a database that already has LG_06 (Aakar live has it).

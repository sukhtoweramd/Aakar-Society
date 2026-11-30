# 01 Initial gap assessment: DPDP readiness of Aakar Society / GrihSahara

Prepared 30 November 2026 from the repository at `main` (7f3b992) and the facts Bhupesh reported from his test and live projects.
**This is an assessment, not a remediation. No code, SQL or database was changed.** It is not legal advice and makes no compliance claim.
Nothing here has been committed or merged; it is presented for approval before PR 2. **PR 2 is not authorised until separately approved.**

**Revision 2 (30 Nov 2026, after owner review):** legal timeline updated against the text of G.S.R. 846(E); retention analysis corrected (Rule 6(1)(e) and Rule 8(3) are not blanket retention rules); Rule 7 and Rule 14 clarified; Notice v2 acceptance criteria added (section 5A); legal-role analysis expanded (section 5B). Only this document and its legal references changed. No application code, SQL, database or production setting was touched.

## 0. How to read the status column

| Code | Meaning |
|---|---|
| CODE | Implemented in application code (read in this repository) |
| SQL | In a SQL script; whether it was run on live is **not** assumed |
| TEST | Reported as run and passing on the test project (aanganone) |
| LIVE | Reported by Bhupesh as run on live (check table or screenshot). Claude cannot see the live database, so "LIVE" always means *reported* |
| NONE | Not implemented |
| UNKNOWN | Could not be verified from the repository |

Every document in this folder must separate: confirmed implementation, proposed implementation, pending deployment, pending operational action, pending legal review.

## 1. The legal timeline, checked against the Gazette text

**What was read.** Claude could not open e-Gazette directly (not reachable from this session). It read a full copy of the Rules whose header shows "The Gazette of India: Extraordinary [Part II, Sec. 3(i)]", "G.S.R. 846(E)", "New Delhi, the 13th November, 2025" and the Government of India Press footer, hosted on a third-party site (dpdpa.com). The quotations below are from that copy. **G.S.R. 843(E) (commencement of the Act) was not opened**; its date and effect are taken from the owner's review note and agree with the Khaitan & Co note. Label for the whole table: **Rules text: confirmed against a copy of the Gazette text; Act commencement: reported by the owner and by a law-firm note, notification not read.** Before any wording in the app cites a Rule number, check it once more against the official PDF.

| Item | Result | Evidence and label |
|---|---|---|
| Rules notified | **G.S.R. 846(E), dated 13 November 2025** (an earlier draft of this assessment said 14 November, which is the press-release date) | Gazette-text copy: "New Delhi, the 13th November, 2025". Confirmed (copy) |
| Act commencement notification | **G.S.R. 843(E), 13 November 2025** | Owner's review note; Khaitan & Co. Reported, notification not read |
| Corrigendum | G.S.R. 892(E) changed "of this Gazette" to "in the Official Gazette" in Rule 1(3); no effect on the date computation | dpdprules.org. Secondary |
| Rule 1(2) | Rules 1, 2 and 17 to 21 in force on publication | Gazette-text copy. Confirmed (copy) |
| Rule 1(3) | **Rule 4** (consent managers) in force one year after publication, i.e. about **13 November 2026**. Concerns consent-manager registration, **not** a housing society | Gazette-text copy for the wording; the date is a computation. Confirmed (copy); computed |
| Rule 1(4) | **Rules 3, 5 to 16, 22 and 23** in force eighteen months after publication, i.e. about **13 May 2027**. This includes notice (3), security (6), breach (7), retention (8), contact (9), children (10), grievance (14) | Gazette-text copy for the wording; the date is a computation, which Khaitan & Co and dpdprules.org also give. Confirmed (copy); computed |
| Rule 7(1), affected Data Principals | Intimate each affected Data Principal "in a concise, clear and plain manner and **without delay**" | Gazette-text copy. Confirmed (copy) |
| Rule 7(2), Board | Initial intimation **without delay**; detailed information "**within seventy-two hours** of becoming aware of the breach, or within such longer period as the Board may allow", the longer period on a **written request** | Rule 7(2) wording read in the copy for the 72 hours and the extension; the "without delay" for the initial Board intimation is from Taxmann and Khaitan & Co. Confirmed (copy) for 72 hours and extension; secondary for the initial notice |
| Rule 14 | The fiduciary responds to **grievances** "within a reasonable period **not exceeding ninety days** under its grievance redressal system". **This is the grievance period. It must not be applied automatically to every data-rights request** (access, correction, erasure, nomination); the Rules' timing for those requests has to be read from the Rules separately (to do in PR 4) | Gazette-text copy for the 90 days. Confirmed (copy). Scope for other rights: UNKNOWN until read |
| Rule 6(1)(e) | **Retain "such logs and personal data for a period of one year"** for the security purposes the rule lists (detection of unauthorised access, investigation, remediation, continued processing). It is limited to those logs and that personal data. It is **not** a requirement to keep every society record, file or backup for a year | Gazette-text copy for the phrase; scope as stated in the owner's review. The surrounding sub-clauses should be re-read in full in PR 6 |
| Rule 8(3) | A **separate** minimum of one year from the date of processing, only "for the purposes as specified in the Seventh Schedule". Also **not** a blanket retention rule | Gazette-text copy for the phrases quoted. Confirmed (copy). The Seventh Schedule list itself was not read |
| Rule 9 | The fiduciary must "prominently publish on its website or app" the business contact information of the Data Protection Officer, if applicable. The Act s8(9) also speaks of a person who can answer questions | Gazette-text copy for the quoted words. Confirmed (copy). The full rule text to be read in PR 2 |
| Rule 3 | A notice must give the means by which the Data Principal can **(i) withdraw consent, "with the ease of doing so being comparable to that with which such consent was given"; (ii) exercise her rights under the Act; (iii) make a complaint to the Board** | Gazette-text copy. Confirmed (copy) |
| Rule 10 | Verifiable consent of the parent before processing a child's data; "adult" = completed eighteen years | Gazette-text copy. Confirmed (copy) |

**What this does to the earlier gap assessment.**
- Item 9 (retention) and section 6 (PR 6) must not use a one-year period as a general rule. Rules 6(1)(e) and 8(3) set minimums for **named purposes**. Every other category stays purpose-based and society-configured, as the specification already says.
- Rule 14 shapes the **grievance** workflow (PR 4). The data-rights workflow gets its own timing once the relevant rules are read.
- Rule 7 gives two different duties: affected people **without delay**; the Board an initial intimation **without delay** and detailed information within 72 hours, subject to the permitted extension. The incident register (PR 5) tracks both.

**Corrections to what Claude wrote earlier in the manual (Parts 28, 32, 34 and the assumptions register):**
- "Child" is defined in s2(f), not s2(k). Already corrected.
- The manual said the Board must be told "within hours". Wrong; replaced with the Rule 7 wording above. Already corrected in Parts 32 and 34. The Gazette-text reading is not yet reflected in them (it still calls the sources law-firm notes); to be updated in the manual with this revision.
- The manual and an earlier version of this assessment said the Rules were notified on 14 November 2025. The Gazette date is 13 November 2025; 14 November is the date of the press release.

Until 13 May 2027 the main duties are not in force; the app must not describe them as already enforceable.

## 2. Premises in the specification that were checked, not assumed

| Premise | Finding |
|---|---|
| "Do not create duplicate consent, audit or legal-document systems" together with "introduce a centralised consent architecture" | These pull in opposite directions. Three consent-like records already exist: `legal_acceptances` (notice / terms / agreements), `members.share_*` with `member_sharing_log` (optional sharing), `flats.directory_consent` (one-tick mode). **Recommendation:** extend these. Add a purpose registry as data, and a new table only for optional processing that has no record today (for example the AI helper if it is made opt-in). Needs your decision (section 9). |
| "Committee members must not grant optional consent on behalf of residents" | **Already true in code and database** for sharing: a committee login can only switch a person's sharing OFF (LG_03 `members_sharing_guard`). CODE + SQL, TEST, reported LIVE. |
| "Platform administrator must not gain unrestricted access to resident data" | **Already true by design**: `/api/platform` reads societies, memberships, profile and flat counts only; a test lists the tables and fails if another is added. CODE + TEST. |
| "OTP-based verification for adult consent" | **There is no OTP or SMS/email-sending capability anywhere in the repository** (searched). Adults in a flat have no logins. This is a new vendor, a cost and a design decision, not a small change (section 9). |
| "Do not assume SQL in GitHub has been applied to production" | Followed. LG_01 to LG_05 are the only scripts whose live state Bhupesh has reported in this series; MT_01 to MT_21 are described as live in `CLAUDE.md`. Anything else is marked UNKNOWN. |

## 3. Findings

Risk is the risk to residents and to the society if the gap stays open after 13 May 2027; it is not a legal opinion.

### 3.1 Notice and consent

| # | Existing feature | Where | DB dependency | Enforced server-side? | DPDP reference | Gap | Recommendation | Risk | Status |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Society Privacy Notice v1 | `lib/legalDocs.ts` | `legal_documents` | Text only | s5, Rule 3 | No itemised **purpose per data category**; **no named contact**; no 90-day grievance statement; retention is generic ("while needed"); no processing locations; **does not mention that the HELP chat sends a flat's dues, complaints and document status (and, for the committee, owner names with amounts) to Cloudflare Workers AI** (it mentions only the payment-screenshot reader) | Notice v2 after PR 2/3 decisions: purpose table, contact, grievance route, retention principles, AI disclosure. A new version asks every login again (Part 33) | **High** | CODE; published, LIVE (reported) |
| 2 | Acceptance of notice and terms | `LegalAccept.tsx`, `lib/legalStatus.ts`, `accept_legal_document()` | `legal_acceptances` (append only, wall) | **Yes** for the record (only the function writes) and for directory visibility (`legal_ok()` in two views). The screen gate fails **open** if status cannot be read | s6 (acceptance ≠ consent for optional purposes) | Acceptance is correctly kept separate from sharing consent. Wording on the accept page ("accept") for a notice should be reviewed so a notice is *acknowledged*, not presented as consent | Review page wording; keep the registry design | Low | CODE, SQL, TEST, LIVE (reported) |
| 3 | Per-person sharing switches (name, mobile, birthday, business) with basis `self` / `adult_agreed` / `guardian` | `legal/LG_03_MEMBER_SHARING.sql`, `lib/memberSharing.ts`, `MemberSharing.tsx` | `members.share_*`, `sharing_basis`, trigger `members_sharing_guard`, `member_sharing_log` | **Yes**, by trigger; log is append only | s6, s9 | Basis is **declared by the head**; nothing proves that an adult agreed or that a "guardian" is one. Adults have no login. | Decision on verification (section 9); do not claim verification the app cannot perform | **High** | CODE, SQL, TEST, LIVE (reported) |
| 4 | One-tick-per-flat mode (Aakar uses it) | `ConsentCard.tsx`, `flats.directory_consent` | `flats`, `society_profile.sharing_mode` | Yes (database) | s6 | Weaker record than per person; head's declaration covers every adult. Specification item 2 says the head must not automatically speak for adults: this mode does exactly that by design | Keep as an explicit, labelled choice; show the society owner the weaker position; legal review | High | CODE, SQL, LIVE |
| 5 | Children's data | `members` (name, relation, mobile, `age`, `dob`), `birthdays.ts`, `DirectoryTab.tsx`, `LoginBanner.tsx` | `members` | Partly | s9, Rule 10 | Under-18 sharing needs `guardian` basis (enforced), but **parent identity/age is not verified**. The birthday banner and directory use dates of birth; what each screen shows to whom was **not examined in this pass** | Field-by-field review in PR 3 (UI + SQL); Rule 10 reading by a lawyer | **High** | CODE, SQL; UNKNOWN for screens |

### 3.2 Rights, grievance, incidents, retention

| # | Existing feature | Where | Gap | Recommendation | Risk | Status |
|---|---|---|---|---|---|---|
| 6 | Data-rights requests | none. Closest: the complaints feature (`COMPLAINTS.sql`) and members editing some of their own details | No request type for access / correction / erasure / withdrawal / nomination; no request ID, status, verification, assignment or response record. Notice says "tell the Secretary or committee" | New module in PR 4, built on the complaints pattern (per society, RLS, owner-only erasure decisions) rather than a second workflow engine | **High** | NONE |
| 7 | Grievance mechanism | none beyond complaints | No named grievance contact per society, no acknowledgement, no 90-day tracking, no escalation | Per-society contact field (setup screen), tracking in the same module; separate platform-level contact | **High** | NONE |
| 8 | Incident register | none. `access_log` (actor, action, target, details, society) written **by server routes only for some sensitive actions** | No incident record, no 72-hour follow-up tracking, no affected-people list, no evidence preservation. The DPA text promises notice "without undue delay" to the owner | PR 5: society-scoped register + platform register; read-only history; **procedure first, software second** | **High** | NONE |
| 9 | Retention and deletion | none. A "clear test data" function exists (testing only) | No retention settings, expiry detection, deletion queue, R2 object deletion workflow or deletion log. **`access_log` and backup files have no expiry** (no deletion code found). Erasure of a person today is manual | PR 6: configurable per society; **never one global period**. Treat Rule 6(1)(e) (one-year retention of the security logs and personal data it names) and Rule 8(3) (one-year minimum for Seventh Schedule purposes) as **purpose-specific minimums, not a rule to keep every record or backup for a year**; do not delete bills/receipts on request; document that backups are not instantly purged | **High** | NONE |

### 3.3 Processors, vendors and AI

| # | Existing feature | Where | Gap | Recommendation | Risk | Status |
|---|---|---|---|---|---|---|
| 10 | Service Agreement and DPA v1 | `lib/legalDocs.ts` | No time limits, fees, liability, retention or sub-processor list; no privacy contact; whether GrihSahara is only a processor for **all** its processing (for example its own logs, owner accounts, counts) is not decided | Legal review first; then DPA v2 | Medium-High | CODE, LIVE (reported) |
| 11 | Vendor register | none | Supabase, Cloudflare (R2 and Workers AI), Vercel are named in the notice. **Processing locations, retention, training use and contract status are unverified.** Not assumed to be India | Register in PR 7 filled from each vendor's documents, with source and date. Claude can read public vendor pages; the account settings (regions) only the owner can read | Medium-High | NONE (names only) |
| 12 | Payment screenshot reader | `app/api/read-payment/route.ts` | Sends **only the image** to Workers AI (stated in the code and visible in the request body). The picture can still contain third-party names and account details. Login required; 8 reads per minute per login, in memory per server instance (soft). Provider retention and training use: **UNKNOWN** | Keep minimal; verify Cloudflare's terms for retention; keep the upload optional (the committee still verifies) | Medium | CODE; UNKNOWN |
| 13 | HELP assistant | `app/api/help/route.ts`, `lib/helpData.ts` | Sends the question, the guide and, for the asker's own flat, **bills, payments, complaints, bookings, letter requests, document status**; for a committee login, **flat ids, owner names and amounts of the whole society**, to Cloudflare Workers AI. Read through the caller's own login (good, no server key). **No consent step, not disclosed in the notice, no rate limit** on this route | Disclose in notice v2; decide opt-in vs always-on; for the committee case consider flat ids and amounts without names; add the same limiter | **High** (disclosure), Medium (minimisation) | CODE |

### 3.4 Security (existing multi-tenant design preserved)

| # | Area | Finding | Risk | Status |
|---|---|---|---|---|
| 14 | Society isolation | Wall on every society table (MT_04), per-society keys, owner-rights functions, directory views, server routes naming the society; `MT_18_WALLS_TEST.sql` makes a login of another society attempt every read/write. Verified on the test project; live reported for the scripts, **not re-tested on live (and must never be)** | Low-Medium | SQL, TEST, LIVE (reported) |
| 15 | Server-key routes | The server key skips the database wall, so safety rests on code naming the society. A test (`tests/serverRoutesSociety.test.ts`) fails if a listed route stops doing so. **Routes added later must be added to that test**; coverage of every route was not re-audited here | Medium | CODE, TEST |
| 16 | Least privilege | A committee login has full access to every member's personal details (`committee_all` policy, `RESIDENT_ACCESS.sql`). The only narrowing is Chairman/Secretary for approvals. Spec phase 9 asks to avoid "everything visible to committee because they are committee" | Medium | CODE, SQL |
| 17 | Authentication | Minimum 8 characters on change; generated passwords 10 (flat) and 12 (committee) characters; forced change on first login; public sign-up and anonymous sign-in OFF (reported in `CLAUDE.md`; live setting not verified). **No multi-factor** for owner or committee. Session length, revocation and password-reset behaviour are Supabase defaults and were **not verified** | Medium | CODE; UNKNOWN |
| 18 | Files | Signed links 10 and 2 minutes, `folderAccess` rules, per-society keys, payment proofs through their own route. **Whether the live R2 bucket is private is UNKNOWN to Claude**; `CLAUDE.md` speaks of "after the bucket is made private", and old public addresses are still recognised. If the bucket is still public, flat documents (sale deeds, rent agreements) are reachable by address | **Critical until confirmed** | CODE; UNKNOWN |
| 19 | Application security | Security headers present; Content-Security-Policy is **report-only** (not enforced; stated in `next.config.js`); `esc()` rule for printed HTML; production dependency audit on 30 Nov 2026: **0 known vulnerabilities** (`npm audit --omit=dev`). Rate limiting exists only on the screenshot reader. Login throttling is Supabase's. A full XSS / CSRF / injection review was **not done** in this pass | Medium | CODE |
| 20 | Secrets in the repository | `.env.example` holds names only. A scan of the full Git history for Supabase secret keys, JWT-shaped tokens, AWS-style keys, Cloudflare tokens and private-key blocks found **no secret**; four matches were test patterns that *forbid* tokens. **The scan used a short list of patterns and cannot prove absence**; a dedicated scanner (for example gitleaks) should be run in PR 8 | Low | CODE |
| 21 | Backups | Backups are JSON of the society's tables in R2 under `backups/` (per society). They contain every personal field. No expiry. Legal acceptance and sharing log tables are deliberately not in them | Medium | CODE |

## 4. Critical risks (in order)

1. **R2 bucket privacy on live** (item 18): unknown, potentially exposes property documents. Cheapest to check: owner opens one old public file address while logged out.
2. **HELP assistant sends personal data to an AI provider without disclosure** (item 13), including owner names with amounts for committee logins.
3. **No rights, grievance, incident or retention process** (items 6 to 9) with the main duties starting **13 May 2027**, about five and a half months away.
4. **Consent record for adults and children rests on the head's declaration** (items 3 to 5): the app cannot show that an adult agreed or that a guardian is a guardian. The legal sufficiency is unknown.
5. **Privacy Notice v1 is thin** against s5 and Rule 3 (item 1).

## 5. Proposed target architecture (reuse first)

- **Notice and purposes:** keep the registry and acceptance design. Add a purpose and data-category list as code (`lib/dataPurposes.ts`, tested), used by the notice text, the data-rights screen and the retention settings, so the three never disagree.
- **Consent:** keep `members.share_*` + `member_sharing_log` as the optional-sharing record; add a consent kind only where a processing is optional and unrecorded today (the HELP assistant if made opt-in). No parallel "master consent" table.
- **Rights and grievance:** one `privacy_requests` module per society (request kinds: access, correct, complete, update, erase, withdraw, grievance, nominee), status flow from the specification, `society_id` default `active_society()`, wall, grants, `BACKUP_TABLES` decision (evidence-like, so likely excluded like acceptances), append-only history.
- **Incidents:** society-scoped register plus a platform register for infrastructure incidents; read-only history; written procedure and named people before software.
- **Retention:** per-society settings by category, a read-only "due for review" list first, deletion only with approval, R2 deletion, a deletion log, and a plain statement about backups.
- **Vendors:** a maintained register (file in the repository, no secrets), each line dated and sourced.
- All new tables follow `CLAUDE.md`: RLS, policies, revokes and grants, `society_id` default, wall, backup list and restore decision, `_TEST` and `_UNDO`, covered by `MT_18_WALLS_TEST.sql`.

## 5A. Notice v2: acceptance criteria (proposed; PR 2)

Notice v2 is not accepted for publication unless it:

1. **Rule 3(i) withdrawal:** says how a person withdraws consent and that doing so is comparable in ease to giving it, and the app provides that means (today: the sharing switches; for any new optional processing, a switch of the same kind).
2. **Rule 3(ii) rights:** says how a person exercises each right under the Act and where (the data-rights screen of PR 4, and an alternative route for a person without the app).
3. **Rule 3(iii) Board complaint:** says how to make a complaint to the Data Protection Board and that the society's own grievance route should be tried first (s13).
4. **Rule 9 contact:** publishes the society's privacy / grievance contact prominently (in the notice and on the app), and the platform's contact for GrihSahara's own processing. A society that has not named one cannot publish Notice v2 for its members; the setup screen must say so.
5. **s5 content:** lists the personal data by category, the purpose of each (from the purpose list), and the service providers including the AI service and what it receives.
6. **Rule 14:** states the grievance route and that a reply will be given within a reasonable period not exceeding 90 days. It does not promise 90 days for every kind of request.
7. **Retention:** states the principles and any society-configured periods; says plainly that backups are not purged at once.
8. **Honesty:** no word of compliance, certification or guarantee; the "prepared without legal review" line stays; the text matches what the app does in the society's chosen sharing mode.
9. **Process:** published as version 2 through the existing registry; the release is planned knowing every login in every society will be asked again.

Each criterion is **proposed**, not implemented. Whether the wording meets Rule 3 and Rule 9 is a **pending legal review** item.

## 5B. Legal roles: GrihSahara as service provider and as itself (expanded)

The earlier draft treated GrihSahara as the processor for everything. That is **not assumed** here. The roles depend on who decides the purpose and means of each processing (Act s2(i) fiduciary, s2(k) processor). The table separates the processing and gives a working view; **every row is for legal review**. Labels: CODE = what the repository shows; the role itself is UNKNOWN until reviewed.

| Processing | What the repository shows | Working view (not a legal conclusion) |
|---|---|---|
| **A. Society records held for a society** (flats, members, vehicles, bills, complaints, files, backups) | The society decides the purposes; GrihSahara hosts and operates the software; platform route reads counts only (CODE, TEST) | Society = fiduciary; GrihSahara = processor for this. Needs a DPA that covers instructions, security, sub-processors, breach help, return and deletion. DPA v1 exists and lacks several of these. **Pending legal review** |
| **B. Platform accounts** (the platform owner login, society owner logins and emails created for a society, society name, address word, flat counts, onboarding agreement acceptances shown per society) | GrihSahara decides these purposes (running its own service, contracting, billing later). `/api/platform` and the platform screens read them (CODE) | Likely GrihSahara's **own** processing, which would make it a fiduciary for this part. Needs its own notice (or a platform privacy notice), a contact, a retention rule. UNKNOWN, needs legal view |
| **C. Support and administration** (answering a society's questions, fixing data, any look into a society's records) | There is no support access in the code; the platform route does not open resident data (CODE, TEST). How support works in practice is **not written down** | Depends on instructions: acting on a society's request looks like processor work; acting on its own initiative looks like fiduciary work. Needs a written support procedure and access rule first. UNKNOWN |
| **D. Security logs and monitoring** (`access_log` rows written by server routes; Vercel / Supabase / Cloudflare platform logs; refused-action records) | `access_log` holds actor email, action, target, details, society; no expiry (CODE). Provider logs are outside the repository | Partly the society's security duty (s8(5)) and partly the platform's own. Rule 6(1)(e) names a one-year retention for the logs it describes. Who holds which log, and for how long, is UNKNOWN |
| **E. Consent and acceptance evidence** (`legal_acceptances`, `member_sharing_log`) | Written by the database functions; per society; not in backups on purpose (CODE) | The society needs it as evidence of its notice and consent; GrihSahara keeps it for the society. Likely processor-for-society. Retention rule UNKNOWN |
| **F. AI processing** (payment screenshots; HELP prompts) | Sent to Cloudflare Workers AI through GrihSahara's server with GrihSahara's token (CODE) | Who decides to use the AI is GrihSahara (product design). The society may or may not have chosen it. This is a role question for legal review **and** a sub-processor / disclosure question. UNKNOWN |
| **G. Analytics, product improvement, billing of societies** | None found in the repository (not searched beyond the AI and logging calls; to confirm in PR 7) | If any is added later it is GrihSahara's own processing and needs its own notice and purpose |

**Consequences if the working view holds (proposed, not done):** a separate platform privacy notice and contact for rows B to D; the DPA limited to row A, E and the parts of F that run on a society's instruction; a written support-access procedure; an explicit statement in each society's notice of what GrihSahara does as service provider and a pointer to GrihSahara's own notice for the rest. The existing rule "GrihSahara never reads society records" stays a design rule, and the DPA / notice must not promise more than the code enforces.

## 6. Recommended sequence (adjusted for the 13 May 2027 date)

| PR | Scope | Why this order |
|---|---|---|
| 1 | This audit and `docs/dpdp/` (docs only) | Needs your approval of this assessment |
| 1a (before everything) | **Operational checks, no code:** confirm R2 privacy on live; confirm vendor regions; decide the HELP assistant question | Cheap, removes the only Critical item |
| 2 | Purpose list, Notice v2 draft, HELP disclosure (and opt-in or minimisation if chosen) | Everything else refers to purposes |
| 3 | Individual and children's consent (after your decision on OTP / own logins / guardian check) | Largest design question |
| 4 | Data rights and grievance | Core duties |
| 5 | Incident register and procedure | Core duties |
| 6 | Retention and deletion | Core duties |
| 7 | DPA v2 and vendor register (after legal review) | Needs legal input |
| 8 | Security: gitleaks, enforce CSP trial, login/HELP limits, MFA for owner and committee, committee least-privilege review | Hardening |
| 9 | Final tests and verification report | Closes the series |

Each PR will list files, database changes, SQL tests and undo scripts, live impact, multi-tenant compatibility and test results. Nothing will be merged without your "merge", and SQL is always run by you, test project first.

## 7. Impact on existing users and data

- **Notice v2** (and any new version of an everyday document) asks **every login in every society** to accept again; unaccepted logins see only the accept page. Plan it in one release with a message (Part 30, drafts).
- New tables are additive. No existing record is changed or deleted; historical acceptances and the sharing log are never touched.
- **A change to `members` or sharing rules** touches live family data and the Aakar one-tick setting: it needs a fresh backup, a test-project run, and a written rollback.
- Retention work will **identify** data due for deletion; it will not delete anything automatically in the first release.

## 8. What needs legal advice, not software

1. Whether a housing society is a data fiduciary and GrihSahara its processor, **including for GrihSahara's own processing** (logs, owner accounts, counts).
2. What counts as verifiable consent of an adult family member through the head of family, and whether one tick per flat can stand.
3. Rule 10 for children: what identity and age checks are required for a parent or guardian, and whether any exemption applies to a society.
4. What a Data Processing Agreement must contain; breach duties of the society versus the platform.
5. Retention periods for financial records and consent evidence; **how Rule 6(1)(e) and Rule 8(3) apply** to the logs and data that a society's app and GrihSahara actually hold (they are purpose-specific, not general); the Seventh Schedule list.
6. What Rule 9 requires of a society (and of GrihSahara) for the published contact; how the 90-day grievance period of Rule 14 is counted; **the period that applies to data-rights requests other than grievances**.
6A. Whether GrihSahara is a fiduciary for the processing in rows B to D and F of section 5B, and how the DPA and notices should divide the roles.
7. Whether a recorded "acceptance" through one login can bind a society (owner authority) and an adult household member (shared login).

## 9. Decisions needed from the owner

1. **OTP for adults:** (a) no OTP, keep head's declaration and say so honestly; (b) email OTP (needs an email-sending service); (c) SMS OTP (needs an SMS provider, cost and a new vendor); (d) give each adult an optional own login. Claude's view: (a) or (d) first; (c) is the heaviest.
2. **HELP assistant:** (a) keep, disclose in notice v2; (b) opt-in per login; (c) remove personal data from the prompt (flat ids and amounts only); (d) switch off the data-reading part.
3. **Who is the grievance contact** in Aakar (a named person is needed in the notice), and the field for other societies.
4. **Retention starting values:** none proposed by Claude as legal fact; the owner's committee proposes, a lawyer checks. Purpose-specific minimums from Rules 6(1)(e) and 8(3) are applied only to the data they cover.
5. **One tick per flat:** keep as an allowed mode or phase it out for new societies.
6. **Is the R2 bucket private on live?** and **which regions** Supabase, Cloudflare and Vercel use for Aakar's project (only the owner can read these).

## 10. Not verified in this pass

- G.S.R. 843(E) (Act commencement) was **not opened**; Rules text was read in a copy of G.S.R. 846(E) hosted on a third-party site, not on e-Gazette. The full Rule 6, Rule 8 and Seventh Schedule text, and the Rules' timing for data-rights requests other than grievances, still to be read in full.
- Live state of any SQL beyond what Bhupesh reported; live R2 privacy; vendor regions and terms.
- Session length, password-reset behaviour, MFA availability in the Supabase project.
- Screens that show dates of birth, mobile numbers and business details to other members, field by field (first task of PR 3).
- Full XSS / CSRF / injection review; every server route's society checks beyond the existing test.
- Phone-width behaviour of the accept page and Acceptances screen (carried over from the manual).
- The role analysis in 5B is a working view; nothing in the repository or the documents decides it.

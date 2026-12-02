-- LG_06 (1 Dec 2026) - adult consent by the adult themselves: single-use link, QR, or signed paper form (PR 1 of 3: DATABASE ONLY; no screen changes yet).
-- Run by hand in the Supabase SQL Editor, AFTER MT_01 - MT_21, LG_01, LG_02, LG_03 and LG_04 (and LG_05). Take a fresh backup first.
-- Try it on the TEST project ("aanganone") first, then LG_06_TEST.sql there only (rolled back). Safe to run again. Undo: LG_06_UNDO.sql.
-- Run it BEFORE the PR 2 screens are deployed: from this moment the flat's own login can NO LONGER switch sharing on for another adult;
-- the old "head records that an adult agreed" tick is closed in the database (the PR 2 screens replace it with the link / paper route).
--
-- What changes
--   Who may switch sharing ON, per person (the database decides, not the screen):
--     * the head of family (members.is_head) for themselves, basis 'self'               - as before, by that flat's own login;
--     * a parent / guardian for a person KNOWN to be under 18, basis 'guardian'          - name only: never mobile, birthday or business under 18;
--     * any other adult: ONLY when that adult agrees themselves, through a single-use consent link (basis 'adult_agreed') or the committee records a signed paper
--       form (basis 'adult_paper'). A flat login can no longer tick it for them, and nobody can use 'guardian' for an adult.
--     * Mobile, birthday and business details need the name to be on (business details now too) and need a KNOWN age: a person with no date of birth / age
--       on file cannot have them shown, except the head of family (treated as an adult).
--   Switching OFF is unchanged: the flat's own login and any committee login, no consent needed. Switching a person off also cancels their waiting links.
--   member_consent_requests (new table, per society, society wall): one row per link / paper form. The link's secret is stored only as a SHA-256 hash (the secret itself is
--     shown once to the flat's login and never kept). Records: what was asked, what was agreed, the Privacy Notice version + hash shown, language, when, a SHORT device
--     description (no IP address), whether the link was opened on the same browser that made it, or, for paper, the form reference, date and who recorded it.
--     Read-only for logins (no secret columns); NOT in the society backup / restore on purpose (evidence, like legal_acceptances).
--   Functions (all SECURITY DEFINER; each names its society itself, MT_17):
--     create_consent_request(member, items, language, device_hash)   flat's own login, adult only; replaces older waiting links; returns the secret ONCE
--     consent_request_view(token)       anon: what would be shown (phone numbers masked), who asks, the notice, the contact; one generic answer for unknown / used / expired
--     consent_request_answer(token, items, confirmed, ...)  anon: needs the "I am <name>" tick; single use; switches exactly the ticked items on (or all off when none)
--     consent_withdraw_view(secret) / consent_withdraw(secret)   anon: the adult stops sharing, one way (off only)
--     record_paper_consent(member, items, form_ref, form_date, language)   Chairman / Secretary flat's committee login or the society owner only
--   members_sharing_guard: rewritten (rules above); every change made through a link / paper / withdraw is logged by the guard itself with who / how.
--   member_sharing_log: new columns via, request_id, device, note. society_profile.privacy_contact: the Secretary / office contact shown on the consent page.
--   One-off reset at the end of the script (re-runnable, finds nothing the second time; every reset is written to the log, via 'migration'):
--     people whose sharing rests on 'adult_agreed' (the old head's tick), minors / unknown-age people with mobile, birthday or business on, business without name.
-- Rules (CLAUDE.md): RLS + society wall + `revoke all ... from anon` + grants in the same script; the new table is NOT in BACKUP_TABLES on purpose.

do $$
begin
  if to_regprocedure('public.active_society()') is null or to_regprocedure('public.is_committee()') is null
     or to_regprocedure('public.is_main_admin()') is null or to_regprocedure('public.my_home_flat()') is null then
    raise exception 'Run the multi-tenant scripts first (MT_01 - MT_21). Nothing was changed.';
  end if;
  if to_regclass('public.member_sharing_log') is null or to_regprocedure('public.members_sharing_guard()') is null then
    raise exception 'Run LG_03_MEMBER_SHARING.sql first. Nothing was changed.';
  end if;
  if to_regclass('public.legal_documents') is null then
    raise exception 'Run LG_01_LEGAL_TABLES.sql first. Nothing was changed.';
  end if;
  if to_regclass('public.society_profile') is null then
    raise exception 'society_profile is missing. Nothing was changed.';
  end if;
end $$;

-- 0. The live guard must still be the LG_03 text (or already this script's text) before it is replaced ---------------------------------------
create table if not exists public.zz_lg06_function_backup (
  fn       text primary key,
  def      text not null,
  saved_at timestamptz not null default now()
);
alter table public.zz_lg06_function_backup enable row level security;      -- no policy: only the SQL Editor / server key can read it
revoke all on public.zz_lg06_function_backup from anon, authenticated;
grant select, insert, update, delete on public.zz_lg06_function_backup to service_role;

do $$
declare d text;
begin
  d := pg_get_functiondef('public.members_sharing_guard()'::regprocedure);
  if d !~ 'member_consent_requests' then
    if d !~ 'Only a login of this flat can switch sharing on for a person' or d !~ 'can be used only for the head of family' or d !~ 'Say who agreed before switching sharing on' then
      raise exception 'The live members_sharing_guard() is not the LG_03 text, so it was not replaced. Send me its text (select pg_get_functiondef(''public.members_sharing_guard()''::regprocedure);). Nothing was changed.';
    end if;
    insert into public.zz_lg06_function_backup (fn, def) values ('public.members_sharing_guard()', d)
      on conflict (fn) do nothing;                                           -- only the true original is kept; a re-run never overwrites it
  end if;
end $$;

-- 1. Small additions to existing tables ----------------------------------------------------------------------------------------------------
alter table public.society_profile add column if not exists privacy_contact text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'society_profile_privacy_contact_len' and conrelid = 'public.society_profile'::regclass) then
    alter table public.society_profile add constraint society_profile_privacy_contact_len check (privacy_contact is null or length(privacy_contact) <= 300);
  end if;
end $$;

alter table public.member_sharing_log add column if not exists via        text not null default 'login';
alter table public.member_sharing_log add column if not exists request_id uuid;
alter table public.member_sharing_log add column if not exists device     text;
alter table public.member_sharing_log add column if not exists note       text;
alter table public.member_sharing_log drop constraint if exists member_sharing_log_via_check;
alter table public.member_sharing_log add constraint member_sharing_log_via_check
  check (via in ('login', 'consent_link', 'paper', 'consent_withdraw', 'migration'));

-- 2. The requests table --------------------------------------------------------------------------------------------------------------------
create table if not exists public.member_consent_requests (
  id                  uuid        primary key default gen_random_uuid(),
  society_id          uuid        not null default public.active_society() references public.societies(id),
  member_id           uuid        not null,                  -- no foreign key on purpose: the record outlives a removed family member
  flat_id             text        not null,
  member_name         text,                                  -- the person's name when asked
  kind                text        not null check (kind in ('link', 'paper')),
  items_asked         jsonb       not null,                  -- e.g. ["name","mobile"]
  items_agreed        jsonb,
  status              text        not null default 'pending' check (status in ('pending', 'agreed', 'declined', 'revoked', 'superseded')),
  token_hash          text unique,                           -- SHA-256 of the link secret (kind link); the secret itself is never stored
  withdraw_hash       text unique,                           -- SHA-256 of the withdraw secret (given once, after agreeing)
  language            text        not null default 'en' check (language in ('en', 'gu', 'hi')),
  notice_key          text,
  notice_version      integer,
  notice_hash         text,
  created_by          uuid,
  created_by_label    text,
  created_at          timestamptz not null default now(),
  expires_at          timestamptz not null default (now() + interval '7 days'),
  create_device_hash  text,                                  -- hash of the browser that made the link (to notice "opened on the same browser")
  decided_at          timestamptz,
  decided_txid        bigint,                                -- the transaction that decided it: lets the guard recognise a change made through this row
  applied             boolean     not null default false,    -- set by the guard when it has used this row for ONE change of the member (single use)
  submit_device       text,                                  -- short description only, e.g. "Android phone, Chrome" (never an IP address)
  submit_device_hash  text,
  same_device         boolean,
  answered_login      text,                                  -- the login's email if the answer was sent from a browser that was logged in
  paper_ref           text,
  paper_date          date,
  recorded_by         uuid,
  recorded_by_label   text,
  withdrawn_at        timestamptz,
  check (kind = 'link' or (paper_ref is not null and paper_date is not null and recorded_by is not null)),
  check (kind = 'paper' or token_hash is not null)
);
alter table public.member_consent_requests add column if not exists applied boolean not null default false;   -- (re-run safe)
create index if not exists member_consent_requests_member_idx on public.member_consent_requests (society_id, member_id, created_at);
create index if not exists member_consent_requests_flat_idx   on public.member_consent_requests (society_id, flat_id, created_at);

alter table public.member_consent_requests enable row level security;
drop policy if exists society_wall on public.member_consent_requests;
create policy society_wall on public.member_consent_requests as restrictive for all to authenticated
  using (society_id = (select public.active_society())) with check (society_id = (select public.active_society()));
drop policy if exists member_consent_requests_read on public.member_consent_requests;
create policy member_consent_requests_read on public.member_consent_requests for select to authenticated
  using ((select public.is_committee()) or flat_id = (select public.my_home_flat()));

revoke all on public.member_consent_requests from anon;
revoke all on public.member_consent_requests from authenticated;
-- logins read only the columns below (never the secrets' hashes, device hashes or the login that answered); rows are written by the functions only
grant select (id, society_id, member_id, flat_id, member_name, kind, items_asked, items_agreed, status, language, notice_key, notice_version,
              created_by_label, created_at, expires_at, decided_at, same_device, paper_ref, paper_date, recorded_by_label, withdrawn_at)
  on public.member_consent_requests to authenticated;
grant select, insert, update, delete on public.member_consent_requests to service_role;

-- 3. The consent rules inside the database ---------------------------------------------------------------------------------------------------
alter table public.members drop constraint if exists members_sharing_basis_values;
alter table public.members drop constraint if exists members_sharing_needs_name;

-- 4. Helpers (not callable from the app) -----------------------------------------------------------------------------------------------------
create or replace function public.consent_hash(p_secret text) returns text
language sql immutable as $$ select encode(sha256(convert_to(coalesce(p_secret, ''), 'UTF8')), 'hex') $$;
revoke all on function public.consent_hash(text) from public, anon, authenticated;

create or replace function public.consent_new_secret() returns text
language sql volatile as $$ select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') $$;      -- 64 hex characters, 244 random bits
revoke all on function public.consent_new_secret() from public, anon, authenticated;

create or replace function public.consent_mask_phone(p text) returns text
language sql immutable as $$
  select case when p is null or length(trim(p)) = 0 then null
              when length(trim(p)) <= 4 then repeat('X', length(trim(p)))
              else left(trim(p), 2) || repeat('X', length(trim(p)) - 4) || right(trim(p), 2) end
$$;
revoke all on function public.consent_mask_phone(text) from public, anon, authenticated;

-- is this person known to be under 18 (true), known adult (false), or unknown (null)?
create or replace function public.consent_is_minor(p_dob date, p_age numeric) returns boolean
language sql immutable as $$
  select case when p_dob is not null then p_dob > (current_date - interval '18 years')::date
              when p_age is not null then p_age < 18 else null end
$$;
revoke all on function public.consent_is_minor(date, numeric) from public, anon, authenticated;

-- the items asked must be a non-empty list of known keys; mobile / birthday / business need the name
create or replace function public.consent_items_ok(p_items text[]) returns boolean
language sql immutable as $$
  select p_items is not null and cardinality(p_items) > 0
     and p_items <@ array['name', 'mobile', 'birthday', 'business']::text[]
     and ('name' = any (p_items) or not (p_items && array['mobile', 'birthday', 'business']::text[]))
$$;
revoke all on function public.consent_items_ok(text[]) from public, anon, authenticated;

-- the Privacy Notice every consent is recorded against (the latest published version of the registry)
create or replace function public.consent_notice() returns table (doc_key text, version integer, sha256 text)
language sql stable security definer set search_path = public as $$
  select d.doc_key, d.version, d.sha256 from public.legal_documents d
   where d.doc_key = 'society-privacy-notice' and d.status = 'published' order by d.version desc limit 1
$$;
revoke all on function public.consent_notice() from public, anon, authenticated;

-- 5. The guard: one place for every rule, and the only writer of the log ---------------------------------------------------------------------
create or replace function public.members_sharing_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  old_s jsonb; new_s jsonb; k text;
  turned_on boolean := false; turned_off boolean := false; basis_changed boolean; any_on boolean; act text;
  home text; minor boolean; label text; role_ text; own_flat boolean;
  req public.member_consent_requests; authorised boolean := false; via_ text := 'login'; note_ text; device_ text;
  sensitive boolean;
begin
  -- the name is the key: no name, no mobile, no birthday, no business details
  if not coalesce(new.share_name, false) then new.share_mobile := false; new.share_birthday := false; new.share_business := false; end if;

  new_s := jsonb_build_object('name', coalesce(new.share_name, false), 'mobile', coalesce(new.share_mobile, false),
                              'birthday', coalesce(new.share_birthday, false), 'business', coalesce(new.share_business, false));
  old_s := case when tg_op = 'UPDATE'
                then jsonb_build_object('name', old.share_name, 'mobile', old.share_mobile, 'birthday', old.share_birthday, 'business', old.share_business)
                else jsonb_build_object('name', false, 'mobile', false, 'birthday', false, 'business', false) end;

  -- a change made inside the transaction that decided a consent request (link answered / paper recorded / declined / withdrawn) is authorised by that row;
  -- logins can only READ the requests table, so only the consent functions can create such a row
  select r.* into req from public.member_consent_requests r
   where r.society_id = new.society_id and r.member_id = new.id and r.decided_txid = txid_current() and not r.applied and r.status in ('agreed', 'declined', 'revoked')
   order by r.decided_at desc limit 1;
  authorised := req.id is not null;

  -- the server key and the SQL Editor (restore, imports) are not limited and write no log row
  if auth.uid() is null and not authorised then return new; end if;

  foreach k in array array['name', 'mobile', 'birthday', 'business'] loop
    if (new_s ->> k)::boolean and not (old_s ->> k)::boolean then turned_on := true; end if;
    if not (new_s ->> k)::boolean and (old_s ->> k)::boolean then turned_off := true; end if;
  end loop;
  any_on := (new_s ->> 'name')::boolean or (new_s ->> 'mobile')::boolean or (new_s ->> 'birthday')::boolean or (new_s ->> 'business')::boolean;
  basis_changed := tg_op = 'UPDATE' and new.sharing_basis is distinct from old.sharing_basis;

  home := (select public.my_home_flat());
  own_flat := home is not null and new.flat_id = home;

  act := case when turned_on then 'switched_on' when turned_off then 'switched_off' when basis_changed then 'basis_changed' else null end;
  -- an agreement given again with nothing different is still recorded
  if act is null and authorised and req.status = 'agreed' and any_on then act := 'switched_on'; end if;

  if tg_op = 'INSERT' and not turned_on then
    new.sharing_set_by := null; new.sharing_set_at := null;
    if not own_flat then new.sharing_basis := null; end if;
    return new;
  end if;
  if act is null then
    -- nothing about sharing changed: the audit columns are the database's
    new.sharing_set_by := old.sharing_set_by; new.sharing_set_at := old.sharing_set_at;
    return new;
  end if;

  minor := public.consent_is_minor(new.dob, new.age);
  sensitive := (new_s ->> 'mobile')::boolean or (new_s ->> 'birthday')::boolean or (new_s ->> 'business')::boolean;

  if not authorised and not own_flat then
    if turned_on then
      raise exception 'Only a login of this flat can switch sharing on for a person. The committee can switch it off but not on.';
    end if;
    if not (select public.is_committee()) then raise exception 'You cannot change sharing for this person.'; end if;
    -- a committee login may only switch things off; who agreed stays as it was
    new.sharing_basis := old.sharing_basis;
    if not turned_off then new.sharing_set_by := old.sharing_set_by; new.sharing_set_at := old.sharing_set_at; return new; end if;
    act := 'switched_off';
  elsif turned_on or (basis_changed and any_on) or (authorised and req.status = 'agreed' and any_on) then
    -- switching on (or changing who agreed while something is shown): the basis must be right
    if new.sharing_basis is null then
      raise exception 'Say who agreed before switching sharing on.';
    end if;
    if sensitive and minor is true then
      raise exception 'This person is under 18: only the name can be shown, never mobile, birthday or business details.';
    end if;
    if sensitive and minor is null and not coalesce(new.is_head, false) then
      raise exception 'Add this person''s date of birth or age first: mobile, birthday and business details can be shown only for a person whose age is known.';
    end if;
    if new.sharing_basis = 'self' then
      if not coalesce(new.is_head, false) then
        raise exception '"The person themselves" can be used only for the head of family. Another adult agrees through the consent link or a signed paper form.';
      end if;
      if minor is true then raise exception 'This person is under 18: a parent or guardian decides.'; end if;
      if authorised or not own_flat then raise exception 'The head of family switches their own details on from the flat''s own login.'; end if;
    elsif new.sharing_basis = 'guardian' then
      if minor is not true then
        raise exception 'A parent / guardian can decide only for a person known to be under 18. An adult agrees through the consent link or a signed paper form.';
      end if;
      if authorised or not own_flat then raise exception 'A parent / guardian decides from the flat''s own login.'; end if;
    elsif new.sharing_basis in ('adult_agreed', 'adult_paper') then
      if minor is true then raise exception 'This person is under 18: a parent or guardian decides, so choose "parent / guardian".'; end if;
      if not authorised or req.status <> 'agreed'
         or req.kind is distinct from (case when new.sharing_basis = 'adult_agreed' then 'link' else 'paper' end) then
        raise exception 'Another adult''s details can be shown only when that adult agrees: send the consent link, or ask the committee to record a signed paper form.';
      end if;
      if exists (select 1 from jsonb_each_text(new_s) e
                  where e.value::boolean and not (coalesce(req.items_agreed, '[]'::jsonb) ? e.key)) then
        raise exception 'Something is switched on that the adult did not agree to.';
      end if;
    else
      raise exception 'Unknown basis.';
    end if;
  end if;

  if authorised then
    if req.kind = 'link' then
      label := 'consent link'; role_ := 'adult'; via_ := case when req.status = 'revoked' then 'consent_withdraw' else 'consent_link' end;
      device_ := req.submit_device;
      note_ := concat_ws('. ',
        case req.status when 'declined' then 'The adult said no on the link page' when 'revoked' then 'The adult stopped sharing with the withdraw link' end,
        case when req.same_device then 'Opened in the same browser that made the link' end,
        case when req.answered_login is not null then 'Sent from a browser logged in as ' || req.answered_login end);
    else
      select u.email into label from auth.users u where u.id = auth.uid();
      select m.role into role_ from public.society_memberships m where m.user_id = auth.uid() and m.society_id = new.society_id;
      via_ := 'paper';
      note_ := 'Signed paper form ' || req.paper_ref || ' dated ' || to_char(req.paper_date, 'DD Mon YYYY');
    end if;
  else
    select u.email into label from auth.users u where u.id = auth.uid();
    select m.role into role_ from public.society_memberships m where m.user_id = auth.uid() and m.society_id = new.society_id;
  end if;

  new.sharing_set_by := label; new.sharing_set_at := now();
  insert into public.member_sharing_log (society_id, member_id, flat_id, member_name, changed_by, changed_by_label, changed_by_role, action, basis, before_state, after_state,
                                         via, request_id, device, note)
  values (new.society_id, new.id, new.flat_id, new.name, auth.uid(), label, role_, act, new.sharing_basis, old_s, new_s, via_, req.id, device_, note_);

  if authorised then update public.member_consent_requests r set applied = true where r.id = req.id; end if;

  -- switching someone off cancels their waiting links; switching everything off also ends their earlier agreement (so its withdraw secret stops working)
  if turned_off then
    update public.member_consent_requests r set status = 'superseded'
     where r.society_id = new.society_id and r.member_id = new.id and r.status = 'pending' and r.id is distinct from req.id;
  end if;
  if not any_on then
    update public.member_consent_requests r set status = 'revoked', withdrawn_at = now()
     where r.society_id = new.society_id and r.member_id = new.id and r.status = 'agreed' and r.id is distinct from req.id;
  end if;
  return new;
end $$;
revoke all on function public.members_sharing_guard() from public, anon;
drop trigger if exists members_sharing_guard on public.members;
create trigger members_sharing_guard before insert or update on public.members for each row execute function public.members_sharing_guard();

-- 6. The flat's own login makes a link ----------------------------------------------------------------------------------------------------------
create or replace function public.create_consent_request(p_member uuid, p_items text[], p_language text default 'en', p_device_hash text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  soc uuid := (select public.active_society()); home text := (select public.my_home_flat());
  m public.members; secret text; rid uuid; label text; items text[]; exp timestamptz;
begin
  if auth.uid() is null or soc is null or home is null then raise exception 'Only a login of a flat can ask a family member to agree.'; end if;
  if p_language is null or p_language not in ('en', 'gu', 'hi') then raise exception 'Unknown language.'; end if;
  if not public.consent_items_ok(p_items) then raise exception 'Choose what to ask: the name, and optionally mobile, birthday and business details (these need the name).'; end if;
  select * into m from public.members x where x.id = p_member and x.society_id = soc;
  if not found or m.flat_id is distinct from home then raise exception 'This person is not in your flat.'; end if;
  if coalesce(m.is_head, false) then raise exception 'The head of family switches their own details on directly; no link is needed.'; end if;
  case public.consent_is_minor(m.dob, m.age)
    when true then raise exception 'This person is under 18: a parent or guardian decides (name only), so no link can be made.';
    when false then null;
    else raise exception 'Add this person''s date of birth or age first, so the society knows they are an adult.';
  end case;
  if 'mobile' = any (p_items) and nullif(trim(coalesce(m.mobile, '')), '') is null then raise exception 'There is no mobile number on file for this person.'; end if;
  if 'birthday' = any (p_items) and m.dob is null then raise exception 'There is no date of birth on file for this person.'; end if;
  if 'business' = any (p_items) and coalesce(m.occupation, m.business_name, m.office_address, m.office_phone) is null then
    raise exception 'There are no business details on file for this person.';
  end if;

  -- an older waiting link for the same person stops working
  update public.member_consent_requests r set status = 'superseded'
   where r.society_id = soc and r.member_id = m.id and r.status = 'pending';

  select u.email into label from auth.users u where u.id = auth.uid();
  secret := public.consent_new_secret();
  select array_agg(i order by array_position(array['name', 'mobile', 'birthday', 'business'], i)) into items from unnest(p_items) i;
  insert into public.member_consent_requests (society_id, member_id, flat_id, member_name, kind, items_asked, token_hash, language, created_by, created_by_label, create_device_hash)
  values (soc, m.id, m.flat_id, m.name, 'link', to_jsonb(items), public.consent_hash(secret), p_language, auth.uid(), label, nullif(left(p_device_hash, 128), ''))
  returning id, expires_at into rid, exp;
  return jsonb_build_object('ok', true, 'request_id', rid, 'secret', secret, 'expires_at', exp);
end $$;
revoke all on function public.create_consent_request(uuid, text[], text, text) from public, anon;
grant execute on function public.create_consent_request(uuid, text[], text, text) to authenticated;

-- 7. The adult opens the link (no login) ---------------------------------------------------------------------------------------------------------
create or replace function public.consent_request_view(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  r public.member_consent_requests; m public.members; sp record; n record; asker text; prev jsonb := '{}'::jsonb; k text;
begin
  select * into r from public.member_consent_requests x where length(coalesce(p_secret, '')) >= 40 and x.token_hash = public.consent_hash(p_secret);
  if not found or r.kind <> 'link' or r.status <> 'pending' or r.expires_at <= now() then return jsonb_build_object('ok', false); end if;   -- one answer for unknown / used / expired
  select * into m from public.members x where x.id = r.member_id and x.society_id = r.society_id and x.flat_id = r.flat_id;
  if not found or public.consent_is_minor(m.dob, m.age) is distinct from false then return jsonb_build_object('ok', false); end if;
  select p.name, p.full_name, p.privacy_contact into sp from public.society_profile p where p.society_id = r.society_id and p.id = 1;
  select h.name into asker from public.members h where h.society_id = r.society_id and h.flat_id = r.flat_id and coalesce(h.is_head, false) order by h.id limit 1;
  select * into n from public.consent_notice();
  for k in select jsonb_array_elements_text(r.items_asked) loop
    prev := prev || jsonb_build_object(k, case k
      when 'name'     then to_jsonb(m.name)
      when 'mobile'   then to_jsonb(public.consent_mask_phone(m.mobile))
      when 'birthday' then to_jsonb(trim(to_char(m.dob, 'FMDD FMMonth')))
      when 'business' then jsonb_build_object('occupation', m.occupation, 'business_name', m.business_name, 'business_category', m.business_category,
                                              'office_address', m.office_address, 'office_phone', public.consent_mask_phone(m.office_phone))
      end);
  end loop;
  return jsonb_build_object('ok', true, 'society', coalesce(sp.full_name, sp.name), 'flat_id', r.flat_id, 'asked_by', asker, 'person', m.name,
                            'items', r.items_asked, 'preview', prev, 'language', r.language, 'expires_at', r.expires_at,
                            'contact', sp.privacy_contact, 'notice_key', n.doc_key, 'notice_version', n.version);
end $$;
revoke all on function public.consent_request_view(text) from public;
grant execute on function public.consent_request_view(text) to anon, authenticated;

-- 8. The adult answers: yes to the ticked items (never more than asked), or no ------------------------------------------------------------------
create or replace function public.consent_request_answer(p_secret text, p_items text[], p_confirmed boolean, p_device text default null,
                                                         p_device_hash text default null, p_language text default 'en')
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r public.member_consent_requests; m public.members; n record; agree boolean; wsecret text; label text; items text[];
begin
  if p_language is null or p_language not in ('en', 'gu', 'hi') then p_language := 'en'; end if;
  items := coalesce(p_items, array[]::text[]);
  select * into r from public.member_consent_requests x
   where length(coalesce(p_secret, '')) >= 40 and x.token_hash = public.consent_hash(p_secret) for update;          -- the lock makes the link single use
  if not found or r.kind <> 'link' or r.status <> 'pending' or r.expires_at <= now() then return jsonb_build_object('ok', false); end if;
  select * into m from public.members x where x.id = r.member_id and x.society_id = r.society_id and x.flat_id = r.flat_id for update;
  if not found or public.consent_is_minor(m.dob, m.age) is distinct from false then return jsonb_build_object('ok', false); end if;

  agree := cardinality(items) > 0;
  if agree then
    if p_confirmed is distinct from true then raise exception 'Please tick the box to confirm that you are %, answering for yourself.', m.name; end if;
    if not public.consent_items_ok(items) then raise exception 'Choose the items you agree to (mobile, birthday and business details need the name).'; end if;
    if not (to_jsonb(items) <@ r.items_asked) then raise exception 'You can agree only to the items that were asked.'; end if;
  end if;
  if auth.uid() is not null then select u.email into label from auth.users u where u.id = auth.uid(); end if;
  select * into n from public.consent_notice();

  update public.member_consent_requests set
      status = case when agree then 'agreed' else 'declined' end,
      items_agreed = case when agree then to_jsonb(items) else '[]'::jsonb end,
      decided_at = clock_timestamp(), decided_txid = txid_current(), language = p_language,
      notice_key = n.doc_key, notice_version = n.version, notice_hash = n.sha256,
      submit_device = nullif(left(coalesce(p_device, ''), 80), ''), submit_device_hash = nullif(left(coalesce(p_device_hash, ''), 128), ''),
      same_device = (create_device_hash is not null and create_device_hash = nullif(left(coalesce(p_device_hash, ''), 128), '')),
      answered_login = label,
      withdraw_hash = null
   where id = r.id returning * into r;

  if agree then
    wsecret := public.consent_new_secret();
    update public.member_consent_requests set withdraw_hash = public.consent_hash(wsecret) where id = r.id;
    -- the member row: exactly the ticked items; the guard checks the rules and writes the log
    update public.members set share_name = 'name' = any (items), share_mobile = 'mobile' = any (items), share_birthday = 'birthday' = any (items),
           share_business = 'business' = any (items), sharing_basis = 'adult_agreed'
     where id = m.id and society_id = m.society_id;
    -- an earlier agreement is replaced by this one (its withdraw secret stops working; this one works)
    update public.member_consent_requests set status = 'superseded' where society_id = r.society_id and member_id = r.member_id and status = 'agreed' and id <> r.id;
  else
    -- "no" keeps everything private
    update public.members set share_name = false, share_mobile = false, share_birthday = false, share_business = false
     where id = m.id and society_id = m.society_id and (share_name or share_mobile or share_birthday or share_business);
  end if;
  return jsonb_build_object('ok', true, 'state', case when agree then 'agreed' else 'declined' end, 'decided_at', r.decided_at,
                            'items', r.items_agreed, 'withdraw_secret', wsecret);
end $$;
revoke all on function public.consent_request_answer(text, text[], boolean, text, text, text) from public;
grant execute on function public.consent_request_answer(text, text[], boolean, text, text, text) to anon, authenticated;

-- 9. The adult stops sharing (one way: off only) -----------------------------------------------------------------------------------------------
create or replace function public.consent_withdraw_view(p_withdraw_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r public.member_consent_requests; sp record;
begin
  select * into r from public.member_consent_requests x where length(coalesce(p_withdraw_secret, '')) >= 40 and x.withdraw_hash = public.consent_hash(p_withdraw_secret);
  if not found then return jsonb_build_object('ok', false); end if;
  select p.name, p.full_name, p.privacy_contact into sp from public.society_profile p where p.society_id = r.society_id and p.id = 1;
  return jsonb_build_object('ok', true, 'society', coalesce(sp.full_name, sp.name), 'person', r.member_name, 'state', r.status,
                            'items', r.items_agreed, 'decided_at', r.decided_at, 'withdrawn_at', r.withdrawn_at, 'language', r.language, 'contact', sp.privacy_contact);
end $$;
revoke all on function public.consent_withdraw_view(text) from public;
grant execute on function public.consent_withdraw_view(text) to anon, authenticated;

create or replace function public.consent_withdraw(p_withdraw_secret text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.member_consent_requests; label text;
begin
  select * into r from public.member_consent_requests x where length(coalesce(p_withdraw_secret, '')) >= 40 and x.withdraw_hash = public.consent_hash(p_withdraw_secret) for update;
  if not found then return jsonb_build_object('ok', false); end if;
  if r.status <> 'agreed' then return jsonb_build_object('ok', true, 'already', true); end if;       -- already stopped (by the adult, the head or the committee)
  if auth.uid() is not null then select u.email into label from auth.users u where u.id = auth.uid(); end if;
  update public.member_consent_requests set status = 'revoked', withdrawn_at = now(), decided_at = clock_timestamp(), decided_txid = txid_current(), applied = false, answered_login = label where id = r.id;   -- applied = false: this decision may authorise one change again
  update public.members set share_name = false, share_mobile = false, share_birthday = false, share_business = false
   where id = r.member_id and society_id = r.society_id and (share_name or share_mobile or share_birthday or share_business);
  return jsonb_build_object('ok', true, 'already', false, 'withdrawn_at', now());
end $$;
revoke all on function public.consent_withdraw(text) from public;
grant execute on function public.consent_withdraw(text) to anon, authenticated;

-- 10. The committee records a signed paper form -------------------------------------------------------------------------------------------------
create or replace function public.record_paper_consent(p_member uuid, p_items text[], p_form_ref text, p_form_date date, p_language text default 'en')
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  soc uuid := (select public.active_society()); m public.members; n record; label text; rid uuid; items text[]; allowed boolean;
begin
  if auth.uid() is null or soc is null or not (select public.is_committee()) then raise exception 'Only the committee can record a signed paper form.'; end if;
  allowed := (select public.is_main_admin())
          or exists (select 1 from public.flats f where f.society_id = soc and f.id = (select public.my_flat()) and f.is_committee
                      and lower(trim(coalesce(f.committee_role, ''))) in ('chairman', 'secretary'));
  if not allowed then raise exception 'Only the Chairman, the Secretary or the society owner can record a signed paper form.'; end if;
  if p_language is null or p_language not in ('en', 'gu', 'hi') then raise exception 'Unknown language.'; end if;
  if not public.consent_items_ok(p_items) then raise exception 'Choose the items that are ticked on the form (mobile, birthday and business details need the name).'; end if;
  if nullif(trim(coalesce(p_form_ref, '')), '') is null then raise exception 'Enter the form reference written on the paper.'; end if;
  if p_form_date is null or p_form_date > current_date or p_form_date < current_date - 365 then raise exception 'Enter the date the form was signed (not in the future, not more than a year ago).'; end if;
  select * into m from public.members x where x.id = p_member and x.society_id = soc for update;
  if not found then raise exception 'Person not found.'; end if;
  if coalesce(m.is_head, false) then raise exception 'The head of family switches their own details on from the flat''s login.'; end if;
  case public.consent_is_minor(m.dob, m.age)
    when true then raise exception 'This person is under 18: a parent or guardian decides (name only).';
    when false then null;
    else raise exception 'Add this person''s date of birth or age first, so the society knows they are an adult.';
  end case;
  if 'mobile' = any (p_items) and nullif(trim(coalesce(m.mobile, '')), '') is null then raise exception 'There is no mobile number on file for this person.'; end if;
  if 'birthday' = any (p_items) and m.dob is null then raise exception 'There is no date of birth on file for this person.'; end if;
  if 'business' = any (p_items) and coalesce(m.occupation, m.business_name, m.office_address, m.office_phone) is null then
    raise exception 'There are no business details on file for this person.';
  end if;
  select u.email into label from auth.users u where u.id = auth.uid();
  select * into n from public.consent_notice();
  select array_agg(i order by array_position(array['name', 'mobile', 'birthday', 'business'], i)) into items from unnest(p_items) i;

  update public.member_consent_requests r set status = 'superseded' where r.society_id = soc and r.member_id = m.id and r.status in ('pending', 'agreed');
  insert into public.member_consent_requests (society_id, member_id, flat_id, member_name, kind, items_asked, items_agreed, status, language, notice_key, notice_version, notice_hash,
                                              created_by, created_by_label, decided_at, decided_txid, paper_ref, paper_date, recorded_by, recorded_by_label)
  values (soc, m.id, m.flat_id, m.name, 'paper', to_jsonb(items), to_jsonb(items), 'agreed', p_language, n.doc_key, n.version, n.sha256,
          auth.uid(), label, clock_timestamp(), txid_current(), trim(p_form_ref), p_form_date, auth.uid(), label)
  returning id into rid;
  update public.members set share_name = 'name' = any (items), share_mobile = 'mobile' = any (items), share_birthday = 'birthday' = any (items),
         share_business = 'business' = any (items), sharing_basis = 'adult_paper'
   where id = m.id and society_id = soc;
  return jsonb_build_object('ok', true, 'request_id', rid);
end $$;
revoke all on function public.record_paper_consent(uuid, text[], text, date, text) from public, anon;
grant execute on function public.record_paper_consent(uuid, text[], text, date, text) to authenticated;

-- 11. One-off reset of what the old rules allowed (every change is written to the log, via 'migration'; a second run finds nothing) -------------
do $$
declare
  r record; old_s jsonb; new_s jsonb; minor boolean; why text; n int := 0;
begin
  for r in select m.* from public.members m
            where (m.sharing_basis = 'adult_agreed' and (m.share_name or m.share_mobile or m.share_birthday or m.share_business))
               or ((m.share_mobile or m.share_birthday or m.share_business)
                   and (public.consent_is_minor(m.dob, m.age) is true
                        or (public.consent_is_minor(m.dob, m.age) is null and not coalesce(m.is_head, false))))
               or (m.share_business and not m.share_name)
  loop
    old_s := jsonb_build_object('name', r.share_name, 'mobile', r.share_mobile, 'birthday', r.share_birthday, 'business', r.share_business);
    minor := public.consent_is_minor(r.dob, r.age);
    if r.sharing_basis = 'adult_agreed' then
      why := 'An adult''s details were switched on by the head of family; the adult must agree themselves (consent link or paper form). Everything is private again.';
      update public.members set share_name = false, share_mobile = false, share_birthday = false, share_business = false, sharing_basis = null where id = r.id;
    else
      why := case when minor is true then 'Under 18: mobile, birthday and business details are never shown.'
                  when minor is null then 'Age unknown: mobile, birthday and business details are not shown until the age is on file.'
                  else 'Business details need the name to be shown.' end;
      update public.members set share_mobile = false, share_birthday = false, share_business = false where id = r.id;
    end if;
    select jsonb_build_object('name', m.share_name, 'mobile', m.share_mobile, 'birthday', m.share_birthday, 'business', m.share_business) into new_s from public.members m where m.id = r.id;
    insert into public.member_sharing_log (society_id, member_id, flat_id, member_name, changed_by, changed_by_label, changed_by_role, action, basis, before_state, after_state, via, note)
    values (r.society_id, r.id, r.flat_id, r.name, null, 'LG_06 migration', null, 'switched_off', r.sharing_basis, old_s, new_s, 'migration', why);
    n := n + 1;
  end loop;
  raise notice 'LG_06: % people were reset to private.', n;
end $$;

-- 12. The table rules, now that no row breaks them ---------------------------------------------------------------------------------------------
alter table public.members add constraint members_sharing_basis_values check (sharing_basis is null or sharing_basis in ('self', 'adult_agreed', 'adult_paper', 'guardian'));
alter table public.members add constraint members_sharing_needs_name check (not (share_mobile or share_birthday or share_business) or share_name);

-- 13. Check ---------------------------------------------------------------------------------------------------------------------------------
select 'requests table: RLS on, anon cannot read, logins cannot write (expect true / false / false)' as what,
  concat_ws(' / ', (select relrowsecurity::text from pg_class where oid = 'public.member_consent_requests'::regclass),
    has_table_privilege('anon', 'public.member_consent_requests', 'select')::text,
    (has_table_privilege('authenticated', 'public.member_consent_requests', 'insert') or has_table_privilege('authenticated', 'public.member_consent_requests', 'update')
     or has_table_privilege('authenticated', 'public.member_consent_requests', 'delete'))::text) as value
union all select 'logins cannot read the secret columns (expect false / false)',
  has_column_privilege('authenticated', 'public.member_consent_requests', 'token_hash', 'select')::text || ' / ' || has_column_privilege('authenticated', 'public.member_consent_requests', 'withdraw_hash', 'select')::text
union all select 'public functions: anon can run (expect 4 true then create / paper closed to anon: false / false)',
  concat_ws(' / ', has_function_privilege('anon', 'public.consent_request_view(text)', 'execute')::text,
    has_function_privilege('anon', 'public.consent_request_answer(text,text[],boolean,text,text,text)', 'execute')::text,
    has_function_privilege('anon', 'public.consent_withdraw_view(text)', 'execute')::text,
    has_function_privilege('anon', 'public.consent_withdraw(text)', 'execute')::text,
    has_function_privilege('anon', 'public.create_consent_request(uuid,text[],text,text)', 'execute')::text,
    has_function_privilege('anon', 'public.record_paper_consent(uuid,text[],text,date,text)', 'execute')::text)
union all select 'guard replaced (expect yes) and original saved (expect 1)',
  case when pg_get_functiondef('public.members_sharing_guard()'::regprocedure) ~ 'member_consent_requests' then 'yes' else 'NO' end || ' / ' || (select count(*)::text from public.zz_lg06_function_backup)
union all select 'rules on members: trigger + 3 constraints (expect 4)',
  ((select count(*) from pg_trigger where tgname = 'members_sharing_guard' and not tgisinternal)
   + (select count(*) from pg_constraint where conname in ('members_sharing_basis_values', 'members_sharing_needs_name', 'members_sharing_needs_basis')))::text
union all select 'people sharing on an old "adult agreed" tick (expect 0)', (select count(*)::text from public.members where sharing_basis = 'adult_agreed' and (share_name or share_mobile or share_birthday or share_business))
union all select 'under 18 / unknown-age (not head) with mobile, birthday or business on (expect 0)',
  (select count(*)::text from public.members m where (m.share_mobile or m.share_birthday or m.share_business)
     and (public.consent_is_minor(m.dob, m.age) is true or (public.consent_is_minor(m.dob, m.age) is null and not coalesce(m.is_head, false))))
union all select 'people reset to private by this script, in the log (via migration)', (select count(*)::text from public.member_sharing_log where via = 'migration')
union all select 'privacy contact set for (societies)', (select count(*) filter (where nullif(trim(privacy_contact), '') is not null)::text || ' of ' || count(*)::text from public.society_profile)
union all select 'latest published Privacy Notice the consent is recorded against', coalesce((select 'version ' || version::text from public.consent_notice()), 'NONE (run LG_02 first)');

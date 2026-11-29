-- LG_03 (29 Nov 2026) - family privacy per person: the directory shows only what each person has agreed to (PR 2 of the terms / privacy / consent series).
-- Run by hand in the Supabase SQL Editor, AFTER MT_01 - MT_21 and LG_01. Take a fresh backup (ADMIN -> BACKUP & RESTORE) first.
-- Try it on the TEST project ("aanganone") first. Safe to run again. Undo: LG_03_UNDO.sql. Then LG_03_TEST.sql on the test project only (rolled back).
-- Run it AFTER the matching app update is live: the moment it runs, every flat is private (see "Decision B1" below).
--
-- What changes
--   members (family): four switches per person, all OFF by default:  share_name (name + relation), share_mobile, share_birthday (day and month, never the year),
--                     share_business (profession and office details in the Business tab, shown with the person's name).
--                     Mobile and birthday can only be on when share_name is on (switching the name off switches them off too).
--                     sharing_basis = who agreed:  'self' (the head of family, for their own details),  'adult_agreed' (another adult who has agreed; the head records it),
--                     'guardian' (a parent or lawful guardian decides, for a child under 18 or a person with a lawful guardian).
--                     sharing_set_by / sharing_set_at = the login and the time of the last change (set by the database, never by the app).
--   member_sharing_log: one row for every switch turned on or off and every change of who agreed: who, for whom, what, why (basis), before / after, when. Append only; kept OUT of the
--                     society backup / restore on purpose (evidence, like legal_acceptances); the society's committee and the flat itself can read it.
--   Rules in the database (a trigger on members), not only on the screen:
--     * switching ON is allowed only for a login of that same flat (owner login, or the tenant login of a rented flat). The committee can NOT switch a person on;
--     * switching OFF is allowed for that flat's login and for any committee login (to hide or withdraw; hiding never needs consent);
--     * switching on needs sharing_basis; 'self' only on the head of family; a person known to be under 18 (date of birth or age) needs 'guardian';
--     * the server key / SQL Editor (restore, imports) is not limited and writes no log row.
--   society_profile.sharing_mode (the society owner chooses it in ADMIN -> FLAT SETUP -> FAMILY SHARING; public.society_sharing_mode() reads it):
--     'per_person' (the default) = the switches above decide what the directory shows (Decision B1: the old one-tick-per-flat consent is no longer read, so a society
--                                  on this mode has every flat private from the moment this script runs; heads set each person's switches again);
--     'per_flat'                 = exactly as before this script: one tick per flat (flats.directory_consent, with its date and who ticked) covers the family. The head's
--                                  tick now carries a declaration in the app, and every tick on / off is written to member_sharing_log (action flat_tick_on / flat_tick_off).
--                                  This is the weaker legal position (consent for an adult should be that adult's own); it is the society's own choice.
--   member_directory and business_directory: rebuilt from the latest text in the repo (MT_10), same columns in the same order, so no screen changes. In 'per_person':
--     a person appears only with share_name; mobile only with share_mobile; birthday only with share_birthday; a business entry only with share_business (or to the
--     person's own flat); `consent` means "somebody in this flat shares their name". In 'per_flat' they behave exactly as the MT_10 text did.
--     The old flag flats.directory_consent and its date stay in the table in both modes (history).
-- Rules (CLAUDE.md): RLS + the society wall + `revoke all ... from anon` + grants in the same script; the new table is NOT in BACKUP_TABLES on purpose.

do $$
begin
  if to_regprocedure('public.active_society()') is null or to_regprocedure('public.is_committee()') is null or to_regprocedure('public.my_home_flat()') is null then
    raise exception 'Run the multi-tenant scripts first (MT_01 - MT_21): active_society(), is_committee() or my_home_flat() is missing. Nothing was changed.';
  end if;
  if to_regclass('public.legal_acceptances') is null then
    raise exception 'Run LG_01_LEGAL_TABLES.sql first. Nothing was changed.';
  end if;
  if to_regclass('public.society_profile') is null then
    raise exception 'society_profile is missing (run MT_19 / FLAT_SETUP_TABLES.sql first). Nothing was changed.';
  end if;
  if to_regclass('public.member_directory') is null or to_regclass('public.business_directory') is null then
    raise exception 'The directory views are missing (run the older scripts first). Nothing was changed.';
  end if;
end $$;

-- 1. One-off copy of the two views as they are now (for the undo) -------------------------------------------------------------------------
create table if not exists public.zz_lg03_view_backup (
  view_name text primary key,
  def       text not null,
  options   text not null default '',
  saved_at  timestamptz not null default now()
);
alter table public.zz_lg03_view_backup enable row level security;      -- no policy: only the SQL Editor / server key can read it
revoke all on public.zz_lg03_view_backup from anon, authenticated;
grant select, insert, update, delete on public.zz_lg03_view_backup to service_role;

do $$
declare v text; d text;
begin
  foreach v in array array['member_directory', 'business_directory'] loop
    d := pg_get_viewdef(('public.' || v)::regclass, true);
    if d !~ 'share_name|share_business' then            -- only the ORIGINAL text is saved (a re-run never overwrites it)
      insert into public.zz_lg03_view_backup (view_name, def, options)
      values (v, d, coalesce((select array_to_string(c.reloptions, ',') from pg_class c where c.oid = ('public.' || v)::regclass), ''))
      on conflict (view_name) do update set def = excluded.def, options = excluded.options, saved_at = now();
    end if;
  end loop;
end $$;

-- 2. The new columns (everything private by default) ---------------------------------------------------------------------------------------
alter table public.members add column if not exists share_name     boolean not null default false;
alter table public.members add column if not exists share_mobile   boolean not null default false;
alter table public.members add column if not exists share_birthday boolean not null default false;
alter table public.members add column if not exists share_business boolean not null default false;
alter table public.members add column if not exists sharing_basis   text;
alter table public.members add column if not exists sharing_set_by  text;
alter table public.members add column if not exists sharing_set_at  timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'members_sharing_basis_values') then
    alter table public.members add constraint members_sharing_basis_values check (sharing_basis is null or sharing_basis in ('self', 'adult_agreed', 'guardian'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'members_sharing_needs_name') then
    alter table public.members add constraint members_sharing_needs_name check (not (share_mobile or share_birthday) or share_name);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'members_sharing_needs_basis') then
    alter table public.members add constraint members_sharing_needs_basis check (not (share_name or share_mobile or share_birthday or share_business) or sharing_basis is not null);
  end if;
end $$;

alter table public.society_profile add column if not exists sharing_mode text not null default 'per_person';
do $$
begin
  if exists (select 1 from pg_constraint where conname = 'society_profile_sharing_mode_check' and conrelid = 'public.society_profile'::regclass) then
    alter table public.society_profile drop constraint society_profile_sharing_mode_check;
  end if;
  alter table public.society_profile add constraint society_profile_sharing_mode_check check (sharing_mode in ('per_person', 'per_flat'));
end $$;

-- the society's mode as the login's own society sees it (default: per person)
create or replace function public.society_sharing_mode() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select p.sharing_mode from public.society_profile p where p.society_id = (select public.active_society()) and p.id = 1), 'per_person')
$$;
revoke all on function public.society_sharing_mode() from public, anon;
grant execute on function public.society_sharing_mode() to authenticated, service_role;

-- 3. The record of every change (append only; not in the society backup) -------------------------------------------------------------------
create table if not exists public.member_sharing_log (
  id               uuid        primary key default gen_random_uuid(),
  society_id       uuid        not null default public.active_society() references public.societies(id),
  member_id        uuid,                                  -- null for a flat's own tick; no foreign key on purpose: the record outlives a removed family member
  flat_id          text        not null,
  member_name      text,                                  -- the person's name when the change was made
  changed_by       uuid        default auth.uid(),        -- no foreign key on purpose: the record outlives a deleted login
  changed_by_label text,                                  -- the login's email at that time
  changed_by_role  text,
  action           text        not null check (action in ('switched_on', 'switched_off', 'basis_changed', 'flat_tick_on', 'flat_tick_off')),
  basis            text,
  before_state     jsonb       not null,
  after_state      jsonb       not null,
  at               timestamptz not null default now()
);
alter table public.member_sharing_log alter column member_id drop not null;
alter table public.member_sharing_log drop constraint if exists member_sharing_log_action_check;
alter table public.member_sharing_log add constraint member_sharing_log_action_check check (action in ('switched_on', 'switched_off', 'basis_changed', 'flat_tick_on', 'flat_tick_off'));
create index if not exists member_sharing_log_member_idx on public.member_sharing_log (society_id, member_id, at);
create index if not exists member_sharing_log_flat_idx   on public.member_sharing_log (society_id, flat_id, at);

create or replace function public.member_sharing_log_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' then raise exception 'A sharing record is never changed.'; end if;
  if current_user not in ('postgres', 'service_role', 'supabase_admin') then raise exception 'A sharing record cannot be deleted from the app.'; end if;
  return old;
end $$;
drop trigger if exists member_sharing_log_guard on public.member_sharing_log;
create trigger member_sharing_log_guard before update or delete on public.member_sharing_log for each row execute function public.member_sharing_log_guard();

alter table public.member_sharing_log enable row level security;
drop policy if exists society_wall on public.member_sharing_log;
create policy society_wall on public.member_sharing_log as restrictive for all to authenticated
  using (society_id = (select public.active_society())) with check (society_id = (select public.active_society()));
drop policy if exists member_sharing_log_read on public.member_sharing_log;
create policy member_sharing_log_read on public.member_sharing_log for select to authenticated
  using ((select public.is_committee()) or flat_id = (select public.my_home_flat()));

revoke all on public.member_sharing_log from anon;
revoke all on public.member_sharing_log from authenticated;
grant select on public.member_sharing_log to authenticated;                    -- read only: rows are written by the trigger below
grant select, insert, update, delete on public.member_sharing_log to service_role;

-- 4. The rules (trigger on members) --------------------------------------------------------------------------------------------------------
create or replace function public.members_sharing_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  old_s jsonb; new_s jsonb; k text;
  turned_on boolean := false; turned_off boolean := false; basis_changed boolean; any_on boolean; act text;
  home text; minor boolean; label text; role_ text; own_flat boolean;
begin
  -- the name is the key: no name, no mobile and no birthday
  if not coalesce(new.share_name, false) then new.share_mobile := false; new.share_birthday := false; end if;

  new_s := jsonb_build_object('name', coalesce(new.share_name, false), 'mobile', coalesce(new.share_mobile, false),
                              'birthday', coalesce(new.share_birthday, false), 'business', coalesce(new.share_business, false));
  old_s := case when tg_op = 'UPDATE'
                then jsonb_build_object('name', old.share_name, 'mobile', old.share_mobile, 'birthday', old.share_birthday, 'business', old.share_business)
                else jsonb_build_object('name', false, 'mobile', false, 'birthday', false, 'business', false) end;

  -- the server key and the SQL Editor (restore, imports) are not limited and write no log row
  if auth.uid() is null then return new; end if;

  foreach k in array array['name', 'mobile', 'birthday', 'business'] loop
    if (new_s ->> k)::boolean and not (old_s ->> k)::boolean then turned_on := true; end if;
    if not (new_s ->> k)::boolean and (old_s ->> k)::boolean then turned_off := true; end if;
  end loop;
  any_on := (new_s ->> 'name')::boolean or (new_s ->> 'mobile')::boolean or (new_s ->> 'birthday')::boolean or (new_s ->> 'business')::boolean;
  basis_changed := tg_op = 'UPDATE' and new.sharing_basis is distinct from old.sharing_basis;

  home := (select public.my_home_flat());
  own_flat := home is not null and new.flat_id = home;

  act := case when turned_on then 'switched_on' when turned_off then 'switched_off' when basis_changed then 'basis_changed' else null end;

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

  if not own_flat then
    if turned_on then
      raise exception 'Only a login of this flat can switch sharing on for a person. The committee can switch it off but not on.';
    end if;
    if not (select public.is_committee()) then raise exception 'You cannot change sharing for this person.'; end if;
    -- a committee login may only switch things off; who agreed stays as it was
    new.sharing_basis := old.sharing_basis;
    if not turned_off then new.sharing_set_by := old.sharing_set_by; new.sharing_set_at := old.sharing_set_at; return new; end if;
    act := 'switched_off';
  elsif turned_on or (basis_changed and any_on) then
    -- the flat itself switches on, or changes who agreed while something is shared: the basis must be right
    if new.sharing_basis is null then
      raise exception 'Say who agreed before switching sharing on: the person themselves, an adult who has agreed, or a parent / guardian for a child.';
    end if;
    if new.sharing_basis = 'self' and not coalesce(new.is_head, false) then
      raise exception '"The person themselves" can be used only for the head of family. For another adult, record that the person has agreed.';
    end if;
    minor := case when new.dob is not null then new.dob > (current_date - interval '18 years')::date
                  when new.age is not null then new.age < 18 else null end;
    if minor is true and new.sharing_basis <> 'guardian' then
      raise exception 'This person is under 18: a parent or guardian decides, so choose "parent / guardian".';
    end if;
  end if;

  select u.email into label from auth.users u where u.id = auth.uid();
  select m.role into role_ from public.society_memberships m where m.user_id = auth.uid() and m.society_id = new.society_id;
  new.sharing_set_by := label; new.sharing_set_at := now();
  insert into public.member_sharing_log (society_id, member_id, flat_id, member_name, changed_by, changed_by_label, changed_by_role, action, basis, before_state, after_state)
  values (new.society_id, new.id, new.flat_id, new.name, auth.uid(), label, role_, act, new.sharing_basis, old_s, new_s);
  return new;
end $$;
revoke all on function public.members_sharing_guard() from public, anon;
drop trigger if exists members_sharing_guard on public.members;
create trigger members_sharing_guard before insert or update on public.members for each row execute function public.members_sharing_guard();

-- 4b. A flat's own tick (per_flat mode) is recorded too -------------------------------------------------------------------------------
create or replace function public.flats_consent_log() returns trigger
language plpgsql security definer set search_path = public as $$
declare label text; role_ text; on_ boolean;
begin
  if auth.uid() is null or new.directory_consent is not distinct from old.directory_consent then return new; end if;     -- the server key / SQL Editor write no log row
  on_ := coalesce(new.directory_consent, false);
  select u.email into label from auth.users u where u.id = auth.uid();
  select m.role into role_ from public.society_memberships m where m.user_id = auth.uid() and m.society_id = new.society_id;
  insert into public.member_sharing_log (society_id, member_id, flat_id, member_name, changed_by, changed_by_label, changed_by_role, action, basis, before_state, after_state)
  values (new.society_id, null, new.id, null, auth.uid(), label, role_, case when on_ then 'flat_tick_on' else 'flat_tick_off' end,
          case when not on_ then null
               when role_ in ('committee', 'society_admin') and new.id is distinct from public.my_home_flat() then 'committee_on_behalf'
               else 'flat_head_declared' end,
          jsonb_build_object('flat_tick', coalesce(old.directory_consent, false)), jsonb_build_object('flat_tick', on_));
  return new;
end $$;
revoke all on function public.flats_consent_log() from public, anon;
drop trigger if exists flats_consent_log on public.flats;
create trigger flats_consent_log after update of directory_consent on public.flats for each row execute function public.flats_consent_log();

-- 5. The directory views: only what each person agreed to (columns, order and owner-rights unchanged) ------------------------------------------
do $$
declare v text; want text; got text;
begin
  for v, want in
    select * from (values
      ('member_directory',   'flat_id,tower,floor,owner_name,is_committee,consent,member_id,member_name,relation,mobile,is_head,occupancy,tenant_name,committee_role,birth_day,birth_month'),
      ('business_directory', 'id,flat_id,name,occupation,business_name,business_category,office_address,office_phone,tower')
    ) t(view_name, cols)
  loop
    select string_agg(a.attname, ',' order by a.attnum) into got
      from pg_attribute a where a.attrelid = ('public.' || v)::regclass and a.attnum > 0 and not a.attisdropped;
    if got is distinct from want then
      raise exception 'The view % has columns (%) instead of the expected (%); the views were not changed. Send me its text.', v, got, want;
    end if;
  end loop;
end $$;

create or replace view public.member_directory with (security_invoker = false) as
  select f.id as flat_id, f.tower, f.floor, f.owner_name, f.is_committee,
         case when public.society_sharing_mode() = 'per_flat' then coalesce(f.directory_consent, false)
              else exists (select 1 from public.members x where x.society_id = f.society_id and x.flat_id = f.id and x.share_name) end as consent,
         m.id as member_id, m.name as member_name, m.relation,
         case when public.society_sharing_mode() = 'per_flat' or m.share_mobile then m.mobile end as mobile,
         coalesce(m.is_head, false) as is_head,
         f.occupancy, f.tenant_name, f.committee_role,
         case when public.society_sharing_mode() = 'per_flat' or m.share_birthday then extract(day from m.dob)::int end as birth_day,
         case when public.society_sharing_mode() = 'per_flat' or m.share_birthday then extract(month from m.dob)::int end as birth_month
    from public.flats f
    left join public.members m on m.society_id = f.society_id and m.flat_id = f.id
         and case when public.society_sharing_mode() = 'per_flat' then f.directory_consent = true else m.share_name = true end
   where f.society_id = (select public.active_society());

create or replace view public.business_directory with (security_invoker = false) as
  select m.id, m.flat_id, m.name, m.occupation, m.business_name, m.business_category, m.office_address, m.office_phone, f.tower
    from public.members m
    left join public.flats f on f.society_id = m.society_id and f.id = m.flat_id
   where m.society_id = (select public.active_society())
     and coalesce(m.occupation, m.business_name, m.office_address, m.office_phone) is not null
     and (case when public.society_sharing_mode() = 'per_flat' then f.directory_consent = true else m.share_business = true end
          or m.flat_id = public.my_flat());

revoke all on public.member_directory, public.business_directory from anon, public;
grant select on public.member_directory, public.business_directory to authenticated;

-- 6. Check ---------------------------------------------------------------------------------------------------------------------------------
select 'new member columns (expect 7)' as what, count(*)::text as value from information_schema.columns
  where table_schema = 'public' and table_name = 'members' and column_name in ('share_name', 'share_mobile', 'share_birthday', 'share_business', 'sharing_basis', 'sharing_set_by', 'sharing_set_at')
union all select 'people sharing anything right now (expect 0: everyone starts private)', count(*)::text from public.members where share_name or share_mobile or share_birthday or share_business
union all select 'rules on members: trigger + 3 constraints (expect 4)',
  ((select count(*) from pg_trigger where tgname = 'members_sharing_guard' and not tgisinternal)
   + (select count(*) from pg_constraint where conname in ('members_sharing_basis_values', 'members_sharing_needs_name', 'members_sharing_needs_basis')))::text
union all select 'log table: RLS on, anon cannot read, logins can only read (expect true / false / false)',
  concat_ws(' / ', (select relrowsecurity::text from pg_class where oid = 'public.member_sharing_log'::regclass),
    has_table_privilege('anon', 'public.member_sharing_log', 'select')::text,
    (has_table_privilege('authenticated', 'public.member_sharing_log', 'insert') or has_table_privilege('authenticated', 'public.member_sharing_log', 'update') or has_table_privilege('authenticated', 'public.member_sharing_log', 'delete'))::text)
union all select 'both views follow the society''s sharing mode (expect yes / yes)',
  concat_ws(' / ', case when pg_get_viewdef('public.member_directory'::regclass, true) ~ 'society_sharing_mode' and pg_get_viewdef('public.member_directory'::regclass, true) ~ 'share_name' then 'yes' else 'NO' end,
                   case when pg_get_viewdef('public.business_directory'::regclass, true) ~ 'society_sharing_mode' and pg_get_viewdef('public.business_directory'::regclass, true) ~ 'share_business' then 'yes' else 'NO' end)
union all select 'sharing mode per society (default per_person)', coalesce((select string_agg(sharing_mode || ' x' || n, ', ') from (select sharing_mode, count(*) n from public.society_profile group by 1) q), 'no profile rows')
union all select 'flat tick is logged: trigger on flats (expect 1)', (select count(*)::text from pg_trigger where tgname = 'flats_consent_log' and not tgisinternal)
union all select 'original view text saved for the undo (expect 2)', (select count(*)::text from public.zz_lg03_view_backup);

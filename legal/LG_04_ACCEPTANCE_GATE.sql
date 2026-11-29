-- LG_04 (29 Nov 2026) - acceptance gate (PR 3 of the terms / privacy / consent series). Run by hand in the Supabase SQL Editor, test project ("aanganone") first,
-- live after a full backup. Needs LG_01, LG_02 (documents published) and LG_03 run. Safe to run again.
-- What it does: until a login has accepted the PUBLISHED documents that are due at first login for its role (Society Privacy Notice, Application Terms),
--   the two directory views show it NO family or business details of anybody (flat number and owner / tenant name stay visible, as on the board near the lift).
--   Everything else in the app stays open (decision C of 28 Nov). A login with nothing to accept, and a database with no published documents, behave exactly as before.
-- Run order on a database: app PR deployed first, then LG_02 (publishes version 1), then this script. Run it LAST: the moment it is run, every login must accept once.
-- Undo: LG_04_UNDO.sql (puts both views back exactly as LG_03 made them).
do $$
begin
  if to_regclass('public.legal_documents') is null or to_regclass('public.legal_acceptances') is null then raise exception 'Run LG_01_LEGAL_TABLES.sql first.'; end if;
  if to_regprocedure('public.my_legal_status()') is null then raise exception 'Run LG_01_LEGAL_TABLES.sql first (my_legal_status is missing).'; end if;
  if to_regprocedure('public.society_sharing_mode()') is null then raise exception 'Run LG_03_MEMBER_SHARING.sql first.'; end if;
  if to_regclass('public.member_directory') is null or to_regclass('public.business_directory') is null then raise exception 'The directory views are missing.'; end if;
end $$;

-- 1. "Has this login accepted everything that is due?" (true when nothing is due) -------------------------------------------------------
create or replace function public.legal_ok() returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (
    select 1
      from public.legal_documents d
     where d.status = 'published' and d.required_at = 'first_login'
       and (select m.role from public.society_memberships m where m.user_id = auth.uid() and m.society_id = (select public.active_society())) = any (d.audience)
       and d.version = (select max(x.version) from public.legal_documents x where x.doc_key = d.doc_key and x.status = 'published')
       and not exists (select 1 from public.legal_acceptances a
                        where a.society_id = (select public.active_society()) and a.user_id = auth.uid() and a.doc_key = d.doc_key and a.version = d.version));
$$;
revoke all on function public.legal_ok() from public, anon;
grant execute on function public.legal_ok() to authenticated, service_role;

-- 2. The directory views (same columns, same order, same owner rights as LG_03; only the gate is added) ------------------------------------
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
      raise exception 'The view % has columns (%) instead of the expected (%); nothing was changed. Send me its text.', v, got, want;
    end if;
  end loop;
end $$;

create or replace view public.member_directory with (security_invoker = false) as
  select f.id as flat_id, f.tower, f.floor, f.owner_name, f.is_committee,
         public.legal_ok() and case when public.society_sharing_mode() = 'per_flat' then coalesce(f.directory_consent, false)
              else exists (select 1 from public.members x where x.society_id = f.society_id and x.flat_id = f.id and x.share_name) end as consent,
         m.id as member_id, m.name as member_name, m.relation,
         case when public.society_sharing_mode() = 'per_flat' or m.share_mobile then m.mobile end as mobile,
         coalesce(m.is_head, false) as is_head,
         f.occupancy, f.tenant_name, f.committee_role,
         case when public.society_sharing_mode() = 'per_flat' or m.share_birthday then extract(day from m.dob)::int end as birth_day,
         case when public.society_sharing_mode() = 'per_flat' or m.share_birthday then extract(month from m.dob)::int end as birth_month
    from public.flats f
    left join public.members m on m.society_id = f.society_id and m.flat_id = f.id and public.legal_ok()
         and case when public.society_sharing_mode() = 'per_flat' then f.directory_consent = true else m.share_name = true end
   where f.society_id = (select public.active_society());

create or replace view public.business_directory with (security_invoker = false) as
  select m.id, m.flat_id, m.name, m.occupation, m.business_name, m.business_category, m.office_address, m.office_phone, f.tower
    from public.members m
    left join public.flats f on f.society_id = m.society_id and f.id = m.flat_id
   where m.society_id = (select public.active_society())
     and public.legal_ok()
     and coalesce(m.occupation, m.business_name, m.office_address, m.office_phone) is not null
     and (case when public.society_sharing_mode() = 'per_flat' then f.directory_consent = true else m.share_business = true end
          or m.flat_id = public.my_flat());

revoke all on public.member_directory, public.business_directory from anon, public;
grant select on public.member_directory, public.business_directory to authenticated;

-- 3. Check ---------------------------------------------------------------------------------------------------------------------------------
select 'documents published and due at first login (expect 2 after LG_02)' as what, (select count(*)::text from public.legal_documents where status = 'published' and required_at = 'first_login') as value
union all select 'legal_ok() exists and anon cannot run it (expect true / false)', (to_regprocedure('public.legal_ok()') is not null)::text || ' / ' || has_function_privilege('anon', 'public.legal_ok()', 'execute')::text
union all select 'both directory views use the gate (expect yes / yes)', case when pg_get_viewdef('public.member_directory'::regclass) like '%legal_ok%' then 'yes' else 'NO' end || ' / ' || case when pg_get_viewdef('public.business_directory'::regclass) like '%legal_ok%' then 'yes' else 'NO' end
union all select 'anon can read the views (expect false)', (has_table_privilege('anon', 'public.member_directory', 'select') or has_table_privilege('anon', 'public.business_directory', 'select'))::text
union all select 'acceptances recorded so far', (select count(*)::text from public.legal_acceptances);

-- LG_04_UNDO.sql (29 Nov 2026) - puts the two directory views back exactly as LG_03 made them (no acceptance gate) and removes legal_ok().
-- Acceptance records are not touched. Safe to run again.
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
drop function if exists public.legal_ok();

select 'gate removed (expect NO / NO)' as what,
       case when pg_get_viewdef('public.member_directory'::regclass) like '%legal_ok%' then 'YES' else 'NO' end || ' / ' || case when pg_get_viewdef('public.business_directory'::regclass) like '%legal_ok%' then 'YES' else 'NO' end as value;

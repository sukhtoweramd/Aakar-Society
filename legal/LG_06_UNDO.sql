-- LG_06_UNDO.sql (1 Dec 2026) - puts back what LG_06 changed. Safe to run again.
-- WARNING: this removes the consent requests (links, answers, paper forms) and the new log columns. If any exist, the script stops, because they are
-- people's choices and evidence. Copy them out first:  select * from public.member_consent_requests;   select * from public.member_sharing_log where via <> 'login';
-- and then change `force boolean := false` below to true. NOT undone: the people LG_06 reset to private (their old switches are NOT switched back on;
-- the log keeps the before-state in member_sharing_log, via 'migration'). People whose sharing rests on a consent link or paper form stay switched on:
-- their basis is written back as 'adult_agreed' (the old name for "an adult agreed"). After this undo the old rule is back: the head's login can tick an adult.
do $$
declare
  force boolean := false;
  n bigint := 0; k bigint := 0;
begin
  if to_regclass('public.member_consent_requests') is not null then execute 'select count(*) from public.member_consent_requests' into n; end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'member_sharing_log' and column_name = 'via') then
    execute 'select count(*) from public.member_sharing_log where via <> ''login''' into k;
  end if;
  if (n > 0 or k > 0) and not force then
    raise exception 'There are % consent requests and % log rows made through links / paper / migration. Nothing was removed. Copy them out first, then set force to true in this script.', n, k;
  end if;
  if to_regclass('public.zz_lg06_function_backup') is null and to_regclass('public.member_consent_requests') is not null then
    raise exception 'The saved copy of the old members_sharing_guard (zz_lg06_function_backup) is missing, so the guard cannot be put back. Nothing was changed.';
  end if;
end $$;

-- the guard back to the LG_03 text (only if LG_06 saved it)
do $$
declare d text;
begin
  select b.def into d from public.zz_lg06_function_backup b where b.fn = 'public.members_sharing_guard()';
  if d is not null then execute d; end if;
end $$;
drop trigger if exists members_sharing_guard on public.members;
create trigger members_sharing_guard before insert or update on public.members for each row execute function public.members_sharing_guard();

-- rules on members as LG_03 made them
alter table public.members drop constraint if exists members_sharing_basis_values;
alter table public.members drop constraint if exists members_sharing_needs_name;
update public.members set sharing_basis = 'adult_agreed' where sharing_basis = 'adult_paper';
alter table public.members add constraint members_sharing_basis_values check (sharing_basis is null or sharing_basis in ('self', 'adult_agreed', 'guardian'));
alter table public.members add constraint members_sharing_needs_name check (not (share_mobile or share_birthday) or share_name);

drop function if exists public.create_consent_request(uuid, text[], text, text);
drop function if exists public.consent_request_view(text);
drop function if exists public.consent_request_answer(text, text[], boolean, text, text, text);
drop function if exists public.consent_withdraw_view(text);
drop function if exists public.consent_withdraw(text);
drop function if exists public.record_paper_consent(uuid, text[], text, date, text);
drop function if exists public.consent_notice();
drop function if exists public.consent_items_ok(text[]);
drop function if exists public.consent_is_minor(date, numeric);
drop function if exists public.consent_mask_phone(text);
drop function if exists public.consent_new_secret();
drop function if exists public.consent_hash(text);
drop table if exists public.member_consent_requests;

alter table public.member_sharing_log drop constraint if exists member_sharing_log_via_check;
alter table public.member_sharing_log drop column if exists via;
alter table public.member_sharing_log drop column if exists request_id;
alter table public.member_sharing_log drop column if exists device;
alter table public.member_sharing_log drop column if exists note;
alter table public.society_profile drop constraint if exists society_profile_privacy_contact_len;
alter table public.society_profile drop column if exists privacy_contact;
drop table if exists public.zz_lg06_function_backup;

select 'consent table left (expect 0)' as what, count(*)::text as value from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = 'member_consent_requests'
union all select 'guard is the LG_03 text again (expect yes)', case when pg_get_functiondef('public.members_sharing_guard()'::regprocedure) !~ 'member_consent_requests' then 'yes' else 'NO' end
union all select 'new log columns left (expect 0)', count(*)::text from information_schema.columns where table_schema = 'public' and table_name = 'member_sharing_log' and column_name in ('via', 'request_id', 'device', 'note')
union all select 'consent functions left (expect 0)', count(*)::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'consent\_%' escape '\';

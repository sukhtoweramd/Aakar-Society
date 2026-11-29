-- LG_03_UNDO.sql (29 Nov 2026) - puts back what LG_03 changed. Safe to run again.
-- WARNING: this removes the four sharing switches, who-agreed and the log of changes. If anyone has switched sharing on, or the log has rows,
-- the script stops, because those are people's choices and evidence. Copy them out first (select * from public.member_sharing_log; and
-- select id, flat_id, name, share_name, share_mobile, share_birthday, share_business, sharing_basis from public.members where share_name or share_business;)
-- and then change `force boolean := false` below to true. Undo puts the directory views back to the old one-tick-per-flat text saved by LG_03
-- (so every flat that had the old tick shows its family again), and removes the society's sharing-mode choice.
do $$
declare
  force boolean := false;
  n bigint := 0; k bigint := 0;
begin
  if to_regclass('public.member_sharing_log') is not null then execute 'select count(*) from public.member_sharing_log' into n; end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'members' and column_name = 'share_name') then
    execute 'select count(*) from public.members where share_name or share_mobile or share_birthday or share_business' into k;
  end if;
  if (n > 0 or k > 0) and not force then
    raise exception 'There are % sharing records and % people sharing something. Nothing was removed. Copy them out first, then set force to true in this script.', n, k;
  end if;
  if to_regclass('public.zz_lg03_view_backup') is null and n = 0 and k = 0
     and not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'members' and column_name = 'share_name') then
    raise notice 'LG_03 is not here (already undone); nothing to do.';
  elsif to_regclass('public.zz_lg03_view_backup') is null or (select count(*) from public.zz_lg03_view_backup) < 2 then
    raise exception 'The saved copy of the two directory views (zz_lg03_view_backup) is missing, so the views cannot be put back. Nothing was changed.';
  end if;
end $$;

-- the views first (they read the new columns)
do $$
declare r record;
begin
  if to_regclass('public.zz_lg03_view_backup') is null then return; end if;
  for r in select view_name, def, options from public.zz_lg03_view_backup order by view_name loop
    execute format('create or replace view public.%I %s as %s', r.view_name,
                   case when r.options <> '' then 'with (' || r.options || ')' else '' end, r.def);
  end loop;
end $$;
revoke all on public.member_directory, public.business_directory from anon, public;
grant select on public.member_directory, public.business_directory to authenticated;

drop trigger if exists flats_consent_log on public.flats;
drop function if exists public.flats_consent_log();
drop trigger if exists members_sharing_guard on public.members;
drop function if exists public.members_sharing_guard();
alter table public.members drop constraint if exists members_sharing_needs_basis;
alter table public.members drop constraint if exists members_sharing_needs_name;
alter table public.members drop constraint if exists members_sharing_basis_values;
alter table public.members drop column if exists share_name;
alter table public.members drop column if exists share_mobile;
alter table public.members drop column if exists share_birthday;
alter table public.members drop column if exists share_business;
alter table public.members drop column if exists sharing_basis;
alter table public.members drop column if exists sharing_set_by;
alter table public.members drop column if exists sharing_set_at;
drop table if exists public.member_sharing_log;
drop function if exists public.member_sharing_log_guard();
drop table if exists public.zz_lg03_view_backup;
drop function if exists public.society_sharing_mode();
alter table public.society_profile drop constraint if exists society_profile_sharing_mode_check;
alter table public.society_profile drop column if exists sharing_mode;

select 'sharing columns left (expect 0)' as what, count(*)::text as value from information_schema.columns
  where table_schema = 'public' and table_name = 'members' and column_name like 'share\_%' escape '\'
union all select 'log table left (expect 0)', count(*)::text from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = 'member_sharing_log'
union all select 'views read the old flat tick again (expect yes / yes)',
  concat_ws(' / ', case when pg_get_viewdef('public.member_directory'::regclass, true) ~ 'directory_consent' then 'yes' else 'NO' end,
                   case when pg_get_viewdef('public.business_directory'::regclass, true) ~ 'directory_consent' then 'yes' else 'NO' end);

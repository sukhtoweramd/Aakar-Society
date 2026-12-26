-- MT_24_UNDO.sql (26 Dec 2026) - puts the allowed list back to classic / soft. A society that was set to 'glass' goes back to empty (= classic).
-- Safe to run again.
update public.society_profile set ui_style = null where ui_style = 'glass';
alter table public.society_profile drop constraint if exists society_profile_ui_style_check;
alter table public.society_profile add constraint society_profile_ui_style_check check (ui_style is null or ui_style in ('classic', 'soft'));

select 'rule no longer allows glass (expect false)' as what, (select (pg_get_constraintdef(oid) like '%glass%')::text from pg_constraint where conname = 'society_profile_ui_style_check' and conrelid = 'public.society_profile'::regclass) as value
union all select 'societies set to glass (expect 0)', (select count(*) from public.society_profile where ui_style = 'glass')::text;

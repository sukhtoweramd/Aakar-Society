-- MT_23_UNDO.sql (26 Dec 2026) - removes the screen style column. Every society goes back to Classic (the app already does that when the column is missing).
-- WARNING: dropping the column deletes each society's chosen style (they can pick it again). Safe to run again.
alter table public.society_profile drop constraint if exists society_profile_ui_style_check;
alter table public.society_profile drop column if exists ui_style;

select 'ui_style column gone (expect false)' as what, (exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'society_profile' and column_name = 'ui_style'))::text as value;
